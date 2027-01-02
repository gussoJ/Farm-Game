import { expect, test } from "vitest";
import { type Action, applyAction } from "./actions";
import { NEW_BOOK, sum, withSkill } from "./book";
import { squareAt, squareCenter, tileAt, tileCenter } from "./field";
import { isInside, walk } from "./movement";
import { encode, parseClientMessage } from "./protocol";
import { seedPrice } from "./economy";
import { nextRandom } from "./random";
import { stepWorld } from "./simulation";
import { KNACKS, RANKS, type Tree } from "./skills";
import { applySnapshot, diff, type Snapshot, type View, viewOf } from "./snapshot";
import { countTick } from "./stars";
import { bodyOfSeat, type CropId, type DefenseId, type BlueprintId, type DishId, EMPTY_TILE, type GearId, fullHp, type SeedId, type Sowable, type Tile, type Farm, type GameEvent, newFarm, newPlayer, NO_OUTFIT, NOTHING_FITTED, type Outfit, type Player, type Point, seatFarm, type Structure, type TechId, type World } from "./state";
import { spawnHarvester } from "./harvesters";
import { boxOf, canPickUp, inStock, solidsOf } from "./structures";
import { canSize, nextPrice } from "./tech";
import { entranceById, EVERY_LAND, isBuildableGround, isOpen, LAND_IDS, SQUARE_COUNT, WORLD_BOUNDS, WORLD_OBSTACLES } from "./world";
import { specialFor } from "./orders";
import {
  BUILD_CLEARANCE,
  COMPOST_HEAP,
  CROPS,
  CROSSBOW,
  CROW,
  DEFENSES,
  DAY_SECONDS,
  DUSK_SECONDS,
  GRID,
  KITCHEN,
  MOST_BEETLES,
  MOST_SPITTERS,
  MUSHROOMS,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  SKILLS,
  SOIL,
  SPAWN_Z,
  TECH,
  TICK_HZ,
  VAN_ARRIVES,
  WALL,
  WELL,
  WORKBENCH,
  BARN,
  BLUEPRINTS,
  GEAR,
  LAND,
} from "./tuning";

/** The rarest events come late. */
const SEEDS = 78;
/** Played too: since some nights bring none of phase 8's pests, the first farm on which a barbed bolt leaves a pest bleeding. */
const BARBED_FARM = 113;
/** Played too: since two lunges put a player down, the first farm on which a sticky shell clings to a pest. */
const STICKY_FARM = 121;
/** This many of the farms are played once more by a pair that owns the Pink Wobbler and swings it, with ranks and knacks, so the two meet. */
const TOY_FARMS = 4;
/** Played beside the dozen farms with skills: since a night waits two seconds after the last fall, the first on which somebody chops to the end. */
const CHOPPING_FARM = 18;
/** And since moles are in the nights, the first on which a sprint runs into a pest and shoves it. */
const SHOVING_FARM = 13;
/** This many farms are played once more by a pair that owns two of every make of turret and sets them down wherever it stands. */
const MAKE_FARMS = 6;
/** What such a pair is given, since random farms seldom reach the rounds and the materials the new makes are sold for. */
const OWNED_MAKES = { turret: 2, mortarTurret: 2, boltThrower: 2, crowRattle: 2 } as const;
const MAKE_ITEMS = Object.keys(OWNED_MAKES) as [keyof typeof OWNED_MAKES, ...(keyof typeof OWNED_MAKES)[]];
const DAYS = 3;
/** Seconds played of each phase before skipping to its end, to fit many days into one test. */
const PLAYED = { morning: 1, day: 30, dusk: 5, night: 45 } as const;
const MOST_TICKS = DAYS * 100 * TICK_HZ;

/** A stream of random choices that is the same for the same seed. */
function createDice(seed: number) {
  let state = seed;
  const value = (): number => {
    const [result, next] = nextRandom(state);
    state = next;
    return result;
  };
  return {
    value,
    chance: (share: number): boolean => value() < share,
    below: (limit: number): number => Math.floor(value() * limit),
    pick: <T>(options: readonly [T, ...T[]]): T => options[Math.floor(value() * options.length)] ?? options[0],
  };
}
type Dice = ReturnType<typeof createDice>;

/** A crop, a defensive plant, or bare soil, at any stage. */
function randomTile(dice: Dice): Tile {
  const soil = dice.below(SOIL.most + 1);
  const watered = dice.chance(0.5);
  if (dice.chance(0.2)) {
    const kind = dice.pick<DefenseId>(["marigold", "thornbush", "puffball"]);
    return { ...EMPTY_TILE, soil, watered, guard: { kind, uses: DEFENSES[kind].uses }, grown: dice.below(DEFENSES[kind].days + 1) };
  }
  const crop = dice.pick<CropId | null>([null, "carrot", "tomato", "pumpkin"]);
  const grown = crop && dice.chance(0.3) ? CROPS[crop].days : dice.below(2);
  return { ...EMPTY_TILE, crop, grown, watered, soil };
}

