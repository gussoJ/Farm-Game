// Land beyond the home farm: buying it at its sign, clearing the east field, the woodland's mushrooms and the windmill.
import { nextRandom } from "./random";
import { type CropId, distance, type Farm, type LandId, nearest, type Player, type Slot, type Tile, type World } from "./state";
import { CLEARING, LAND, SIGN_REACH, TILE_REACH, WINDMILL_COMPOST } from "./tuning";
import { tileCenter, zoneOfTile } from "./world";

/** Crops whose seeds can turn up while clearing. */
const WILD_SEEDS: readonly CropId[] = ["carrot", "tomato", "pumpkin"];

/** Morning and day only: at dusk the night's ways in are planned from the land owned, and new land would put them inside it. */
export function canBuyLand(farm: Pick<Farm, "phase" | "money" | "land">, player: Player, land: LandId): boolean {
  return (farm.phase === "morning" || farm.phase === "day") && !farm.land[land] && farm.money >= LAND[land].price && distance(player, LAND[land].sign) <= SIGN_REACH;
}

/** Bought at its sign: the fence moves out, its ways in open, and the woodland's mushrooms come up at once. */
export function buyLand(world: World, slot: Slot, land: LandId): World {
  const { farm } = world;
  const player = world.players.find((each) => each.slot === slot);
  if (!player || !canBuyLand(farm, player, land)) return world;
  const owned = { ...farm.land, [land]: true };
  return {
    ...world,
    farm: { ...farm, money: farm.money - LAND[land].price, land: owned, tiles: tendWoods(farm.tiles, owned) },
    events: [...world.events, { type: "boughtLand", slot, land }],
  };
}

/** The woodland's beds grow mushrooms by themselves: a bare bed gets one, and every mushroom is watered by the damp. */
function tendWoods(tiles: readonly Tile[], land: Farm["land"]): readonly Tile[] {
  if (!land.west) return tiles;
  return tiles.map((tile, index) => {
    if (zoneOfTile(index) !== "west") return tile;
    if (tile.crop === null && tile.guard === null) return { ...tile, crop: "mushroom", grown: 0, watered: true };
    return tile.crop === "mushroom" ? { ...tile, watered: true } : tile;
  });
}

/** After the field's own dawn: mushrooms come back and the windmill leaves compost. */
export function dawnLand(farm: Farm): Farm {
  return { ...farm, tiles: tendWoods(farm.tiles, farm.land), compost: farm.compost + (farm.land.north ? WINDMILL_COMPOST : 0) };
}

/** Tiles that can be sown: on land owned, cleared, and not a woodland bed. */
export function isSowable(farm: Pick<Farm, "land">, tile: Tile, index: number): boolean {
  const zone = zoneOfTile(index);
  return !tile.overgrown && zone !== "west" && (zone === "home" || farm.land[zone]);
}

/** The overgrown tile to clear: the one pointed at if in reach, else the nearest in reach, on land owned. */
export function overgrownInReach(world: World, player: Player, pointed: number | null): number | null {
  const isClearable = (index: number) => {
    const tile = world.farm.tiles[index];
    return tile?.overgrown === true && world.farm.land.east && distance(player, tileCenter(index)) <= TILE_REACH;
  };
  if (pointed !== null && isClearable(pointed)) return pointed;
  const options = world.farm.tiles.flatMap((_, index) => (isClearable(index) ? [{ ...tileCenter(index), index }] : []));
  return nearest(player, options)?.index ?? null;
}

/** E pressed on an overgrown tile: clearing starts, and goes on while E is held. */
export function startClearing(world: World, player: Player, tile: number): World {
  const clearing = [...world.farm.clearing.filter((each) => each.slot !== player.slot), { slot: player.slot, tile, seconds: 0 }];
  return { ...world, farm: { ...world.farm, clearing } };
}

/** E let go: the tile stays overgrown. */
export function stopClearing(world: World, slot: Slot): World {
  if (!world.farm.clearing.some((each) => each.slot === slot)) return world;
  return { ...world, farm: { ...world.farm, clearing: world.farm.clearing.filter((each) => each.slot !== slot) } };
}

/** The tile is clear. Now and then seeds turn up in the weeds. */
function clearTile(world: World, slot: Slot, index: number): World {
  const { farm } = world;
  const [roll, afterRoll] = nextRandom(farm.random);
  const [kind, random] = nextRandom(afterRoll);
  const found = roll < CLEARING.seedChance ? (WILD_SEEDS[Math.floor(kind * WILD_SEEDS.length)] ?? null) : null;
  const seeds = found ? { ...farm.seeds, [found]: farm.seeds[found] + CLEARING.seeds } : farm.seeds;
  const tiles = farm.tiles.map((tile, at) => (at === index ? { ...tile, overgrown: false } : tile));
  return { ...world, farm: { ...farm, tiles, seeds, random }, events: [...world.events, { type: "clearedTile", slot, tile: index, seeds: found }] };
}

/** Each tick: whoever holds E on an overgrown tile in reach clears it after CLEARING.seconds. */
export function stepClearing(world: World, seconds: number): World {
  return world.farm.clearing.reduce((now, old) => {
    const player = now.players.find((each) => each.slot === old.slot);
    const stillThere = player && player.hp > 0 && now.farm.tiles[old.tile]?.overgrown && distance(player, tileCenter(old.tile)) <= TILE_REACH;
    const others = now.farm.clearing.filter((each) => each.slot !== old.slot);
    if (!stillThere) return { ...now, farm: { ...now.farm, clearing: others } };
    const held = { ...old, seconds: old.seconds + seconds };
    if (held.seconds < CLEARING.seconds) return { ...now, farm: { ...now.farm, clearing: [...others, held] } };
    return clearTile({ ...now, farm: { ...now.farm, clearing: others } }, old.slot, old.tile);
  }, world);
}
