import { canRing } from "./bell";
import { craft } from "./crafting";
import { tileBehind } from "./world";
import { buySeeds } from "./economy";
import { doFarm, type FarmInteraction, farmInteraction, greenThumb, sow } from "./farming";
import { isThirsty } from "./field";
import { reachesTile, stopPicking } from "./harvest";
import { sowThorn } from "./plants";
import { type KitchenUse, kitchenUse, useKitchen } from "./kitchen";
import { cleanLook } from "./looks";
import { arrive, rollDirection } from "./movement";
import { eatCarried, isHungry, toss } from "./mushrooms";
import { ping } from "./pings";
import { rollDrops } from "./rare";
import { bodyIn } from "./skills";
import {
  type Buildable,
  type DishId,
  distance,
  type EnemyKind,
  type GameEvent,
  type MoveInput,
  type Player,
  type Point,
  type Recipe,
  asSeat,
  type SeedId,
  type Slot,
  type Sowable,
  type BlueprintId,
  type GearId,
  type GearSlot,
  type Holder,
  type Gadget,
  type LandId,
  type TechId,
  type Tool,
  type World,
} from "./state";
import { pickUp, place, solidsOf, wallToRepair } from "./structures";
import { buyTech, canSize } from "./tech";
import { buyLand } from "./land";
import { chooseOrder } from "./orders";
import { type SkillsMessage, takeSkills, treeOf } from "./spending";
import { buyBlueprint, buyGear, canRefillHere, choose, CRAFTED, fit, gainMaterial, makeGadget, wear } from "./workshop";
import { FINISH, PLAYER_SLOTS, POUR_TILES, SHOT_BUFFER, REVIVE_REACH, SKILLS, TICK_HZ, TIMING } from "./tuning";
import { AMMO, ammoFor, fireSprung, gunOf, handOver, isWeapon } from "./weapons";
import { finishable, finishOff, fling, pop, pushUp } from "./hits";
import { moundUnder } from "./moles";
import { enemiesSeenBy } from "./past";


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
  | { readonly type: "use"; readonly tool: "seeds"; readonly tile: number; readonly crop: Sowable }
  /** A thornbush on open ground, with the seeds tool. */
  | { readonly type: "sowThorn"; readonly square: number }
  | { readonly type: "use"; readonly tool: "can"; readonly tile: number }
  | ({ readonly type: "shoot"; readonly down: boolean } & Seen)
  /** A spring stock's shot along `angle`, which throws the shooter back: a move numbered like a dodge, and timed like one. */
  | { readonly type: "spring"; readonly seq: number; readonly angle: number; readonly sprint?: boolean; readonly after?: number }
  /** Does whatever fits where the player stands. `dish` is the recipe picked for the cutting board. */
  | { readonly type: "interact"; readonly down: boolean; readonly tile: number | null; readonly dish: DishId | null }
  | { readonly type: "craft"; readonly recipe: Recipe }
  /** Throws a mushroom from the pocket along `angle`, toward a spot `distance` meters away. */
  | { readonly type: "toss"; readonly angle: number; readonly distance: number }
  | { readonly type: "place"; readonly item: Buildable; readonly square: number }
  | { readonly type: "pickUp"; readonly square: number }
  | ({ readonly type: "ping" } & Point)
  | { readonly type: "ready"; readonly ready: boolean }
  | { readonly type: "buy"; readonly crop: SeedId; readonly count: number }
  | { readonly type: "buyTech"; readonly tech: TechId }
  | { readonly type: "buyLand"; readonly land: LandId }
  /** Takes today's special order, or goes back to the regular one. */
  | { readonly type: "chooseOrder"; readonly special: boolean }
  | { readonly type: "buyBlueprint"; readonly blueprint: BlueprintId }
  /** The free pick of a special at the workbench, for a weapon made to level 2. */
  | { readonly type: "choose"; readonly blueprint: BlueprintId }
  /** Changes what a thing holds, in the morning. Null takes its blueprint out. */
  | { readonly type: "fit"; readonly holder: Holder; readonly blueprint: BlueprintId | null }
  | { readonly type: "buyGear"; readonly gear: GearId }
  | { readonly type: "wear"; readonly gearSlot: GearSlot; readonly gear: GearId | null }
  | { readonly type: "makeGadget"; readonly gadget: Gadget }
  /** The seat's whole skill tree as it shall be, in the morning. */
  | SkillsMessage
  /** What was chosen at the mirror, as it came: `cleanLook` says what the farm makes of it. */
  | { readonly type: "look"; readonly look?: unknown };

/** Actions that count as work, so they need both players, daylight or night, and someone standing. */
type Work = Extract<Action, { type: "use" | "sowThorn" | "shoot" | "spring" | "interact" | "craft" | "choose" | "makeGadget" | "place" | "pickUp" | "toss" }>;