/** A seat that bought one blueprint for each weapon, or none, and fitted it, and some boots. */
function randomOutfit(dice: Dice): Outfit {
  const each = (one: BlueprintId, other: BlueprintId) => dice.pick<BlueprintId | null>([null, one, other]);
  const fitted = { crossbow: each("twinBolts", "barbed"), mortar: each("sticky", "triple"), blunderbuss: each("slugShot", "springStock"), shooter: each("rapid", "marker") };
  const boots = dice.pick<GearId | null>([null, "light", "grippy", "muddy"]);
  const blueprints = Object.values(fitted).filter((id): id is BlueprintId => id !== null);
  return { ...NO_OUTFIT, blueprints, fitted, gear: boots ? [boots] : [], worn: { boots, belt: null } };
}

/** A farm somewhere between poor and rich, early and late, in the middle of nowhere special. `kits` picks the seats' outfits. */
function randomWorld(dice: Dice, kits: Dice): World {
  const some = (most: number) => ({ carrot: dice.below(most), tomato: dice.below(most), pumpkin: dice.below(most), mushroom: 0 });
  const day = 1 + dice.below(15);
  const crops = some(16);
  const farm: Farm = {
    ...newFarm(dice.below(1e9)),
    day,
    money: dice.below(5000),
    seeds: { ...some(12), marigold: dice.below(4), thornbush: dice.below(4), puffball: dice.below(4) },
    crops,
    byproducts: some(60),
    tiles: newFarm(1).tiles.map(() => randomTile(dice)),
    // Some of the crops in store are fine ones.
    fine: { carrot: { good: Math.floor(crops.carrot / 2), golden: crops.carrot > 3 ? 1 : 0 }, tomato: { good: 0, golden: Math.min(1, crops.tomato) }, pumpkin: { good: 0, golden: 0 }, mushroom: { good: 0, golden: 0 } },
    compost: dice.below(4),
    branches: dice.below(2),
    weapons: { crossbow: dice.below(4), mortar: dice.below(4), blunderbuss: dice.below(4) },
    second: { weapons: { crossbow: dice.below(4), mortar: dice.below(4), blunderbuss: dice.below(4) }, byproducts: some(60), bigCan: dice.below(2), outfit: randomOutfit(kits) },
    outfit: randomOutfit(kits),
    ...kits.pick<Partial<Farm>>([{}, { blueprints: ["watchman"], fitted: { ...NOTHING_FITTED, turret: "watchman" } }, { blueprints: ["grumpy"], fitted: { ...NOTHING_FITTED, turret: "grumpy" } }]),
    walls: dice.below(6),
    // Some land, some materials, and today's special, so phase 4 is in play from the start.
    land: { south: dice.chance(0.5), east: dice.chance(0.5), west: dice.chance(0.5), north: dice.chance(0.5) },
    materials: { slime: dice.below(8), feathers: dice.below(8), shell: dice.below(8) },
    special: dice.chance(0.5) ? specialFor({ ...newFarm(1), land: EVERY_LAND }, day, dice.below(1e9))[0] : null,
    ...dice.pick<Partial<Farm>>([
      {},
      { phase: "dusk", secondsLeft: DUSK_SECONDS },
      { phase: "day", secondsLeft: DAY_SECONDS, stoves: [{ dish: "sauce", seconds: dice.below(9) }, { dish: "pie", seconds: 0 }] },
    ]),
  };
  // Weak players, so the first night brings some of them down.
  const players = [newPlayer(0, "One"), newPlayer(1, "Two")].map((player) => ({ ...player, hp: 1 + dice.below(40) }));
  return { farm, players, shots: [], events: [] };
}

const SIGNS = LAND_IDS.map((land) => LAND[land].sign);
const PLACES: readonly [Point, ...Point[]] = [COMPOST_HEAP, WORKBENCH, WELL, KITCHEN.board, KITCHEN.stoves[0], KITCHEN.stoves[1], KITCHEN.crate, tileCenter(0), tileCenter(9), tileCenter(17), ...SIGNS, BARN.board, tileCenter(72), tileCenter(108), tileCenter(50)];

/** Somewhere worth walking to. */
const wander = (dice: Dice, { farm }: World): Point =>
  dice.pick([...PLACES, ...farm.slugs, ...farm.structures.map(({ square }) => squareCenter(square))]);

/** Food goes where it belongs, and help goes to whoever is down. Left to chance, neither would happen often enough. */
function urgent({ players }: World, { slot, carrying }: Player): Point | undefined {
  if (carrying) return carrying.cooked ? KITCHEN.crate : KITCHEN.stoves[slot];
  return players.find((each) => each.slot !== slot && each.hp === 0);
}

