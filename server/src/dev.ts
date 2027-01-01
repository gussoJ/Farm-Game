import { orderFor } from "../../shared/economy";
import { OPENED_BY } from "../../shared/loners";
import { RARES } from "../../shared/looks";
import { leave } from "../../shared/rare";
import { pointsOf } from "../../shared/skills";
import { type CropId, distance, type DropKind, type Farm, type Structure, type Thorn, type World } from "../../shared/state";
import { CROPS, DEFENSES, DIG_NIGHT, LONERS, WALL } from "../../shared/tuning";
import { TURRET_ITEMS, type TurretMake } from "../../shared/turrets";
import { EVERY_LAND, isBuildableGround, isTileOpen, PLOTS, SQUARE_COUNT, squareCenter } from "../../shared/world";

/** Every pest that dies at night leaves one of these while none lies there, so nobody waits twenty nights to see it. Local testing only, through DEV_DROP and DEV_WEAR. */
export function sureDrop(world: World, kind: DropKind = "wobbler"): World {
  const died = world.events.find((event) => event.type === "killed");
  if (!died || !("x" in died) || world.farm.phase !== "night" || world.farm.finds.some((find) => find.kind === kind)) return world;
  return leave(world, kind, died);
}

/** A farm on which both seats have found these rare things to wear: their ids with commas between, or "all". Local testing only, through DEV_WEAR too. */
export function withFinds(farm: Farm, wanted: string): Farm {
  const found = RARES.filter((id) => wanted === "all" || wanted.split(",").includes(id));
  return { ...farm, found, second: { ...farm.second, found } };
}

/** A farm whose players start with the Pink Wobbler at these levels, 0 for none. Local testing only, through DEV_DROP too, and DEV_TOY for the first player alone. */
export function withToys(farm: Farm, first: number, second = first): Farm {
  return { ...farm, weapons: { ...farm.weapons, wobbler: first }, second: { ...farm.second, weapons: { ...farm.second.weapons, wobbler: second } } };
}

/** A farm with this much money and ten of everything pests leave, so whatever the shop sells that day can be bought. Local testing only, through DEV_PURSE. */
export function withPurse(farm: Farm, money: number): Farm {
  return { ...farm, money, materials: { slime: 10, feathers: 10, shell: 10 } };
}

/** A farm whose book proves this many skill points: what its nights do not, three-star nights make up. Local testing only, through DEV_POINTS. */
export function withPoints(farm: Farm, points: number): Farm {
  const missing = Math.max(0, points - pointsOf(farm.book));
  return { ...farm, book: { ...farm.book, threeStarNights: farm.book.threeStarNights + missing } };
}

/** Up to three levels, one more every `every` days from `from`. */
const levelOn = (day: number, from: number, every: number): number => (day < from ? 0 : Math.min(3, 1 + Math.floor((day - from) / every)));

/** Crops an average pair has planted by the morning of `day`, as the balance runs found. */
const plantedBy = (day: number): number => (day <= 4 ? 6 + 4 * day : 14 + 2 * day);

/**
 * A new farm as a pair of average players would have it on the morning of `day`, for trying later nights by hand or with
 * e2e/play. Local testing only, through DEV_START_DAY.
 */
export function gearedFor(farm: Farm, day: number): Farm {
  if (day <= 1) return farm;
  const late = (from: number, amount: number) => (day >= from ? amount : 0);
  const isSown = (index: number) => index < plantedBy(day) && isTileOpen(index, farm.land);
  const weapons = { crossbow: levelOn(day, 2, 3), mortar: levelOn(day, 4, 3), blunderbuss: levelOn(day, 6, 3) };
  const byproducts = { ...farm.byproducts, carrot: 6 + 2 * day, tomato: late(4, 4 + day), pumpkin: late(6, 4 + day) };
  const bigCan = day >= 4 ? 1 : 0;
  const [order, random] = orderFor(day, farm.random, farm.land);
  return {
    ...farm,
    day,
    // Skill points are counted from these. By the round of the first dig night or gold sack a pair has beaten the pest that opens it.
    book: { ...farm.book, nights: day - 1, firsts: { ...farm.book.firsts, ...(day >= DIG_NIGHT.fromDay && { [OPENED_BY.dig]: LONERS.mole.fromDay }), ...(day >= LONERS.loaded.fromDay && { [OPENED_BY.loaded]: LONERS.harvester.fromDay }) } },
    order,
    random,
    money: farm.money + 25 * day,
    weapons,
    byproducts,
    // Each of the pair has made and gathered their own.
    second: { ...farm.second, weapons, byproducts, bigCan },
    crops: { ...farm.crops, carrot: farm.crops.carrot + day, tomato: late(3, day), pumpkin: late(5, Math.floor(day / 2)) },
    seeds: { ...farm.seeds, carrot: farm.seeds.carrot + 4, tomato: late(2, 4), pumpkin: late(4, 2) },
    walls: late(3, 2 + day),
    tiles: farm.tiles.map((tile, index) => (tile.crop || !isSown(index) ? tile : { ...tile, crop: "carrot" as const, grown: 0, watered: false })),
    tech: { ...farm.tech, turret: day >= 8 ? 2 : day >= 5 ? 1 : 0, bigCan },
  };
}