export type Interaction =
  | KitchenUse
  | { readonly kind: "revive" | "refill" | "bell" | "eat" }
  | FarmInteraction
  | { readonly kind: "repair"; readonly wall: number }
  | { readonly kind: "finish"; readonly enemy: EnemyKind; readonly id: number }
  /** The boot on a mound: up comes the mole. */
  | { readonly kind: "stomp"; readonly id: number };

function changePlayer(world: World, player: Player, change: Partial<Player>, ...events: GameEvent[]): World {
  const players = world.players.map((each) => (each.slot === player.slot ? { ...each, ...change } : each));
  return { ...world, players, events: [...world.events, ...events] };
}

/** `count` tiles in a line from the one pointed at, away from the player, as far as the soil goes. */
function lineFrom(player: Player, index: number, count: number): readonly number[] {
  const next = count > 1 ? tileBehind(player, index) : null;
  return next === null ? [index] : [index, ...lineFrom(player, next, count - 1)];
}

/** One pour waters the tile pointed at and the one behind it, seen from the player. With Long pour, one more behind that. */
function water(world: World, player: Player, index: number): World {
  if (player.water === 0 || !reachesTile(world.farm, player, index)) return world;
  const count = bodyIn(world.farm).knacks.longPour ? SKILLS.knacks.longPour.tiles : POUR_TILES;
  const wetted = lineFrom(player, index, count).filter((each) => isThirsty(world.farm.tiles[each]));
  const [first] = wetted;
  if (first === undefined) return world;
  const tiles = world.farm.tiles.map((tile, at) => (wetted.includes(at) ? { ...tile, watered: true } : tile));
  const wet = { ...world.farm, tiles };
  const farm = greenThumb(wet, player.slot, first);
  const events = wetted.map((tile): GameEvent => ({ type: "watered", slot: player.slot, tile, ...(farm !== wet && tile === first && { grew: true }) }));
  return changePlayer({ ...world, farm }, player, { water: player.water - 1 }, ...events);
}

/** What the interact key would do here. A finishing blow comes first, then helping a partner, and eating before farm work. */
export function interactionFor(world: World, player: Player, tile: number | null, dish: DishId | null): Interaction | null {
  const target = player.hp > 0 ? finishable(world.farm, player) : null;
  if (target) return { kind: "finish", ...target };
  const partner = world.players.find((each) => each.slot !== player.slot);
  if (partner?.hp === 0 && distance(player, partner) <= REVIVE_REACH) return { kind: "revive" };
  const mound = player.hp > 0 ? moundUnder(world.farm, enemiesSeenBy(world, player.slot), player) : undefined;
  if (mound) return { kind: "stomp", id: mound.id };
  const use = kitchenUse(world, player, dish);
  if (use || player.carrying || player.chopping) return use;
  if (isHungry(world.farm, player)) return { kind: "eat" };
  if (player.water < canSize(world.farm) && canRefillHere(world.farm, player)) return { kind: "refill" };
  if (canRing(world, player)) return { kind: "bell" };
  const farming = farmInteraction(world, player, tile);
  if (farming) return farming;
  const wall = world.farm.phase === "morning" ? null : wallToRepair(world.farm, player);
  return wall && { kind: "repair", wall: wall.id };
}

/** The reward for a finishing blow: health, stamina, ammo for every crafted weapon, and a moment nothing can hurt. */
export function finish(world: World, player: Player, enemy: EnemyKind, id: number): World {
  const { slot } = player;
  const { farm: left, events, damage, at } = finishOff(world.farm, id);
  const angle = Math.atan2(at.z - player.z, at.x - player.x);
  const body = bodyIn(world.farm);
  const flung = body.build.hybrids.includes("brawler") ? fling(left, id, at, angle, slot) : null;
  const landed = flung?.farm ?? left;
  // A bloated slug bursts where the boot sends it, and hurts only pests.
  const bloated = world.farm.slugs.find((each) => each.id === id && each.bloated);
  const popped = bloated ? pop(landed, bloated, flung?.to ?? at, slot) : { farm: landed, events: [] };
  const { farm } = popped;
  const owned = CRAFTED.filter((weapon) => farm.weapons[weapon] > 0);
  const byproducts = owned.reduce((stock, weapon) => ({ ...stock, [AMMO[weapon]]: stock[AMMO[weapon]] + FINISH.ammo }), farm.byproducts);
  const marks = { poise: 0, weak: false, armored: false };
  // A beetle with more health than the boot takes gets up again, and the book counts what this says.
  const blow = farm.beetles.some((each) => each.id === id) ? "hit" : "killed";
  const said: GameEvent[] = [{ type: "finish", slot, enemy, id, ...at }, { type: blow, enemy, id, slot, damage, angle, ...marks, ...at, ...(flung && { to: flung.to }) }, ...events, ...(flung?.events ?? []), ...popped.events];
  const change = {
    hp: Math.min(body.hp, player.hp + FINISH.hp),
    stamina: Math.min(body.stamina, player.stamina + body.kickStamina),
    safe: Math.max(player.safe, Math.round(FINISH.seconds * TICK_HZ)),
  };
  const gained = gainMaterial({ ...farm, byproducts }, enemy, at, slot);
  return changePlayer({ ...world, farm: gained.farm }, player, change, ...said, gained.event);
}

