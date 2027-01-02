// What players do in the field besides picking and watering: sowing seeds and compost, the compost heap,
// pulling up defensive plants, and the things that lie about by day.
import { isReady } from "./field";
import { reachesTile, ripeInReach, startPicking } from "./harvest";
import { isSowable, overgrownInReach, startClearing } from "./land";
import { canUse, eat, hasRoom, isAloft, pocketOne } from "./mushrooms";
import { isDrop, isDropKind } from "./rare";
import { bodyIn } from "./skills";
import { cleared, ripen } from "./soil";
import { type CropId, distance, type Farm, type Find, fullHp, type GameEvent, nearest, type Player, type SeedId, type Slot, type Sowable, type Structure, type Tile, type World } from "./state";
import { BUILD_REACH, COMPOST, COMPOST_HEAP, CROPS, DEFENSES, FINDS, SKILLS, SOIL } from "./tuning";
import { squareCenter } from "./world";

/** What E does in the field, after helping a partner, the kitchen, the well and the bell. */
export type FarmInteraction =
  | { readonly kind: "harvest"; readonly tile: number }
  | { readonly kind: "compost" }
  | { readonly kind: "uproot"; readonly tile: number }
  | { readonly kind: "find"; readonly id: number }
  | { readonly kind: "mend"; readonly wall: number }
  | { readonly kind: "clear"; readonly tile: number };

const isCrop = (seed: SeedId): seed is CropId => seed in CROPS;

function changeTile(farm: Farm, index: number, tile: Tile): Farm {
  return { ...farm, tiles: farm.tiles.map((each, at) => (at === index ? tile : each)) };
}

/** Seeds or compost on a tile. A golden seed of the crop goes before a plain one. Seeds need a bare tile; compost goes on any tile once a day. */
export function sow(world: World, player: Player, index: number, what: Sowable): World {
  const tile = world.farm.tiles[index];
  if (!tile || !reachesTile(world.farm, player, index)) return world;
  if (what === "compost") return feed(world, player, index, tile);
  const { farm } = world;
  // Mushrooms grow only in the woodland's beds, which tend themselves.
  const isGolden = isCrop(what) && farm.goldenSeeds[what] > 0;
  if (what === "mushroom" || tile.crop !== null || tile.guard !== null || (farm.seeds[what] === 0 && !isGolden) || !isSowable(farm, tile, index)) return world;
  const planted: Tile = isCrop(what)
    ? { ...cleared(tile), crop: what, ...(isGolden && { golden: true }) }
    : { ...cleared(tile), guard: { kind: what, uses: DEFENSES[what].uses } };
  const spent = isGolden ? { goldenSeeds: { ...farm.goldenSeeds, [what]: farm.goldenSeeds[what] - 1 } } : { seeds: { ...farm.seeds, [what]: farm.seeds[what] - 1 } };
  return {
    ...world,
    farm: { ...changeTile(farm, index, planted), ...spent },
    events: [...world.events, { type: "planted", slot: player.slot, tile: index }],
  };
}

/** Whatever is on `tile` grows `days` at once, as far as it can. A crop that ripens is judged now. */
function growNow(farm: Farm, index: number, tile: Tile, days: number): Farm {
  const most = tile.crop ? CROPS[tile.crop].days : tile.guard ? DEFENSES[tile.guard.kind].days : 0;
  const grown: Tile = { ...tile, grown: Math.min(most, tile.grown + days) };
  const later = changeTile(farm, index, grown);
  if (isReady(tile) || !isReady(grown)) return later;
  const [judged, random] = ripen(later.tiles, index, farm.random, farm.fitted.field === "beehives");
  return { ...changeTile(farm, index, judged), random };
}

/** Compost: richer soil, and half a day's growth for whatever is there. */
function feed(world: World, player: Player, index: number, tile: Tile): World {
  const { farm } = world;
  if (farm.compost === 0 || tile.composted) return world;
  const fed: Tile = { ...tile, soil: Math.min(SOIL.most, tile.soil + SOIL.compost), composted: true };
  return {
    ...world,
    farm: { ...growNow(farm, index, fed, COMPOST.growth), compost: farm.compost - 1 },
    events: [...world.events, { type: "fed", slot: player.slot, tile: index }],
  };
}

/** Green thumb: once a day, the first tile this player waters grows a whole day at once. The very same farm if there is none left today. */
export function greenThumb(farm: Farm, slot: Slot, index: number): Farm {
  const tile = farm.tiles[index];
  const used = farm.report.greenThumbs ?? [];
  const isLeft = bodyIn(farm).knacks.greenThumb && used.filter((each) => each === slot).length < SKILLS.knacks.greenThumb.tiles;
  if (!tile || !isLeft) return farm;
  return { ...growNow(farm, index, tile, 1), report: { ...farm.report, greenThumbs: [...used, slot] } };
}