/** What stands on the measured farm of docs/PHASE17.md, section 1, beside its turrets, and how far apart those stand, in meters. */
const FORT = { day: 21, crops: 80, walls: 200, thorns: 300, turretGap: 2.8 } as const;
const FORT_CROPS: readonly CropId[] = ["carrot", "tomato", "pumpkin"];
const MAKES = Object.keys(TURRET_ITEMS) as readonly TurretMake[];

/** `count` free squares to build on, handed out plot by plot, each the nearest to its plot that keeps `gap` meters from the others of its kind. */
function spotsBy(count: number, taken: ReadonlySet<number>, gap: number): readonly number[] {
  const free = Array.from({ length: SQUARE_COUNT }, (_, square) => square).filter((square) => !taken.has(square) && isBuildableGround(square, false, 0, EVERY_LAND));
  const nearest = PLOTS.map((plot) => [...free].sort((a, b) => distance(squareCenter(a), plot) - distance(squareCenter(b), plot)));
  const picked: number[] = [];
  const isFar = (square: number) => picked.every((other) => other !== square && distance(squareCenter(other), squareCenter(square)) >= gap);
  for (let turn = 0; picked.length < count && turn < free.length; turn += 1) {
    const best = nearest[turn % PLOTS.length]?.find(isFar);
    if (best !== undefined) picked.push(best);
  }
  return picked;
}

/**
 * A round 21 farm with all land, 80 crops, 200 walls, 300 grown thornbushes and this many scarecrow turrets around its plots, far past
 * what a pair has today, to see what such a farm costs the server, the network and the screen. Local testing only, through
 * DEV_TURRETS and tools/measure. `mixed`: the turrets are the four makes in turn, through DEV_MAKES.
 */
export function fortified(farm: Farm, turrets: number, mixed = false): Farm {
  const geared = gearedFor(farm, FORT.day);
  const posts = spotsBy(turrets, new Set(), FORT.turretGap);
  const walled = spotsBy(FORT.walls, new Set(posts), 0);
  const thorny = spotsBy(FORT.thorns, new Set([...posts, ...walled]), 0);
  const from = geared.nextId;
  const makes = posts.map((_, index): TurretMake => (mixed ? (MAKES[index % MAKES.length] ?? "scarecrow") : "scarecrow"));
  const owned = Object.fromEntries(MAKES.map((make) => [TURRET_ITEMS[make], makes.filter((each) => each === make).length]));
  const structures: readonly Structure[] = [
    ...posts.map((square, index) => {
      const make = makes[index];
      return { id: from + index, kind: "turret" as const, square, hp: 0, cooldown: 0, ...(make && make !== "scarecrow" && { make }) };
    }),
    ...walled.map((square, index) => ({ id: from + posts.length + index, kind: "wall" as const, square, hp: WALL.hp, cooldown: 0 })),
  ];
  const thorns: readonly Thorn[] = thorny.map((square, index) => ({ id: from + structures.length + index, square, grown: DEFENSES.thornbush.days, uses: DEFENSES.thornbush.uses }));
  const cropAt = (index: number): CropId => FORT_CROPS[index % FORT_CROPS.length] ?? "carrot";
  return {
    ...geared,
    land: EVERY_LAND,
    // One day short of ripe: the size a crop has for most of its life.
    tiles: geared.tiles.map((tile, index) => (index < FORT.crops ? { ...tile, crop: cropAt(index), grown: CROPS[cropAt(index)].days - 1, watered: true, overgrown: false } : { ...tile, crop: null })),
    structures,
    thorns,
    nextId: from + structures.length + thorns.length,
    tech: { ...geared.tech, ...owned },
  };
}