const NONSENSE = ["move", "roll", "aim", "tool", "use", "shoot", "interact", "craft", "place", "pickUp", "ping", "ready", "buy", "buyTech", "sowThorn", "win"] as const;

/** Nonsense a broken or hostile client might send. */
function nonsense(dice: Dice, types: readonly [string, ...string[]] = NONSENSE): unknown {
  const junk = () => dice.pick<unknown>([-1, 0, 0.5, 1e9, 1e300, NaN, null, "wall", "__proto__", [], {}, true]);
  const type = dice.pick(types);
  const odd = { after: junk(), sprint: junk() };
  return { type, x: junk(), z: junk(), seq: junk(), angle: junk(), distance: junk(), tool: junk(), tile: junk(), crop: junk(), count: junk(), down: junk(), dish: junk(), recipe: junk(), item: junk(), square: junk(), tech: junk(), ready: junk(), ...(type === "spring" && odd) };
}

/** Something a player could plausibly do here, whether or not the rules allow it right now. */
function attempt(dice: Dice, { farm }: World, player: Player, seq: number): Action {
  const near = { x: player.x + dice.value() * 5 - 2.5, z: player.z + dice.value() * 5 - 2.5 };
  const tile = tileAt(near) ?? dice.below(farm.tiles.length);
  const square = squareAt(near) ?? dice.below(GRID.columns * GRID.rows);
  const crop = dice.pick<CropId>(["carrot", "tomato", "pumpkin"]);
  const axis = () => dice.pick([-1, 0, 1] as const);
  const enemy = dice.pick<Point>([near, ...farm.slugs, ...farm.crows]);
  const interact = { type: "interact", down: dice.chance(0.8), tile, dish: dice.pick<DishId | null>([null, "soup", "sauce", "pie"]) } as const;
  return dice.pick<Action>([
    { type: "roll", x: axis(), z: axis(), seq },
    { type: "aim", angle: Math.atan2(enemy.z - player.z, enemy.x - player.x), distance: Math.hypot(enemy.z - player.z, enemy.x - player.x) },
    { type: "tool", tool: dice.pick(["seeds", "can", "shooter", "crossbow", "mortar", "wall", "turret", "sprinkler"]) },
    { type: "use", tool: "seeds", tile, crop: dice.pick<Sowable>([crop, "marigold", "thornbush", "puffball", "compost"]) },
    { type: "sowThorn", square },
    { type: "use", tool: "can", tile },
    { type: "shoot", down: dice.chance(0.8) },
    interact,
    interact,
    { type: "craft", recipe: dice.pick(["crossbow", "mortar", "wall"]) },
    { type: "place", item: dice.pick(["wall", "wall", "turret", "sprinkler"]), square },
    { type: "pickUp", square: dice.pick([square, ...farm.structures.map((each) => each.square)]) },
    { type: "ping", ...enemy },
    // By day this is the vote for night: taken back here, or random players would end every day before they cook.
    { type: "ready", ready: farm.phase === "morning" },
    { type: "buy", crop: dice.pick<SeedId>([crop, "marigold", "thornbush", "puffball"]), count: dice.below(5) },
    { type: "buyTech", tech: dice.pick(["bigCan", "quickStove", "sprinkler", "turret"]) },
    { type: "buyLand", land: dice.pick(["south", "east", "west", "north"]) },
    { type: "chooseOrder", special: dice.chance(0.5) },
    { type: "buyBlueprint", blueprint: dice.pick<BlueprintId>(["slowCooker", "bigPot", "rainBarrel", "beehives", "rapid", "twinBolts"]) },
    { type: "fit", holder: "kitchen", blueprint: dice.pick<BlueprintId | null>([null, "bigPot", "slowCooker"]) },
    { type: "fit", holder: "field", blueprint: dice.pick<BlueprintId | null>([null, "rainBarrel", "beehives"]) },
    { type: "fit", holder: "crossbow", blueprint: dice.pick<BlueprintId | null>([null, "twinBolts", "barbed"]) },
    { type: "buyGear", gear: dice.pick<GearId>(["chef", "builder", "ammo", "light", "medic"]) },
    { type: "wear", gearSlot: "belt", gear: dice.pick<GearId | null>([null, "chef", "builder", "ammo", "medic"]) },
    { type: "makeGadget", gadget: dice.pick(["glueTrap", "shellWall"]) },
    { type: "place", item: dice.pick(["glueTrap", "shellWall"]), square },
  ]);
}

