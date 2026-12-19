import { canRing } from "./bell";
import { craft } from "./crafting";
import { tileBehind } from "./world";
import { buySeeds } from "./economy";
import { isReady, tileCenter } from "./field";
import { type KitchenUse, kitchenUse, useKitchen } from "./kitchen";
import { arrive } from "./movement";
import { ping } from "./pings";
import {
  type Buildable,
  type CraftedWeapon,
  type CropId,
  type DishId,
  distance,
  type EnemyKind,
  EMPTY_TILE,
  type GameEvent,
  type MoveInput,
  type Player,
  type Point,
  type Recipe,
  seatFarm,
  type Slot,
  type TechId,
  type Tile,
  type Tool,
  type World,
} from "./state";
import { pickUp, place, solidsOf, wallToRepair } from "./structures";
import { buyTech, canSize } from "./tech";
import { CROPS, FINISH, PLAYER_MAX_HP, PLAYER_SLOTS, SHOT_BUFFER, REVIVE_REACH, STAMINA, TICK_HZ, TILE_REACH, WELL, WELL_REACH } from "./tuning";
import { AMMO, ammoFor, gunOf, handOver, isWeapon } from "./weapons";
import { finishable, finishOff } from "./hits";

const CRAFTED: readonly CraftedWeapon[] = ["crossbow", "mortar", "blunderbuss"];

/** The server tick whose enemies the player was looking at when they acted. The server measures their lag from it. */
interface Seen {
  readonly seen?: number;
}

export type Action =
  /**
   * `seq` counts up, so the client can match server positions to its own prediction. `sprint`: Shift is held.
   * `after`: ticks into the move before at which this one began on the client.
   */
  | ({ readonly type: "move" | "roll"; readonly seq: number; readonly sprint?: boolean; readonly after?: number } & MoveInput & Seen)
  /** `distance` is how many meters away the player points. */
  | ({ readonly type: "aim"; readonly angle: number; readonly distance: number } & Seen)
  | { readonly type: "tool"; readonly tool: Tool }
  | { readonly type: "use"; readonly tool: "seeds"; readonly tile: number; readonly crop: CropId }
  | { readonly type: "use"; readonly tool: "can"; readonly tile: number }
  | ({ readonly type: "shoot"; readonly down: boolean } & Seen)
  /** Does whatever fits where the player stands. `dish` is the recipe picked for the cutting board. */
  | { readonly type: "interact"; readonly down: boolean; readonly tile: number | null; readonly dish: DishId | null }
  | { readonly type: "craft"; readonly recipe: Recipe }
  | { readonly type: "place"; readonly item: Buildable; readonly square: number }
  | { readonly type: "pickUp"; readonly square: number }
  | ({ readonly type: "ping" } & Point)
  | { readonly type: "ready"; readonly ready: boolean }
  | { readonly type: "buy"; readonly crop: CropId; readonly count: number }
  | { readonly type: "buyTech"; readonly tech: TechId };

/** Actions that count as work, so they need both players, daylight or night, and someone standing. */
type Work = Extract<Action, { type: "use" | "shoot" | "interact" | "craft" | "place" | "pickUp" }>;

export type Interaction =
  | KitchenUse
  | { readonly kind: "revive" | "refill" | "bell" }
  | { readonly kind: "harvest"; readonly tile: number }
  | { readonly kind: "repair"; readonly wall: number }
  | { readonly kind: "finish"; readonly enemy: EnemyKind; readonly id: number };

function changePlayer(world: World, player: Player, change: Partial<Player>, ...events: GameEvent[]): World {
  const players = world.players.map((each) => (each.slot === player.slot ? { ...each, ...change } : each));
  return { ...world, players, events: [...world.events, ...events] };
}

function changeTile(world: World, index: number, tile: World["farm"]["tiles"][number]): World["farm"]["tiles"] {
  return world.farm.tiles.map((each, at) => (at === index ? tile : each));
}

function canReach(player: Player, tile: number): boolean {
  return distance(player, tileCenter(tile)) <= TILE_REACH;
}

function plant(world: World, player: Player, index: number, crop: CropId): World {
  const { farm } = world;
  if (farm.tiles[index]?.crop !== null || farm.seeds[crop] === 0 || !canReach(player, index)) return world;
  const seeds = { ...farm.seeds, [crop]: farm.seeds[crop] - 1 };
  return {
    ...world,
    // Soil a sprinkler wetted this morning stays wet.
    farm: { ...farm, seeds, tiles: changeTile(world, index, { ...EMPTY_TILE, watered: farm.tiles[index].watered, crop }) },
    events: [...world.events, { type: "planted", slot: player.slot, tile: index }],
  };
}