/** The kind of tops, vines or seeds there are most of, if enough for one compost. */
function mostPlentiful({ byproducts }: Pick<Farm, "byproducts">): CropId | null {
  const kinds = (Object.keys(byproducts) as CropId[]).sort((a, b) => byproducts[b] - byproducts[a]);
  const top = kinds[0];
  return top !== undefined && byproducts[top] >= COMPOST.byproducts ? top : null;
}

function addCompost(world: World, player: Player): World {
  const { farm } = world;
  const kind = mostPlentiful(farm);
  if (!kind) return world;
  const byproducts = { ...farm.byproducts, [kind]: farm.byproducts[kind] - COMPOST.byproducts };
  return {
    ...world,
    farm: { ...farm, byproducts, compost: farm.compost + 1 },
    events: [...world.events, { type: "composted", slot: player.slot }],
  };
}

function uproot(world: World, player: Player, index: number): World {
  const tile = world.farm.tiles[index];
  if (!tile?.guard) return world;
  return {
    ...world,
    farm: changeTile(world.farm, index, cleared(tile)),
    events: [...world.events, { type: "uprooted", slot: player.slot, tile: index }],
  };
}

/** Takes a find: a branch is kept for a wall, a crate is opened, and mushrooms are eaten by someone who is hurt and taken along by anyone else. */
function take(world: World, player: Player, id: number): World {
  const { farm } = world;
  const find = farm.finds.find((each) => each.id === id);
  if (!find || isDropKind(find.kind)) return world;
  const rest = { ...farm, finds: farm.finds.filter((each) => each !== find) };
  if (find.kind === "mushrooms") {
    if (player.hp < bodyIn(farm).hp) return eat({ ...world, farm: rest }, player, find);
    return hasRoom(farm) ? pocketOne(world, player, find) : world;
  }
  const event: GameEvent = { type: "found", slot: player.slot, kind: find.kind, x: find.x, z: find.z };
  const seeds = { ...farm.seeds, [find.crop]: farm.seeds[find.crop] + FINDS.crateSeeds };
  const changes: Partial<Farm> = find.kind === "branch" ? { branches: farm.branches + 1 } : { seeds };
  return { ...world, farm: { ...rest, ...changes }, events: [...world.events, event] };
}

/** A branch mends a wall at once, all the way. */
function mend(world: World, player: Player, id: number): World {
  const { farm } = world;
  const wall = farm.structures.find((each) => each.id === id);
  if (!wall || farm.branches === 0) return world;
  const structures = farm.structures.map((each) => (each === wall ? { ...each, hp: fullHp(each) } : each));
  return {
    ...world,
    farm: { ...farm, structures, branches: farm.branches - 1 },
    events: [...world.events, { type: "repaired", slot: player.slot, square: wall.square }],
  };
}

function damagedWallInReach({ structures }: Farm, player: Player): Structure | null {
  const damaged = structures.filter((each) => each.kind === "wall" && each.hp < fullHp(each) && distance(player, squareCenter(each.square)) <= BUILD_REACH);
  return nearest(player, damaged.map((wall) => ({ ...squareCenter(wall.square), wall })))?.wall ?? null;
}

/** What E would do in the field. A find underfoot first, then the heap, a ripe crop, a defensive plant pointed at, a wall to mend with a branch. */
export function farmInteraction(world: World, player: Player, pointed: number | null): FarmInteraction | null {
  const { farm } = world;
  const isOffered = (find: Find) => !isDrop(find) && !isAloft(find, farm.secondsLeft) && (find.kind !== "mushrooms" || canUse(farm, player));
  const find = nearest(player, farm.finds.filter((each) => isOffered(each) && distance(player, each) <= FINDS.reach));
  if (find) return { kind: "find", id: find.id };
  if (distance(player, COMPOST_HEAP) <= COMPOST.reach && mostPlentiful(farm)) return { kind: "compost" };
  const ripe = ripeInReach(world, player, pointed);
  if (ripe !== null) return { kind: "harvest", tile: ripe };
  const guarded = pointed === null ? undefined : farm.tiles[pointed];
  if (pointed !== null && guarded?.guard && reachesTile(farm, player, pointed)) return { kind: "uproot", tile: pointed };
  const overgrown = overgrownInReach(world, player, pointed);
  if (overgrown !== null) return { kind: "clear", tile: overgrown };
  const wall = farm.branches > 0 && farm.phase !== "morning" ? damagedWallInReach(farm, player) : null;
  return wall && { kind: "mend", wall: wall.id };
}

export function doFarm(world: World, player: Player, interaction: FarmInteraction): World {
  switch (interaction.kind) {
    case "harvest":
      return startPicking(world, player, interaction.tile);
    case "compost":
      return addCompost(world, player);
    case "uproot":
      return uproot(world, player, interaction.tile);
    case "find":
      return take(world, player, interaction.id);
    case "mend":
      return mend(world, player, interaction.wall);
    case "clear":
      return startClearing(world, player, interaction.tile);
  }
}