/** What the events say happened to the money. */
function earnings(events: readonly GameEvent[], { tech }: Farm): number {
  // Two bought in one tick: the second already cost more.
  const boughtBefore = (index: number, id: TechId) => events.slice(0, index).filter((each) => each.type === "boughtTech" && each.tech === id).length;
  return events.reduce((sum, event, index) => {
    if (event.type === "vanArrived") return sum + event.paid + event.tip;
    if (event.type === "delivered") return sum + event.paid;
    if (event.type === "bought") return sum - event.count * seedPrice(event.crop);
    if (event.type === "gifted") return sum + event.paid;
    if (event.type === "boughtLand") return sum - LAND[event.land].price;
    if (event.type === "boughtBlueprint") return sum - BLUEPRINTS[event.blueprint].price;
    if (event.type === "boughtGear") return sum - GEAR[event.gear].price;
    return event.type === "boughtTech" ? sum - nextPrice(event.tech, tech[event.tech] + boughtBefore(index, event.tech)) : sum;
  }, 0);
}

function everyNumber(value: unknown): readonly number[] {
  if (typeof value === "number") return [value];
  return typeof value === "object" && value !== null ? Object.values(value).flatMap(everyNumber) : [];
}

/** Where a wall is, only a dodge with Vault may be. */
const isOnWall = (player: Player, { structures }: Farm): boolean => structures.some((each) => each.kind === "wall" && isInside(player, boxOf(each), PLAYER_RADIUS));

/** Everything that must be true of any farm at any time. Returns what is wrong. */
function problemsOf({ farm, players }: World): readonly string[] {
  const counts = [farm.seeds, farm.goldenSeeds, farm.crops, farm.fine, farm.byproducts, farm.second, farm.crate, farm.order, farm.tech, farm.weapons, farm.report, farm.compost, farm.branches].flatMap(everyNumber);
  const stock = (["wall", "sprinkler", ...MAKE_ITEMS] as const).map((item) => inStock(farm, item));
  const inside = ({ x, z }: Point, margin = 0) =>
    x >= WORLD_BOUNDS.minX - margin && x <= WORLD_BOUNDS.maxX + margin && z >= WORLD_BOUNDS.minZ - margin && z <= WORLD_BOUNDS.maxZ + margin;
  const rules: Readonly<Record<string, boolean>> = {
    "a count is negative or broken": [...counts, ...stock, farm.money].every((count) => Number.isInteger(count) && count >= 0),
    "owns too much": farm.tech.bigCan <= TECH.bigCan.limit && farm.tech.quickStove <= TECH.quickStove.limit && farm.second.bigCan <= TECH.bigCan.limit,
    "a weapon is too good": [...Object.values(farm.weapons), ...Object.values(farm.second.weapons)].every((level) => level <= CROSSBOW.levels.length),
    "more fine crops than crops": (Object.keys(farm.crops) as CropId[]).every((crop) => farm.fine[crop].good + farm.fine[crop].golden <= farm.crops[crop]),
    "a pocket is too full": [farm.pocket, farm.second.pocket ?? 0].every((count) => count <= MUSHROOMS.most) && farm.pocket >= 0,
    "a tile is odd": farm.tiles.every((tile) => tile.soil >= 0 && tile.soil <= SOIL.most && Number.isInteger(tile.soil) && !(tile.crop && tile.guard)),
    "two things share a square": new Set(farm.structures.map(({ square }) => square)).size === farm.structures.length,
    "something that is no turret has a make": farm.structures.every((each) => each.make === undefined || each.kind === "turret"),
    "a wall has odd health": farm.structures.every((each) => (each.kind === "wall" || each.kind === "glueTrap" ? each.hp > 0 && each.hp <= fullHp(each) : each.hp === 0)),
    "more damaged walls in stock than walls": (["wall", "shellWall"] as const).every((item) => farm.chipped.filter((each) => each.item === item).length <= inStock(farm, item)) && farm.chipped.every(({ hp }) => hp > 0),
    "a player has odd health, breath or water": players.every(({ slot, hp, stamina, water }) => {
      const body = bodyOfSeat(farm, slot);
      return hp >= 0 && hp <= body.hp && stamina >= 0 && stamina <= body.stamina && water >= 0 && water <= canSize(seatFarm(farm, slot));
    }),
    "an enemy is inside something solid": [...farm.slugs, ...farm.beetles, ...farm.spitters, ...farm.harvesters].every((enemy) => !WORLD_OBSTACLES.some((box) => isInside(enemy, box, 0))),
    "someone left the farm":
      players.every((each) => isOpen(each, farm.land)) && [...farm.slugs, ...farm.beetles, ...farm.spitters, ...farm.harvesters].every((each) => inside(each)) && farm.crows.every((each) => inside(each, CROW.hideDistance)),
    "someone is left on a wall": players.every((each) => each.roll > 0 || !isOnWall(each, farm)),
    "more beetles or spitters than allowed at once": farm.beetles.filter((each) => !each.elite).length <= MOST_BEETLES && farm.spitters.length <= MOST_SPITTERS,
    "enemies still to come below none": farm.slugsToCome >= 0 && farm.crowsToCome >= 0,
    "a seat holds or wears what it does not own": [farm.outfit, farm.second.outfit].every(isOwnedOutfit),
  };
  return Object.entries(rules).flatMap(([name, isFine]) => (isFine ? [] : [name]));
}