const isThirsty = (tile: Tile | undefined): boolean => tile?.crop != null && !tile.watered && !isReady(tile);

/** One pour waters the tile pointed at and the one behind it, seen from the player. */
function water(world: World, player: Player, index: number): World {
  if (player.water === 0 || !canReach(player, index)) return world;
  const wetted = [index, tileBehind(player, index)].filter((each): each is number => each !== null && isThirsty(world.farm.tiles[each]));
  if (wetted.length === 0) return world;
  const tiles = world.farm.tiles.map((tile, at) => (wetted.includes(at) ? { ...tile, watered: true } : tile));
  const events = wetted.map((tile): GameEvent => ({ type: "watered", slot: player.slot, tile }));
  return changePlayer({ ...world, farm: { ...world.farm, tiles } }, player, { water: player.water - 1 }, ...events);
}

function harvest(world: World, player: Player, index: number): World {
  const { farm } = world;
  const tile = farm.tiles[index];
  if (!tile?.crop) return world;
  const { crop, watered } = tile;
  return {
    ...world,
    farm: {
      ...farm,
      crops: { ...farm.crops, [crop]: farm.crops[crop] + 1 },
      byproducts: { ...farm.byproducts, [crop]: farm.byproducts[crop] + CROPS[crop].byproduct },
      tiles: changeTile(world, index, { ...EMPTY_TILE, watered }),
      report: { ...farm.report, harvested: farm.report.harvested + 1 },
    },
    events: [...world.events, { type: "harvested", slot: player.slot, tile: index, crop }],
  };
}

/** What the interact key would do here. A finishing blow comes first, then helping a partner. */
export function interactionFor(world: World, player: Player, tile: number | null, dish: DishId | null): Interaction | null {
  const target = player.hp > 0 ? finishable(world.farm, player) : null;
  if (target) return { kind: "finish", ...target };
  const partner = world.players.find((each) => each.slot !== player.slot);
  if (partner?.hp === 0 && distance(player, partner) <= REVIVE_REACH) return { kind: "revive" };
  const use = kitchenUse(world, player, dish);
  if (use || player.carrying || player.chopping) return use;
  if (player.water < canSize(world.farm) && distance(player, WELL) <= WELL_REACH) return { kind: "refill" };
  if (canRing(world, player)) return { kind: "bell" };
  const planted = tile === null ? undefined : world.farm.tiles[tile];
  if (tile !== null && planted && isReady(planted) && canReach(player, tile)) return { kind: "harvest", tile };
  const wall = world.farm.phase === "morning" ? null : wallToRepair(world.farm, player);
  return wall && { kind: "repair", wall: wall.id };
}

/** The reward for a finishing blow: health, stamina, ammo for every crafted weapon, and a moment nothing can hurt. */
function finish(world: World, player: Player, enemy: EnemyKind, id: number): World {
  const { slot } = player;
  const { farm, events, damage, at } = finishOff(world.farm, id);
  const owned = CRAFTED.filter((weapon) => farm.weapons[weapon] > 0);
  const byproducts = owned.reduce((stock, weapon) => ({ ...stock, [AMMO[weapon]]: stock[AMMO[weapon]] + FINISH.ammo }), farm.byproducts);
  const angle = Math.atan2(at.z - player.z, at.x - player.x);
  const marks = { poise: 0, weak: false, armored: false };
  const said: GameEvent[] = [{ type: "finish", slot, enemy, id, ...at }, { type: "killed", enemy, id, slot, damage, angle, ...marks, ...at }, ...events];
  const change = {
    hp: Math.min(PLAYER_MAX_HP, player.hp + FINISH.hp),
    stamina: Math.min(STAMINA.max, player.stamina + FINISH.stamina),
    safe: Math.max(player.safe, Math.round(FINISH.seconds * TICK_HZ)),
  };
  return changePlayer({ ...world, farm: { ...farm, byproducts } }, player, change, ...said);
}

function interact(world: World, player: Player, tile: number | null, dish: DishId | null): World {
  const interaction = interactionFor(world, player, tile, dish);
  if (!interaction) return world;
  switch (interaction.kind) {
    case "revive":
      return changePlayer(world, player, { reviving: true });
    case "refill":
      return changePlayer(world, player, { water: canSize(world.farm) }, { type: "refilled", slot: player.slot });
    case "bell":
      return world.farm.bell ? world : { ...world, farm: { ...world.farm, bell: { slot: player.slot, seconds: 0 } } };
    case "harvest":
      return harvest(world, player, interaction.tile);
    case "finish":
      return finish(world, player, interaction.enemy, interaction.id);
    case "repair":
      // Already mending it: pressing again must not start over.
      if (player.repairing?.wall === interaction.wall) return world;
      return changePlayer(world, player, { repairing: { wall: interaction.wall, seconds: 0 } });
    default:
      return useKitchen(world, player, interaction);
  }
}

