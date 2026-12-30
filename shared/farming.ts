// What players do in the field besides picking and watering: sowing seeds and compost, the compost heap,
// pulling up defensive plants, and the things that lie about by day.
import { isReady } from "./field";
import { ripeInReach, startPicking } from "./harvest";
import { isSowable, overgrownInReach, startClearing } from "./land";
import { isDrop, isDropKind } from "./rare";
import { cleared, ripen } from "./soil";
import { type CropId, distance, type Farm, fullHp, type GameEvent, nearest, type Player, type SeedId, type Sowable, type Structure, type Tile, type World } from "./state";
import { BUILD_REACH, COMPOST, COMPOST_HEAP, CROPS, DEFENSES, FINDS, PLAYER_MAX_HP, SOIL, TILE_REACH } from "./tuning";
import { squareCenter, tileCenter } from "./world";

/** What E does in the field, after helping a partner, the kitchen, the well and the bell. */
export type FarmInteraction =
  | { readonly kind: "harvest"; readonly tile: number }
  | { readonly kind: "compost" }
  | { readonly kind: "uproot"; readonly tile: number }
  | { readonly kind: "find"; readonly id: number }
  | { readonly kind: "mend"; readonly wall: number }
  | { readonly kind: "clear"; readonly tile: number };

const isCrop = (seed: SeedId): seed is CropId => seed in CROPS;

function tileInReach(player: Player, tile: number): boolean {
  return distance(player, tileCenter(tile)) <= TILE_REACH;
}

function changeTile(farm: Farm, index: number, tile: Tile): Farm {
  return { ...farm, tiles: farm.tiles.map((each, at) => (at === index ? tile : each)) };
}

/** Seeds or compost on a tile. Seeds need a bare tile; compost goes on any tile once a day. */
export function sow(world: World, player: Player, index: number, what: Sowable): World {
  const tile = world.farm.tiles[index];
  if (!tile || !tileInReach(player, index)) return world;
  if (what === "compost") return feed(world, player, index, tile);
  const { farm } = world;
  // Mushrooms grow only in the woodland's beds, which tend themselves.
  if (what === "mushroom" || tile.crop !== null || tile.guard !== null || farm.seeds[what] === 0 || !isSowable(farm, tile, index)) return world;
  const planted: Tile = isCrop(what)
    ? { ...cleared(tile), crop: what }
    : { ...cleared(tile), guard: { kind: what, uses: DEFENSES[what].uses } };
  return {
    ...world,
    farm: { ...changeTile(farm, index, planted), seeds: { ...farm.seeds, [what]: farm.seeds[what] - 1 } },
    events: [...world.events, { type: "planted", slot: player.slot, tile: index }],
  };
}

/** Compost: richer soil, and half a day's growth for whatever is there. A crop it ripens is judged at once. */
function feed(world: World, player: Player, index: number, tile: Tile): World {
  const { farm } = world;
  if (farm.compost === 0 || tile.composted) return world;
  const most = tile.crop ? CROPS[tile.crop].days : tile.guard ? DEFENSES[tile.guard.kind].days : 0;
  const fed: Tile = {
    ...tile,
    soil: Math.min(SOIL.most, tile.soil + SOIL.compost),
    grown: Math.min(most, tile.grown + COMPOST.growth),
    composted: true,
  };
  const ripened = !isReady(tile) && isReady(fed);
  const tiles = farm.tiles.map((each, at) => (at === index ? fed : each));
  const [judged, random] = ripened ? ripen(tiles, index, farm.random, farm.fitted.field === "beehives") : [fed, farm.random];
  return {
    ...world,
    farm: { ...changeTile(farm, index, judged), compost: farm.compost - 1, random },
    events: [...world.events, { type: "fed", slot: player.slot, tile: index }],
  };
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

/** Takes a find: a branch is kept for a wall, mushrooms are eaten, a crate is opened. */
function take(world: World, player: Player, id: number): World {
  const { farm } = world;
  const find = farm.finds.find((each) => each.id === id);
  if (!find || isDropKind(find.kind)) return world;
  const finds = farm.finds.filter((each) => each !== find);
  const event: GameEvent = { type: "found", slot: player.slot, kind: find.kind, x: find.x, z: find.z };
  const healed = world.players.map((each) => (each.slot === player.slot ? { ...each, hp: Math.min(PLAYER_MAX_HP, each.hp + FINDS.heal) } : each));
  const seeds = { ...farm.seeds, [find.crop]: farm.seeds[find.crop] + FINDS.crateSeeds };
  const changes: Partial<Farm> = find.kind === "branch" ? { branches: farm.branches + 1 } : find.kind === "crate" ? { seeds } : {};
  return {
    ...world,
    farm: { ...farm, ...changes, finds },
    players: find.kind === "mushrooms" ? healed : world.players,
    events: [...world.events, event],
  };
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
  const find = nearest(player, farm.finds.filter((each) => !isDrop(each) && distance(player, each) <= FINDS.reach));
  if (find) return { kind: "find", id: find.id };
  if (distance(player, COMPOST_HEAP) <= COMPOST.reach && mostPlentiful(farm)) return { kind: "compost" };
  const ripe = ripeInReach(world, player, pointed);
  if (ripe !== null) return { kind: "harvest", tile: ripe };
  const guarded = pointed === null ? undefined : farm.tiles[pointed];
  if (pointed !== null && guarded?.guard && tileInReach(player, pointed)) return { kind: "uproot", tile: pointed };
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
