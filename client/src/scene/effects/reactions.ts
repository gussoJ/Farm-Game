import { Color, Vector3 } from "three";
import { squareCenter, tileCenter } from "../../../../shared/field";
import { type CropId, type DishId, distance, type GameEvent, type Material, type Point, type Slot } from "../../../../shared/state";
import { COMPOST_HEAP, KITCHEN, TICK_HZ, WELL, WORKBENCH } from "../../../../shared/tuning";
import { BLOATED_COLORS, PALETTE } from "../../art/palette";
import type { Decals } from "../decals";
import type { KickedUp } from "../farmer";
import { isHeavy } from "../phase2";
import { CHOPPED, GLOWING, PUFFS, SOLID } from "./bursts";
import type { createShake } from "./feel";
import type { createFlights } from "./flights";
import type { createMuzzleFlashes, Flashing } from "./muzzle";
import type { createNumbers } from "./numbers";
import type { Particles } from "./particles";
import { felt, SHAKES } from "./shakes";

/** How strongly each thing shakes the view, from 0 to 1. Only what happens to this player does. A burst, a hit taken and the blunderbuss have shakes of their own in shakes.ts. */
const SHAKE = { giant: 0.4, shot: 0.16, bolt: 0.62, lob: 0.62, kill: 0.6, downed: 1, burnt: 0.5 } as const;
/** Heights in meters. */
const SOIL = 0.12;
export const SLUG_MIDDLE = 0.45;
const ABOVE_SLUG = 1.05;
/** Where a hit's number comes up, over the middle of a body. */
export const overBody = (middle: Vector3): Vector3 => middle.clone().setY(middle.y + ABOVE_SLUG - SLUG_MIDDLE);
const COUNTER_TOP = 1.1;
const ABOVE_POT = 1.4;
const WELL_RIM = 1;
const WALL_MIDDLE = 0.5;
/** What a mortar leaves on the ground, as a share of how far it burst, and for how many seconds. */
// Wet soil, not red: red on the ground means a warning everywhere else.
const STAIN = { color: new Color(PALETTE.mud), size: 0.45, strength: 0.6, life: 2.6 } as const;
/** What a bloated slug leaves: wider than a shell's stain, and there for longer. Its size is in meters from its middle. */
const SPILT = { color: new Color(BLOATED_COLORS.goo).multiplyScalar(0.8), size: 1.5, strength: 0.75, life: 5 } as const;
/** Bites a second out of a wall, and drops of water a second out of a sprinkler. */
const BITES = 7;
/** Drops a second off a flying tomato. */
const DRIPS = 26;
/** Wisps of smoke per second out of a mortar that has just fired. */
const WISPS = 22;
/** Bursts of weeds a second off a tile being cleared. */
const WEEDS_PER_SECOND = 9;
/** How fast a grumpy turret's shove of air goes, in meters per second. */
const SHOVE_SPEED = 3.5;
/** Waist height of a rolling farmer, where the safe trail is drawn, in meters. */
const DODGE_HEIGHT = 0.6;
/** A sprint's puff is a smaller scuff. */
const SPRINT_DUST = { ...PUFFS.scuff, count: 2, size: 0.15, out: 0.6, life: 0.35 } as const;
const SPRAYS = 46;
/** How far apart a sprinkler's two nozzles are from its middle, and how fast the water leaves, in meters and meters per second. */
const NOZZLE = { out: 0.3, least: 0.8, most: 3.1 } as const;
/** How long poured water is in the air, in seconds. */
const POUR_SECONDS = 0.28;
/** Speed of sparks leaving the barrel, and of what a hit throws onward, in meters per second. */
const SPARK_SPEED = 4;
/** A giant flies this much bigger, and the second of a twin this many seconds after the first. */
const GIANT_SIZE = 1.8;
/** Motes a second off a dish of golden crops. */
const FINE_MOTES = 3;
const TWIN_WAIT = 0.14;
/** Top of the compost heap, and how fast things thrown in fly, in meters and meters per second. */
const HEAP_TOP = 0.8;
const THROW_SPEED = 2.6;
/** Speed of a marigold's smell toward a slug, in meters per second. */
const SCENT_SPEED = 1.6;
const HIT_PUSH = 1.4;
/** How fast the arms of a crossfire's cross shoot out, in meters per second, and how high over the ground. */
const CROSS = { speed: 3.6, height: 1.1 } as const;
const KILL_PUSH = 1.8;