function shoot(world: World, player: Player): World {
  const { tool, slot } = player;
  if (!isWeapon(tool) || !gunOf(tool, world.farm)) return world;
  // A click is remembered only if the weapon is nearly ready.
  const pulled = { firing: true, tapped: player.cooldown <= SHOT_BUFFER };
  if (ammoFor(tool, world.farm.byproducts) > 0) return changePlayer(world, player, pulled);
  // The same click goes on with the Seed Shooter, so it is never wasted in a fight.
  return changePlayer(world, player, { ...pulled, tool: "shooter" }, { type: "empty", slot });
}

function work(world: World, player: Player, action: Work): World {
  // No solo progress: farm work waits for the partner, and for the morning to end.
  const isOpen = world.players.length === PLAYER_SLOTS.length && world.farm.phase !== "morning";
  if (!isOpen || player.hp === 0) return world;
  if (action.type === "interact") return interact(world, player, action.tile, action.dish);
  // Hands full of food cannot use tools.
  if (player.carrying || player.chopping) return world;
  switch (action.type) {
    case "use":
      return action.tool === "seeds" ? plant(world, player, action.tile, action.crop) : water(world, player, action.tile);
    case "shoot":
      return shoot(world, player);
    case "craft":
      return craft(world, player, action.recipe);
    case "place":
      return place(world, player, action.item, action.square);
    case "pickUp":
      return pickUp(world, player, action.square);
  }
}

/** Moves and dodges. A dodge that starts at once is worth a sound; one that waits for the dodge under way is not. */
function move(world: World, player: Player, { type, seq, x, z, sprint, after }: Extract<Action, { type: "move" | "roll" }>): World {
  const wanted = { seq, x, z, roll: type === "roll", ...(sprint !== undefined && { sprint }), ...(after !== undefined && { after }) };
  const arrived = arrive(world, player, wanted, solidsOf(world.farm));
  const moved = arrived.players.find(({ slot }) => slot === player.slot);
  const rolled = moved !== undefined && moved.roll > 0 && moved.moveSeq !== player.moveSeq;
  return rolled ? { ...arrived, events: [...arrived.events, { type: "rolled", slot: player.slot }] } : arrived;
}

/** Stops whatever interact was held for. */
function letGo(world: World, player: Player): World {
  const released = changePlayer(world, player, { reviving: false, chopping: null, repairing: null });
  return world.farm.bell?.slot === player.slot ? { ...released, farm: { ...released.farm, bell: null } } : released;
}

/** Applies one player's action. Returns the same world if the rules do not allow it. */
export function applyAction(world: World, slot: Slot, action: Action): World {
  const own = seatFarm(world.farm, slot);
  if (own === world.farm) return applyOwn(world, slot, action);
  // The rules below read the acting seat's own weapons and ammunition, and the farm is turned back afterwards.
  const turned = { ...world, farm: own };
  const after = applyOwn(turned, slot, action);
  if (after === turned) return world;
  return { ...after, farm: after.farm === own ? world.farm : seatFarm(after.farm, slot) };
}

function applyOwn(world: World, slot: Slot, action: Action): World {
  const player = world.players.find((each) => each.slot === slot);
  if (!player) return world;

  switch (action.type) {
    case "move":
    case "roll":
      return move(world, player, action);
    case "aim":
      return changePlayer(world, player, { angle: action.angle, aimDistance: action.distance });
    case "tool":
      if (isWeapon(action.tool) && !gunOf(action.tool, world.farm)) return world;
      // An empty weapon would be handed back at the next tick anyway.
      if (isWeapon(action.tool) && handOver(action.tool, world.farm.byproducts) !== action.tool) return world;
      return changePlayer(world, player, { tool: action.tool, firing: false, tapped: false });
    case "ping":
      return ping(world, player, action);
    case "ready":
      return world.farm.phase === "morning" ? changePlayer(world, player, { ready: action.ready }) : world;
    case "buy":
      return buySeeds(world, slot, action.crop, action.count);
    case "buyTech":
      return buyTech(world, slot, action.tech);
    // Letting go must always work, even if the player was downed while holding.
    case "shoot":
      return action.down ? work(world, player, action) : changePlayer(world, player, { firing: false });
    case "interact":
      return action.down ? work(world, player, action) : letGo(world, player);
    default:
      return work(world, player, action);
  }
}