/** Every blueprint a seat's weapons hold and every piece it wears is its own. */
function isOwnedOutfit({ blueprints, fitted, gear, worn }: Outfit): boolean {
  return Object.values(fitted).every((id) => id === null || blueprints.includes(id)) && [worn.boots, worn.belt].every((id) => id === null || gear.includes(id));
}

/** True if a player can walk somewhere, or clear the way. */
function canGetAway(world: World, player: Player): boolean {
  const ways = ([-1, 0, 1] as const).flatMap((x) => ([-1, 0, 1] as const).map((z) => ({ x, z })));
  const moves = ways.some((way) => {
    const to = walk(player, way, PLAYER_SPEED, 0.5, solidsOf(world.farm));
    return Math.hypot(to.x - player.x, to.z - player.z) > 0.2;
  });
  return moves || world.farm.structures.some(({ square }) => canPickUp(world, player, square));
}

/** Seconds a slug may crawl without getting anywhere before it counts as stuck. */
const STUCK_SECONDS = 4;

/** Remembers when each slug last moved, and returns the ids of slugs that have been trying to crawl in vain for too long. */
function stuckSlugs({ farm, players }: World, lastMoved: Map<number, { readonly x: number; readonly z: number; readonly tick: number }>, tick: number): readonly number[] {
  if (farm.phase !== "night" || players.every(({ hp }) => hp === 0)) {
    lastMoved.clear();
    return [];
  }
  return farm.slugs.flatMap(({ id, x, z, act }) => {
    const last = lastMoved.get(id);
    const isCrawling = act === "crawl" || act === "leave";
    if (!last || !isCrawling || Math.hypot(last.x - x, last.z - z) > 0.05) lastMoved.set(id, { x, z, tick });
    return last && isCrawling && tick - last.tick > STUCK_SECONDS * TICK_HZ ? [id] : [];
  });
}

/** What both the client and the server can see, as it looks on the wire. Clients run the clock and stoves themselves, get the book only when the phase changes, and are never told how long a turret waits. */
const onTheWire = (view: View) => {
  const structures = view.structures.map((each) => ({ ...each, cooldown: 0 }));
  return encode({ type: "welcome", slot: 0, view: { ...view, book: NEW_BOOK, tick: 0, secondsLeft: 0, stoves: view.stoves.map((pot) => pot && { ...pot, seconds: 0 }), structures } });
};

/** What must be true of the book after any tick. `beaten` holds every pest the rules said was killed so far. Returns what is wrong. */
function bookProblems({ farm, events }: World, beaten: Set<number>): readonly string[] {
  const twice = events.some((event) => event.type === "killed" && beaten.has(event.id));
  for (const event of events) if (event.type === "killed") beaten.add(event.id);
  const rules: Readonly<Record<string, boolean>> = {
    "a pest was beaten twice": !twice,
    "the book counts other pests than died": sum(farm.book.beaten) === beaten.size,
    "more pests beaten with skill than beaten": withSkill(farm.book) <= sum(farm.book.beaten),
  };
  return Object.entries(rules).flatMap(([name, isFine]) => (isFine ? [] : [name]));
}

/** Ends a phase early. The van still gets to arrive, because the day skips to just before it. */
function skipAhead({ farm, ...rest }: World, ticksInPhase: number): World {
  const seconds = ticksInPhase / TICK_HZ;
  const { phase } = farm;
  const left = phase === "day" && seconds === 10 ? DAY_SECONDS - VAN_ARRIVES + 1 : seconds === PLAYED[phase] && phase !== "morning" ? 0.1 : farm.secondsLeft;
  return { ...rest, farm: left === farm.secondsLeft ? farm : { ...farm, secondsLeft: left } };
}

/** Any number of steps in each rank, and each knack or not. */
const randomTree = (dice: Dice): Tree => ({
  ranks: Object.fromEntries(RANKS.map((id) => [id, dice.below(SKILLS.steps + 1)])) as Tree["ranks"],
  knacks: KNACKS.filter(() => dice.chance(0.5)),
});

/** As many walls as were once the most a farm could have standing. */
const MOST_SCATTERED = 60;

/** Walls scattered over the farm for Vault to go over, clear of where players start. Every second one is damaged, for a Mason to move. */
function scatteredWalls(dice: Dice, { land }: Farm): readonly Structure[] {
  const squares = Array.from({ length: SQUARE_COUNT }, (_, square) => square).filter((square) => isBuildableGround(square, false, BUILD_CLEARANCE, land) && Math.hypot(squareCenter(square).x, squareCenter(square).z - SPAWN_Z) > 3);
  return squares.filter(() => dice.chance(0.06)).slice(0, MOST_SCATTERED).map((square, index) => ({ id: 1_000_000 + index, kind: "wall", square, hp: index % 2 === 0 ? WALL.hp : WALL.hp / 2, cooldown: 0 }));
}