export interface Surroundings {
  /** Puts the middle of a farmer's hands into `target`. */
  readonly hands: (slot: Slot, target: Vector3) => Vector3;
  /** Puts the end of a farmer's weapon into `target`, and returns where it points. */
  readonly muzzle: (slot: Slot, target: Vector3) => number;
  /** The same for a turret. Null when it is gone. */
  readonly turretMuzzle: (turret: number, target: Vector3) => number | null;
  /** Where a crow is drawn. Null when it is gone. */
  readonly crowAt: (id: number) => Vector3 | null;
  /** Where this player stands, or null before there is one. */
  readonly ownSpot: () => Point | null;
}

interface Tools extends Surroundings {
  readonly solid: Particles;
  readonly puffs: Particles;
  readonly glowing: Particles;
  readonly numbers: ReturnType<typeof createNumbers>;
  readonly flashes: ReturnType<typeof createMuzzleFlashes>;
  readonly flights: ReturnType<typeof createFlights>;
  readonly stains: Decals;
  readonly shake: ReturnType<typeof createShake>;
  /** Holds everything still for a moment. */
  readonly freeze: () => void;
}

type FieldEvent = Extract<GameEvent, { tile: number }>;
type KitchenEvent = Extract<GameEvent, { dish: DishId } | { stove: number }>;
type VanEvent = Extract<GameEvent, { type: "vanArrived" | "vanLeft" }>;
type DefenseEvent = Extract<GameEvent, { type: "crafted" | "placed" | "pickedUp" | "repaired" | "broken" | "burst" | "turretShot" | "rattled" | "hit" | "killed" }>;
type PlayerEvent = Exclude<GameEvent, FieldEvent | KitchenEvent | VanEvent | DefenseEvent>;

const DEFENSE: ReadonlySet<GameEvent["type"]> = new Set<DefenseEvent["type"]>(["crafted", "placed", "pickedUp", "repaired", "broken", "burst", "turretShot", "rattled", "hit", "killed"]);
const isDefense = (event: GameEvent): event is DefenseEvent => DEFENSE.has(event.type);