function stomp(world: World, { slot }: Player, id: number): World {
  const mole = world.farm.moles.find((each) => each.id === id);
  if (!mole) return world;
  const { farm, events } = pushUp(world.farm, mole, slot);
  return { ...world, farm, events: [...world.events, ...events] };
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
    case "eat":
      return eatCarried(world, player);
    case "harvest":
    case "compost":
    case "uproot":
    case "find":
    case "mend":
    case "clear":
      return doFarm(world, player, interaction);
    case "finish":
      // The key kills between two ticks, so what dies by it rolls here. A kick by Sweep is rolled for with the rest of its tick.
      return rollDrops(finish(world, player, interaction.enemy, interaction.id), world.events.length);
    case "stomp":
      return stomp(world, player, interaction.id);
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
      if (action.tool === "can") return water(world, player, action.tile);
      return sow(world, player, action.tile, action.crop);
    case "sowThorn":
      return sowThorn(world, player, action.square);
    case "shoot":
      return shoot(world, player);
    case "spring":
      return spring(world, player, action);
    case "craft":
      return craft(world, player, action.recipe);
    case "choose":
      return choose(world, player, action.blueprint);
    case "makeGadget":
      return makeGadget(world, player, action.gadget);
    case "place":
      return place(world, player, action.item, action.square);
    case "pickUp":
      return pickUp(world, player, action.square);
    case "toss":
      return toss(world, player, action);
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

/**
 * The spring stock fires as its move arrives, and the move throws the shooter back the other way, along the nearest of
 * the eight ways a dodge goes. Refused, neither happens.
 */
function spring(world: World, player: Player, { seq, angle, sprint, after }: Extract<Action, { type: "spring" }>): World {
  // A full line gives its last place away, and a paid throw must never be the one that goes.
  if (player.queued.length >= TIMING.line - 1) return world;
  const fired = fireSprung(world, player.slot, angle);
  const shooter = fired?.players.find(({ slot }) => slot === player.slot);
  if (!fired || !shooter) return world;
  const way = rollDirection({ x: 0, z: 0 }, angle + Math.PI);
  const back = { seq, ...way, roll: true, thrown: true, ...(sprint !== undefined && { sprint }), ...(after !== undefined && { after }) };
  return arrive(fired, shooter, back, solidsOf(world.farm));
}

/** Stops whatever interact was held for. */
function letGo(world: World, player: Player): World {
  const released = stopPicking(changePlayer(world, player, { reviving: false, chopping: null, repairing: null }), player.slot);
  return world.farm.bell?.slot === player.slot ? { ...released, farm: { ...released.farm, bell: null } } : released;
}

/** Applies one player's action. Returns the same world if the rules do not allow it. */
export function applyAction(world: World, slot: Slot, action: Action): World {
  return asSeat(world, slot, (seated) => applyOwn(seated, slot, action));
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
      // By day it is the vote to end the day early. Never at dusk or at night.
      return world.farm.phase === "morning" || world.farm.phase === "day" ? changePlayer(world, player, { ready: action.ready }) : world;
    case "buy":
      return buySeeds(world, slot, action.crop, action.count);
    case "buyTech":
      return buyTech(world, slot, action.tech);
    case "buyLand":
      return buyLand(world, slot, action.land);
    case "chooseOrder":
      return chooseOrder(world, slot, action.special);
    case "buyBlueprint":
      return buyBlueprint(world, slot, action.blueprint);
    case "fit":
      return fit(world, slot, action.holder, action.blueprint);
    case "buyGear":
      return buyGear(world, slot, action.gear);
    case "wear":
      return wear(world, slot, action.gearSlot, action.gear);
    case "skills":
      return takeSkills(world, slot, treeOf(action));
    case "look":
      return changePlayer(world, player, { look: cleanLook(action.look, slot, { firsts: world.farm.book.firsts, found: world.farm.found }) });
    // Letting go must always work, even if the player was downed while holding.
    case "shoot":
      return action.down ? work(world, player, action) : changePlayer(world, player, { firing: false });
    case "interact":
      return action.down ? work(world, player, action) : letGo(world, player);
    default:
      return work(world, player, action);
  }
}