/** What the knacks and builds did in this tick, by names no event has. */
function knacksSeen({ farm, players, events }: World): readonly string[] {
  const seen: Readonly<Record<string, boolean>> = {
    vaulted: players.some((each) => each.roll > 0 && isOnWall(each, farm)),
    shoved: events.some((event) => event.type === "hit" && event.damage === 0),
    strongWall: farm.structures.some(({ most }) => most !== undefined),
    movedDamaged: farm.chipped.length > 0,
    limber: players.some((each) => each.limber > 0),
  };
  return Object.keys(seen).filter((name) => seen[name]);
}

/** Which makes of turret were set down and which fired in this tick, each by a name no event has. */
const makesSeen = ({ events }: World): readonly string[] =>
  events.flatMap((event) => (event.type === "placed" ? [`placed.${event.item}`] : event.type === "turretShot" ? [`fired.${event.make ?? "scarecrow"}`] : []));

/** The same farm with a few golden seeds, whose seats have each found the Pink Wobbler up to twice. */
function withToys(world: World, toys: Dice): World {
  const { farm } = world;
  const found = (weapons: Farm["weapons"]) => ({ ...weapons, wobbler: 1 + toys.below(2) });
  return { ...world, farm: { ...farm, goldenSeeds: { carrot: 2, tomato: 1, pumpkin: 1, mushroom: 0 }, weapons: found(farm.weapons), second: { ...farm.second, weapons: found(farm.second.weapons) } } };
}

/** A Pink Wobbler and a crate lie somewhere on the farm from nightfall on: too few pests die here for one to drop by itself. */
function withDrop(world: World, toys: Dice): World {
  const { farm } = world;
  const drops = (["wobbler", "ribbonCrate"] as const).map((kind, index) => ({ id: farm.nextId + index, kind, crop: "carrot" as const, ...tileCenter(toys.below(12)) }));
  return { ...world, farm: { ...farm, finds: [...farm.finds, ...drops], nextId: farm.nextId + drops.length } };
}

const NORTH = entranceById("north").spawn;
/** Two harvester pests, one with its sack, run in at nightfall: the farms played here are younger than the rounds that bring them. */
const withThieves = (world: World): World => ({ ...world, farm: spawnHarvester(spawnHarvester(world.farm, NORTH), { ...NORTH, x: NORTH.x + 1 }, true) });

interface Pair {
  /** Each seat has some ranks and knacks, and their moves are timed and often a sprint. */
  readonly skilled?: boolean;
  /** Each seat owns the Pink Wobbler and swings it, and harvester pests come every night. */
  readonly hasToys?: boolean;
  /** The farm owns two of every make of turret, and the pair sets them down. */
  readonly hasMakes?: boolean;
}