/** Decides what each event looks like. */
export function createReactions({ solid, puffs, glowing, numbers, flashes, flights, stains, shake, freeze, hands, muzzle, turretMuzzle, crowAt, ownSpot }: Tools) {
  const at = new Vector3();
  const push = new Vector3();
  const from = new Vector3();
  const above = ({ x, z }: Point, y: number): Vector3 => at.set(x, y, z);

  /** Throws water so that it goes from `start` to `end` in `POUR_SECONDS`. */
  function pour(start: Vector3, end: Vector3): void {
    push.copy(end).sub(start).divideScalar(POUR_SECONDS);
    push.y += (SOLID.pour.gravity * POUR_SECONDS) / 2;
    solid.emit(SOLID.pour, start, push);
  }

  function shoot(slot: Slot, weapon: Flashing, own: boolean): void {
    const angle = muzzle(slot, at);
    push.set(Math.cos(angle) * SPARK_SPEED, 0.4, Math.sin(angle) * SPARK_SPEED);
    flashes.show(slot, weapon);
    if (weapon === "shooter") {
      glowing.emit(GLOWING.sparks, at, push);
      if (own) shake.add(SHAKE.shot);
    } else if (weapon === "crossbow") {
      solid.emit(SOLID.twang, at, push.multiplyScalar(0.4));
      if (own) shake.add(SHAKE.bolt);
    } else {
      puffs.emit(PUFFS.blast, at, push.setY(2.2).multiplyScalar(0.5));
      solid.emit(SOLID.drips, at, push);
      // A slug shot is the blunderbuss too, though it is drawn here.
      if (own) shake.add(weapon === "blunderbuss" ? SHAKES.blunderbuss : SHAKE.lob);
    }
  }

  /** Two weapons met on this pest: a cross of light over it, the same for both players. */
  function cross(spot: Point): void {
    for (const quarter of [1, 3, 5, 7]) {
      const angle = (quarter * Math.PI) / 4;
      glowing.emit(GLOWING.cross, above(spot, CROSS.height), push.set(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(CROSS.speed));
    }
  }

  function strike(event: Extract<GameEvent, { type: "hit" | "killed" }>, own: boolean): void {
    if (event.crossed) cross(event);
    const killed = event.type === "killed";
    // What armor does not stop on a beetle, a spitter or a mole is drawn in combat.ts, chips and number: here it would show a second number.
    if (!killed && !event.armored && isHeavy(event.enemy)) return;
    // Everything flies on in the direction of the shot.
    push.set(Math.cos(event.angle), 0, Math.sin(event.angle)).setLength(killed ? KILL_PUSH : HIT_PUSH);
    const crow = event.enemy === "crow" ? crowAt(event.id) : null;
    if (crow) at.copy(crow);
    else above(event, SLUG_MIDDLE);
    // A shoulder in the side shoves and hurts nothing: dust, and no number.
    if (event.damage === 0) {
      puffs.emit(PUFFS.scuff, at, push);
      return;
    }
    if (event.enemy === "crow") solid.emit(killed ? SOLID.molt : SOLID.feathers, at, push);
    else if (event.enemy === "mole") solid.emit(SOLID.heave, at, push);
    else if (event.enemy === "harvester") solid.emit(killed ? { ...SOLID.fur, count: 20 } : SOLID.fur, at, push);
    else solid.emit(killed ? SOLID.splat : SOLID.goo, at, push);
    glowing.emit(killed ? GLOWING.bang : GLOWING.impact, at);
    numbers.add(event.damage, overBody(at), killed, 1, event.id);
    if (!killed || !own) return;
    freeze();
    shake.add(SHAKE.kill);
  }

  function splash({ x, z, radius }: Extract<GameEvent, { type: "burst" }>): void {
    above({ x, z }, SOIL);
    solid.emit(SOLID.juice, at);
    puffs.emit(PUFFS.wet, at);
    const size = radius * STAIN.size;
    stains.add({ x, z, angle: Math.random() * Math.PI * 2, length: size, width: size, color: STAIN.color, strength: STAIN.strength, life: STAIN.life });
    // Whoever fired it: what counts is how near it lands.
    const spot = ownSpot();
    if (spot) shake.add(felt(SHAKES.burst, distance(spot, { x, z })));
  }

  /** A bloated slug bursts. Felt as a shell's burst is, by how near it is. */
  function spill({ x, z }: Point): void {
    above({ x, z }, SLUG_MIDDLE);
    solid.emit(SOLID.gore, at);
    puffs.emit(PUFFS.gas, at);
    glowing.emit(GLOWING.gleam, at);
    stains.add({ x, z, angle: Math.random() * Math.PI * 2, length: SPILT.size, width: SPILT.size, color: SPILT.color, strength: SPILT.strength, life: SPILT.life });
    const spot = ownSpot();
    if (spot) shake.add(felt(SHAKES.burst, distance(spot, { x, z })));
  }

  function inDefense(event: DefenseEvent, own: boolean): void {
    if ("square" in event) above(squareCenter(event.square), SOIL);
    switch (event.type) {
      case "hit":
      case "killed":
        strike(event, own);
        break;
      case "burst":
        splash(event);
        break;
      case "turretShot": {
        const angle = turretMuzzle(event.turret, at);
        if (angle === null) break;
        push.set(Math.cos(angle) * SPARK_SPEED, 0.3, Math.sin(angle) * SPARK_SPEED);
        // Each make leaves its muzzle as the weapon it is made from does.
        if (event.make === "mortar") {
          puffs.emit(PUFFS.blast, at, push.setY(2.2).multiplyScalar(0.5));
          solid.emit(SOLID.drips, at, push);
        } else if (event.make === "bolt") {
          solid.emit(SOLID.twang, at, push.multiplyScalar(0.4));
        } else {
          glowing.emit(GLOWING.sparks, at, push);
          puffs.emit(PUFFS.click, at);
        }
        break;
      }
      // A clap: a bright crack and chips off the wood, seen from across the farm at night, and a few feathers off the crow it turned.
      case "rattled": {
        const crow = crowAt(event.crow);
        if (turretMuzzle(event.turret, at) !== null) {
          glowing.emit(GLOWING.impact, at);
          solid.emit(SOLID.sawdust, at);
        }
        if (crow) solid.emit(SOLID.feathers, crow, push.set(crow.x - event.x, 0, crow.z - event.z).setLength(HIT_PUSH));
        break;
      }
      case "crafted":
        above(WORKBENCH, COUNTER_TOP);
        solid.emit(SOLID.sawdust, at);
        solid.emit(SOLID.confetti, at);
        glowing.emit(GLOWING.ready, at);
        break;
      case "placed":
        puffs.emit(PUFFS.thud, at);
        solid.emit(SOLID.dirt, at);
        break;
      case "pickedUp":
        puffs.emit(PUFFS.dust, at);
        break;
      case "repaired":
        solid.emit(SOLID.rind, at.setY(WALL_MIDDLE));
        glowing.emit(GLOWING.twinkle, at.setY(ABOVE_SLUG));
        break;
      case "broken":
        puffs.emit(PUFFS.thud, at);
        solid.emit(SOLID.chunks, at.setY(WALL_MIDDLE));
        solid.emit(SOLID.splinters, at);
        break;
    }
  }

  /** A crop out of the ground and off to the hands. Each surprise gets a moment of its own. */
  function pick({ crop, slot, tile, quality, surprise }: Extract<GameEvent, { type: "harvested" }>, own: boolean): void {
    flights.add(crop, slot, tile, quality, surprise === "giant" ? GIANT_SIZE : 1);
    solid.emit(SOLID.dirt, at);
    solid.emit(SOLID.leaves, at);
    if (quality !== "normal") glowing.emit(GLOWING.twinkle, at);
    if (surprise === "twin") {
      flights.add(crop, slot, tile, quality, 1, TWIN_WAIT);
      glowing.emit(GLOWING.ready, at);
    } else if (surprise === "giant") {
      puffs.emit(PUFFS.thud, at);
      solid.emit(SOLID.dirt, at);
      if (own) shake.add(SHAKE.giant);
    } else if (surprise === "golden") {
      glowing.emit(GLOWING.bang, at.setY(SLUG_MIDDLE));
      solid.emit(SOLID.coins, at);
      if (own) freeze();
    }
  }

  function inField(event: FieldEvent, own: boolean): void {
    above(tileCenter(event.tile), SOIL);
    switch (event.type) {
      case "planted":
        solid.emit(SOLID.dirt, at);
        puffs.emit(PUFFS.dust, at);
        break;
      case "watered":
        solid.emit(SOLID.splash, at);
        pour(hands(event.slot, from), at);
        if (!event.grew) break;
        // Green thumb: the crop shoots up in a burst of leaves and light.
        solid.emit(SOLID.leaves, at);
        glowing.emit(GLOWING.revived, at);
        break;
      case "harvested":
        pick(event, own);
        break;
      case "clearedTile":
        solid.emit(SOLID.cleared, at);
        puffs.emit(PUFFS.dust, at);
        if (!event.seeds) break;
        solid.emit(SOLID.seeds, at.setY(SLUG_MIDDLE));
        glowing.emit(GLOWING.ready, at);
        break;
      case "fed":
        solid.emit(SOLID.mulch, at);
        puffs.emit(PUFFS.dust, at);
        break;
      case "uprooted":
        solid.emit(SOLID.leaves, at);
        solid.emit(SOLID.dirt, at);
        break;
      case "puffed":
        puffs.emit(PUFFS.spores, at.setY(SLUG_MIDDLE));
        solid.emit(SOLID.mulch, at.setY(SOIL));
        break;
      case "eaten":
        solid.emit(SOLID.leaves, at);
        solid.emit(SOLID.dirt, at);
        puffs.emit(PUFFS.burp, at.setY(ABOVE_SLUG));
        break;
    }
  }

  function inKitchen(event: KitchenEvent): void {
    const stove = "stove" in event ? KITCHEN.stoves[event.stove] : undefined;
    if (stove) above(stove, ABOVE_POT);
    switch (event.type) {
      case "chopped":
        solid.emit(CHOPPED[event.dish], above(KITCHEN.board, COUNTER_TOP));
        solid.emit(SOLID.leaves, at);
        break;
      case "cooking":
      case "taken":
        puffs.emit(PUFFS.steam, at);
        break;
      case "done":
        puffs.emit(PUFFS.steam, at);
        glowing.emit(GLOWING.ready, at);
        break;
      case "burnt":
        puffs.emit(PUFFS.smoke, at);
        shake.add(SHAKE.burnt);
        break;
      case "delivered":
        above(KITCHEN.crate, COUNTER_TOP);
        if (event.paid > 0) solid.emit(SOLID.coins, at);
        else puffs.emit(PUFFS.dust, at);
        glowing.emit(GLOWING.twinkle, at);
        break;
    }
  }

  function atVan(event: VanEvent): void {
    above(KITCHEN.crate, COUNTER_TOP);
    const isPaid = event.type === "vanArrived" ? event.paid > 0 : event.raised;
    if (isPaid) solid.emit(SOLID.coins, at);
    if (event.type === "vanLeft" && event.orderMet) solid.emit(SOLID.confetti, at);
    puffs.emit(PUFFS.dust, at.setY(SOIL));
  }

  function found(event: Extract<GameEvent, { type: "found" }>): void {
    above(event, SOIL);
    glowing.emit(GLOWING.ready, at);
    if (event.kind === "mushrooms") glowing.emit(GLOWING.revived, hands(event.slot, from).setY(SOIL));
    else if (event.kind === "crate") solid.emit(SOLID.seeds, hands(event.slot, from));
    else solid.emit(SOLID.splinters, at);
  }

  function toPlayer(event: PlayerEvent, own: boolean): void {
    switch (event.type) {
      case "shot":
        shoot(event.slot, event.weapon, own);
        break;
      case "empty":
        muzzle(event.slot, at);
        puffs.emit(PUFFS.click, at);
        break;
      case "refilled":
        pour(above(WELL, WELL_RIM), hands(event.slot, from));
        solid.emit(SOLID.splash, from);
        break;
      case "downed":
        solid.emit(SOLID.chips, hands(event.slot, at));
        puffs.emit(PUFFS.dust, at.setY(SOIL));
        if (own) shake.add(SHAKE.downed);
        break;
      case "revived":
        glowing.emit(GLOWING.revived, hands(event.slot, at).setY(SOIL));
        break;
      case "bought":
        solid.emit(SOLID.seeds, hands(event.slot, at));
        break;
      case "popped":
        spill(event);
        break;
      case "pricked":
        solid.emit(SOLID.prick, above(event, SLUG_MIDDLE));
        solid.emit(SOLID.goo, at);
        break;
      case "composted":
        hands(event.slot, from);
        push.set(COMPOST_HEAP.x - from.x, 0, COMPOST_HEAP.z - from.z).setLength(THROW_SPEED);
        solid.emit(SOLID.leaves, from, push);
        solid.emit(SOLID.mulch, above(COMPOST_HEAP, HEAP_TOP));
        puffs.emit(PUFFS.steam, at);
        break;
      case "sown":
        solid.emit(SOLID.dirt, above(squareCenter(event.square), SOIL));
        puffs.emit(PUFFS.dust, at);
        break;
      case "found":
        found(event);
        break;
      // It flies into the pocket of whoever has it now.
      case "pocketed":
        flights.add("mushroom", event.slot, above(event, SOIL));
        break;
      case "gained":
        glowing.emit(GLOWING.bang, above(event, SLUG_MIDDLE));
        break;
      case "rareDropped":
        glowing.emit(GLOWING.bang, above(event, SLUG_MIDDLE));
        solid.emit(SOLID.confetti, at);
        break;
      case "rareFound":
        solid.emit(SOLID.confetti, hands(event.slot, at));
        glowing.emit(GLOWING.ready, at);
        break;
      case "goldenSeed":
        solid.emit(SOLID.seeds, above(event, SLUG_MIDDLE));
        glowing.emit(GLOWING.weak, at);
        glowing.emit(GLOWING.ready, at);
        break;
      case "sackBurst":
        solid.emit(SOLID.hoard, above(event, SLUG_MIDDLE));
        glowing.emit(GLOWING.bang, at);
        glowing.emit(GLOWING.ready, at);
        break;
      case "glued":
        solid.emit(SOLID.glue, above(event, SOIL));
        break;
      // The customer's gift is left in the crate.
      case "gifted":
        solid.emit(SOLID.confetti, above(KITCHEN.crate, COUNTER_TOP));
        glowing.emit(GLOWING.ready, at);
        break;
      case "boughtBlueprint":
      case "boughtGear":
        glowing.emit(GLOWING.ready, hands(event.slot, at));
        solid.emit(SOLID.confetti, at);
        break;
      case "fitted":
      case "wore":
        glowing.emit(GLOWING.twinkle, hands(event.slot, at));
        break;
      case "boughtTech":
        glowing.emit(GLOWING.ready, hands(event.slot, at));
        break;
    }
  }

  return {
    /** Shows something that happened. `own` is for this player's own doing, which can also shake the view. */
    react(event: GameEvent, own: boolean): void {
      if (isDefense(event)) inDefense(event, own);
      else if ("tile" in event) inField(event, own);
      else if ("stove" in event || "dish" in event) inKitchen(event);
      else if (event.type === "vanArrived" || event.type === "vanLeft") atVan(event);
      else toPlayer(event, own);
    },
    /** A thief let go of a stolen crop, which flies back to `slot`, bursting free of feathers, or of `fur`. */
    rescue(crop: CropId, slot: Slot, from: Vector3, fur = false): void {
      flights.add(crop, slot, from);
      solid.emit(fur ? SOLID.fur : SOLID.feathers, from);
      glowing.emit(GLOWING.ready, from);
    },
    /** A thief tore a crop out of its tile. */
    snatch(tile: number): void {
      above(tileCenter(tile), SOIL);
      solid.emit(SOLID.leaves, at);
      solid.emit(SOLID.dirt, at);
    },
    /** The ring over a crop burst, because its thief was knocked off. */
    popped(spot: Vector3): void {
      puffs.emit(PUFFS.pop, spot);
      glowing.emit(GLOWING.twinkle, spot);
    },
    /** A player was bitten. */
    hurt(slot: Slot, own: boolean): void {
      solid.emit(SOLID.chips, hands(slot, at));
      if (own) shake.add(SHAKES.hurt);
    },
    /** Dust where a roll begins and ends, a small puff behind a sprint, and a bright streak while a roll cannot be hurt: `golden` for one a doubled shot paid for. */
    scuff(spot: Point & { readonly lift?: number }, kind: KickedUp, golden = false): void {
      if (kind === "trail") glowing.emit(golden ? GLOWING.flow : GLOWING.dodge, above(spot, DODGE_HEIGHT + (spot.lift ?? 0)));
      else puffs.emit(kind === "dust" ? SPRINT_DUST : PUFFS.scuff, above(spot, SOIL));
    },
    /** Straw and wood chips where a shot hit a tree, a rock, the hay or the workbench. */
    stopped(spot: Point): void {
      solid.emit(SOLID.straw, above(spot, SLUG_MIDDLE));
      puffs.emit(PUFFS.scuff, above(spot, SOIL));
    },
    /** Something arrived in someone's hands. */
    twinkle: (spot: Vector3): void => {
      glowing.emit(GLOWING.twinkle, spot);
    },
    /** The weapon came out of a dodge loaded. */
    loaded: (spot: Vector3): void => {
      glowing.emit(GLOWING.ready, spot);
    },
    /** Bits of pumpkin fly while a wall is chewed. */
    chew: (spot: Point, seconds: number): void => {
      if (Math.random() < BITES * seconds) solid.emit(SOLID.rind, above(spot, WALL_MIDDLE));
    },
    /** Water out of both ends of a turning pipe, some of it far and some of it near. */
    spray: (spot: Vector3, angle: number, seconds: number): void => {
      // At most one pair of drops for each tick of the rules, so a slow frame does not empty the pool.
      const wanted = Math.min(SPRAYS * seconds, SPRAYS / TICK_HZ);
      const pairs = Math.floor(wanted) + Number(Math.random() < wanted % 1);
      for (let pair = 0; pair < pairs; pair += 1) {
        for (const side of [-1, 1]) {
          const [x, z] = [Math.sin(angle) * side, Math.cos(angle) * side];
          const speed = NOZZLE.least + Math.random() * (NOZZLE.most - NOZZLE.least);
          solid.emit(SOLID.mist, at.set(spot.x + x * NOZZLE.out, spot.y, spot.z + z * NOZZLE.out), push.set(x * speed, 0, z * speed));
        }
      }
    },
    /** Pulp drips off a tomato in flight, so its arc can be followed. */
    drip: (spot: Vector3, seconds: number): void => {
      if (Math.random() < DRIPS * seconds) solid.emit(SOLID.trail, spot);
    },
    /** Smoke curls out of a weapon that has just fired, less of it as `amount` falls from 1 to 0. */
    smoulder(spot: Vector3, amount: number, seconds: number): void {
      if (Math.random() < WISPS * amount * seconds) puffs.emit(PUFFS.wisp, spot);
    },
    /** Something an enemy left reached the hands. */
    caught(spot: Vector3, material: Material): void {
      glowing.emit(GLOWING.ready, spot);
      if (material === "slime") solid.emit(SOLID.goo, spot);
    },
    /** A burst of air pushed out along `angle`, from a grumpy turret. */
    shove(spot: Point, angle: number): void {
      push.set(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(SHOVE_SPEED);
      puffs.emit(PUFFS.blast, above(spot, WALL_MIDDLE * 2), push);
    },
    /** Weeds fly off a tile being cleared. */
    weeding(spot: Point, seconds: number): void {
      if (Math.random() < WEEDS_PER_SECOND * seconds) solid.emit(SOLID.weeds, above(spot, SOIL));
    },
    /** Juice drips off an enemy hit by a barbed bolt. */
    bleed(spot: Point, seconds: number): void {
      if (Math.random() < DRIPS * seconds) solid.emit(SOLID.trail, above(spot, SLUG_MIDDLE));
    },
    /** Something lying on the farm catches the light. */
    shine(spot: Point): void {
      glowing.emit(GLOWING.glint, above(spot, SOIL * 2));
    },
    steam(spot: Point): void {
      puffs.emit(PUFFS.heap, above(spot, HEAP_TOP));
    },
    /** A marigold's smell drifts at a slug. */
    scent(from: Point, to: Point): void {
      push.set(to.x - from.x, 0, to.z - from.z).setLength(SCENT_SPEED);
      puffs.emit(PUFFS.scent, above(from, SLUG_MIDDLE), push);
    },
    /** Now and then, a mote off a dish made of fine crops. More of them the finer it is. */
    fine(spot: Vector3, bonus: number, seconds: number): void {
      if (Math.random() < bonus * FINE_MOTES * seconds) glowing.emit(GLOWING.goldDust, spot);
    },
    /** A mote off a golden crop. */
    glint(spot: Point): void {
      glowing.emit(GLOWING.goldDust, above(spot, SOIL * 3));
    },
    /** A spark from one plant over to a neighbor it likes. */
    bond(from: Point, to: Point): void {
      push.set(to.x - from.x, 0, to.z - from.z).divideScalar(GLOWING.bond.life);
      glowing.emit(GLOWING.bond, above(from, SOIL * 3), push);
      glowing.emit(GLOWING.twinkle, at);
    },
    /** Soil thrown aside by a mole on its way. */
    dig(mole: Point): void {
      solid.emit(SOLID.crumble, above(mole, SOIL));
    },
    nibble(slug: Point): void {
      solid.emit(SOLID.crumbs, above(slug, SLUG_MIDDLE));
    },
    chop(dish: DishId): void {
      solid.emit(CHOPPED[dish], above(KITCHEN.board, COUNTER_TOP));
    },
  };
}