/** Plays several days of two players doing random things, checking everything on the way. */
function play(seed: number, { skilled = false, hasToys = false, hasMakes = false }: Pair = {}): { readonly world: World; readonly seen: ReadonlySet<string> } {
  const dice = createDice(seed * 7919);
  // Its own stream, so outfits and the blunderbuss leave every other choice as it was.
  const kits = createDice(seed * 104_729);
  // And one more for the free pick at the workbench, for the same reason.
  const picks = createDice(seed * 1_299_709);
  const toys = createDice(seed * 15_485_863);
  const start = randomWorld(dice, kits);
  let world = hasToys ? withToys(start, toys) : start;
  const trees = createDice(seed * 15_485_863);
  // Their own stream too, so the farms without them play out as they always did.
  const makes = createDice(seed * 32_452_843);
  const tosses = createDice(seed * 49_979_687);
  if (hasMakes) world = { ...world, farm: { ...world.farm, tech: { ...world.farm.tech, ...OWNED_MAKES } } };
  if (skilled) world = { ...world, farm: { ...world.farm, skills: [randomTree(trees), randomTree(trees)], structures: scatteredWalls(trees, world.farm) } };
  /** What a client says of a move or dodge on top: Shift, and when it began. */
  const timed = () => (skilled ? { sprint: trees.chance(0.7), after: trees.below(8) } : {});
  let view = viewOf(world, 0);
  const lastDay = world.farm.day + DAYS;
  const seen = new Set<string>();
  let goals: readonly Point[] = [WELL, WORKBENCH];
  let ticksInPhase = 0;
  const lastMoved = new Map<number, { readonly x: number; readonly z: number; readonly tick: number }>();
  const beaten = new Set<number>();

  for (let tick = 1; world.farm.day < lastDay; tick += 1) {
    if (tick > MOST_TICKS) throw new Error(`seed ${seed}: stuck in the ${world.farm.phase} of day ${world.farm.day}`);
    const before = world;
    for (const player of world.players) {
      const { slot } = player;
      if (dice.chance(0.01)) goals = goals.map((goal, index) => (index === slot ? wander(dice, world) : goal));
      const goal = urgent(world, player) ?? goals[slot] ?? WELL;
      const toward = (gap: number) => (Math.abs(gap) < 0.6 ? 0 : gap > 0 ? 1 : -1);
      const said: unknown[] = [];
      const way = { x: toward(goal.x - player.x), z: toward(goal.z - player.z) };
      if (tick % 5 === slot) said.push({ type: "move", ...way, seq: tick, ...timed() });
      if (dice.chance(0.3)) said.push(attempt(dice, world, player, tick));
      if (skilled && trees.chance(0.03)) said.push({ type: "roll", ...way, seq: tick, ...timed() });
      if (dice.chance(0.05)) said.push(nonsense(dice));
      if (kits.chance(0.01)) said.push({ type: "tool", tool: "blunderbuss" }, { type: "spring", seq: tick, angle: kits.value() * 6 - 3 }, nonsense(kits, ["spring"]));
      if (picks.chance(0.02)) said.push({ type: "choose", blueprint: picks.pick<BlueprintId>(["twinBolts", "barbed", "sticky", "triple", "slugShot", "springStock"]) });
      if (tosses.chance(0.01)) said.push({ type: "toss", angle: tosses.value() * 6 - 3, distance: tosses.value() * 6 }, nonsense(tosses, ["toss"]));
      if (hasToys && toys.chance(0.05)) said.push({ type: "tool", tool: "wobbler" }, { type: "shoot", down: true });
      if (hasMakes && makes.chance(0.1)) said.push({ type: "place", item: makes.pick(MAKE_ITEMS), square: squareAt({ x: player.x + makes.value() * 5 - 2.5, z: player.z + makes.value() * 5 - 2.5 }) ?? 0 });
      if (hasMakes && makes.chance(0.02)) said.push({ type: "buyTech", tech: makes.pick(MAKE_ITEMS) });
      for (const each of said) {
        const message = parseClientMessage(JSON.stringify(each));
        if (message && message.type !== "join" && !("t" in message)) world = applyAction(world, slot, message);
      }
    }
    const stepped = stepWorld(world, 1 / TICK_HZ);
    // The book counts and the stars pay as on the server, which does both for every tick it publishes.
    world = { ...stepped, farm: countTick(before.farm, stepped.events, stepped.farm) };
    if (hasToys && before.farm.phase !== "night" && world.farm.phase === "night") world = withThieves(withDrop(world, toys));

    const where = `seed ${seed}, tick ${tick}, ${world.farm.phase}`;
    if (stuckSlugs(world, lastMoved, tick).length > 0) throw new Error(`${where}: a slug is stuck`);
    if (world.farm.money - before.farm.money !== earnings(world.events, before.farm)) throw new Error(`${where}: money appeared from nowhere`);
    const problems = [...problemsOf(world), ...bookProblems(world, beaten)];
    if (problems.length > 0) throw new Error(`${where}: ${problems.join(", ")}`);
    for (const name of [...world.events.map(({ type }) => type), ...knacksSeen(world), ...makesSeen(world)]) seen.add(name);

    const snapshot = diff(before, world, tick);
    if (snapshot) view = applySnapshot(view, JSON.parse(encode({ type: "snapshot", ...snapshot })) as Snapshot);
    if (world.farm.phase !== before.farm.phase && JSON.stringify(view.book) !== JSON.stringify(world.farm.book)) throw new Error(`${where}: the client's book is old`);
    if (tick % 20 === 0) {
      // NaN never goes away by itself, so looking now and then is enough.
      if (!everyNumber([world.farm, world.players, world.shots]).every(Number.isFinite)) throw new Error(`${where}: a number is not finite`);
      if (onTheWire(view) !== onTheWire(viewOf(world, 0))) throw new Error(`${where}: the client's copy is wrong`);
      if (!world.players.every((player) => player.hp === 0 || canGetAway(world, player))) throw new Error(`${where}: a player is stuck`);
    }
    ticksInPhase = world.farm.phase === before.farm.phase ? ticksInPhase + 1 : 0;
    world = skipAhead({ ...world, events: [] }, ticksInPhase);
  }
  if (world.farm.book.nights !== DAYS) throw new Error(`seed ${seed}: ${world.farm.book.nights} nights counted in ${DAYS} days`);
  return { world, seen };
}

test(`${SEEDS} farms survive ${DAYS} days of two players pressing everything at random`, { timeout: 480_000 }, () => {
  const seen = new Set<string>();
  for (const seed of [...Array.from({ length: SEEDS }, (_, index) => index + 1), STICKY_FARM, BARBED_FARM]) for (const type of play(seed).seen) seen.add(type);
  for (let seed = 1; seed <= TOY_FARMS; seed += 1) for (const type of play(seed, { hasToys: true, skilled: true }).seen) seen.add(type);

  // Proof that the chaos reached every part of the rules, so the checks above mean something.
  const everything: Readonly<Record<GameEvent["type"], true>> = {
    planted: true, watered: true, harvested: true, chopped: true, cooking: true, taken: true, done: true, burnt: true, blocked: true,
    delivered: true, vanArrived: true, vanLeft: true, bellRung: true, bought: true, boughtTech: true, crafted: true, placed: true, pickedUp: true,
    repaired: true, broken: true, sprinkled: true, refilled: true, empty: true, downed: true, revived: true, rolled: true, pinged: true,
    shot: true, turretShot: true, burst: true, hit: true, killed: true, eaten: true,
    windup: true, lunged: true, interrupted: true, marked: true, dived: true, stole: true, dropped: true, escaped: true, hurt: true,
    nightKind: true, waveComing: true, waveCame: true, staggered: true, finish: true, perfectDodge: true, ricochet: true,
    scraped: true, crashed: true, raised: true, slammed: true, swelled: true, splashed: true, jammed: true, called: true,
    composted: true, fed: true, sown: true, uprooted: true, pricked: true, puffed: true, found: true,
    boughtLand: true, clearedTile: true, boughtBlueprint: true, fitted: true, boughtGear: true, wore: true, gained: true,
    chosenOrder: true, gifted: true, glued: true, madeGadget: true,
    bleeding: true, tagged: true, stuck: true, thrown: true, thrownOff: true,
    swung: true, rareDropped: true, rareFound: true, rattled: true, goldenSeed: true, sackBurst: true, bloating: true, popped: true,
    surfaced: true, gnawed: true, burrowed: true,
    pocketed: true, tossed: true,
  };
  // Too rare for random presses: a special order met with its wish, a weak-point kill, buying land at its sign, holding E a whole
  // second on an overgrown tile, a slug crawling over a glue trap. orders.test.ts, workshop.test.ts and land.test.ts cover them.
  const notYet = new Set(["gifted", "gained", "boughtLand", "clearedTile", "glued"]);
  // Random presses almost never fill the order and then hold E at the well for a whole second; bell.test.ts covers the bell.
  // The Magpie Queen calls only at half health on a tenth night, and a beetle slams only when crowded a whole second; queen.test.ts and beetles.test.ts cover them.
  // A ricochet needs a killing crossbow bolt with another enemy close behind, which random presses rarely line up.
  // A drop falls on one night in twenty of those whose pests all die; rare.test.ts covers it.
  // A rattle claps only on a farm that owns one: the farms with every make, below, hear it.
  // One harvester pest in ten that dies leaves a golden seed, a gold sack seldom meets anyone here who aims, and no bloated slug comes before
  // round 28; harvesters.test.ts and bloated.test.ts cover them.
  const PENDING = new Set(["goldenSeed", "sackBurst", "bloating", "popped", "called", "raised", "slammed", "ricochet", "rareDropped", "rattled", ...notYet]);
  expect(Object.keys(everything).filter((type) => !seen.has(type) && type !== "bellRung" && !PENDING.has(type))).toEqual([]);
});

test("a dozen farms whose players have ranks and knacks survive it too: nobody has more health or breath than their own body allows, or is left on a wall they vaulted", { timeout: 240_000 }, () => {
  const farms = [...Array.from({ length: 12 }, (_, index) => index + 1), CHOPPING_FARM, SHOVING_FARM];
  const seen = new Set(farms.flatMap((seed) => [...play(seed, { skilled: true }).seen]));

  // Kicks, perfect dodges, revives and Last stand are too rare for a dozen farms; ranks.test.ts and bodyKnacks.test.ts have them.
  expect([...seen]).toEqual(expect.arrayContaining(["rolled", "hurt", "harvested", "watered", "planted", "chopped", "repaired", "vaulted", "shoved", "strongWall", "movedDamaged", "limber"]));
});

test("farms whose pair owns every make of turret survive it too: every make is set down and does its work", { timeout: 240_000 }, () => {
  const seen = new Set(Array.from({ length: MAKE_FARMS }, (_, index) => index + 1).flatMap((seed) => [...play(seed, { hasMakes: true }).seen]));

  const expected = [...MAKE_ITEMS.map((item) => `placed.${item}`), "fired.scarecrow", "fired.mortar", "fired.bolt", "rattled"];
  expect(expected.filter((name) => !seen.has(name))).toEqual([]);
});

test("the same farm and the same actions always play out the same way", { timeout: 30_000 }, () => {
  expect(play(3).world).toEqual(play(3).world);
});
