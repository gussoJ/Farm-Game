import { Vector3 } from "three";
import { tileAt, tileCenter } from "../../../shared/field";
import { COLD_STOVES, type DishCounts, type Farm, distance, type GameEvent, nearest, NO_DISHES, type Phase, type Point, type Pot, type Slot, type Structure, type Tile } from "../../../shared/state";
import { FIELD_COLUMNS, FIELD_ROWS, KITCHEN, PLAYER_SLOTS } from "../../../shared/tuning";
import type { Models } from "../art/models";
import type { Pointing } from "../controls";
import type { SettingsStore } from "../settings";
import { createBlobShadows } from "./blobShadows";
import { createEffects } from "./effects/effects";
import { createPain } from "./effects/feel";
import { createFarmer, type Farmer, type FarmerState } from "./farmer";
import { createField } from "./field";
import { createGlow, type Outlined } from "./glow";
import { createGround } from "./ground";
import { createKitchen } from "./kitchen";
import { createRoad } from "./road";
import { createScenery } from "./scenery";
import { createSeeds } from "./seeds";
import { createSlugs, type SlugState } from "./slugs";
import { createStage } from "./stage";
import { createVan, timeOfDay } from "./van";

export interface Actor extends FarmerState {
  readonly slot: Slot;
  readonly rolling: boolean;
  readonly hp: number;
  /** How far along being helped up is, from 0 to 1. */
  readonly revive: number;
}

/**
 * Where an event comes from. "early" ones are this player's own, shown before the server has answered.
 * "confirmed" is the server's answer to one of those, so it has mostly been shown already.
 */
export type EventSource = "server" | "early" | "confirmed";

export interface CrowState extends Point {
  readonly id: number;
  /** Meters above the ground. */
  readonly height: number;
  readonly eating: boolean;
  readonly full: boolean;
  readonly scared: boolean;
  readonly slowed: boolean;
}

export interface Frame {
  readonly seconds: number;
  /** Which of the actors is this player. */
  readonly self: Slot;
  readonly phase: Phase;
  readonly focus: Point;
  readonly aim: Point | null;
  readonly actors: readonly Actor[];
  readonly slugs: readonly SlugState[];
  readonly crows: readonly CrowState[];
  readonly structures: readonly Structure[];
  /** Levels of the crafted weapons, 0 for none. */
  readonly weapons: Farm["weapons"];
  readonly tech: Farm["tech"];
  /** Where the thing in hand would go, while building. */
  readonly build: Pointing["build"];
  /** How far away this player points, in meters. The mortar lands there. */
  readonly aimDistance: number;
  readonly tiles: readonly Tile[];
  /** The tile that a click would affect, if any. */
  readonly highlight: number | null;
  /** What the interact key would do, if anything. */
  readonly target: Pointing["target"];
  /** Seconds left in the phase right now. */
  readonly secondsLeft: number;
  readonly stoves: readonly (Pot | null)[];
  readonly crate: DishCounts;
}

/** Long enough for every seed to land and every slug to finish dying, in seconds. */
const CLEAR_SECONDS = 10;
/** Further than this, nobody can have just put something down, in meters. */
const ARM_LENGTH = 2.6;

/** A farm in full swing, for the title screen. */
const SHOW_TILES: readonly Tile[] = Array.from({ length: FIELD_COLUMNS * FIELD_ROWS }, (_, index) => ({
  crop: (["pumpkin", "tomato", "carrot", "carrot"] as const)[Math.floor(index / FIELD_COLUMNS)] ?? "carrot",
  grown: [4, 3, 2, 1][Math.floor(index / FIELD_COLUMNS)] ?? 1,
  watered: index % 3 !== 0,
}));
const SHOW_STOVES = COLD_STOVES;

export function createScene(canvas: HTMLCanvasElement, models: Models, settings: SettingsStore) {
  const stage = createStage(canvas);
  const scenery = createScenery(models);
  const field = createField(models);
  const slugs = createSlugs(models.slug);
  const seeds = createSeeds();
  const kitchen = createKitchen(models);
  const van = createVan(models);
  const glow = createGlow();
  const shadows = createBlobShadows();
  const farmers: Readonly<Record<Slot, Farmer>> = { 0: createFarmer(models.farmer, 0), 1: createFarmer(models.farmer, 1) };
  const people = PLAYER_SLOTS.map((slot) => ({ slot, farmer: farmers[slot], feels: createPain() }));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hands = (slot: Slot, target: Vector3) => target.copy(farmers[slot].hands.at());
  const muzzle = (slot: Slot, target: Vector3) => farmers[slot].muzzle(target);
  const effects = createEffects({
    ...{ models, hands, muzzle },
    canShake: () => settings.get().shake && !calm.matches,
    canFreeze: () => !calm.matches,
  });
  const barrel = new Vector3();
  let self: Slot | null = null;

  stage.add(...createGround(), createRoad(), ...scenery.objects, field.group, slugs.group, seeds.group);
  stage.add(kitchen.group, van.group, glow.group, shadows.mesh, effects.group);
  for (const { farmer } of people) {
    farmer.root.visible = false;
    stage.add(farmer.root);
  }
  settings.watch(({ quality }) => {
    stage.setQuality(quality);
    shadows.mesh.visible = quality === "low";
  });

  /** What the farmers and slugs themselves do about an event. */
  function act(event: GameEvent): void {
    switch (event.type) {
      case "shot":
        farmers[event.slot].gesture("Gun_Shoot");
        farmers[event.slot].kick();
        break;
      case "hit":
        slugs.hit(event.id, event.angle);
        break;
      case "killed":
        slugs.kill(event.id, event.angle);
        break;
      case "eaten":
        slugs.burp(tileCenter(event.tile));
        break;
      case "revived":
        farmers[event.slot].cheer();
        break;
      case "planted":
      case "watered":
        farmers[event.slot].hands.work();
        break;
      case "burnt":
        kitchen.burn(event.stove);
        break;
      case "harvested":
      case "refilled":
      case "cooking":
      case "taken":
      case "delivered":
        farmers[event.slot].gesture("Interact");
        break;
    }
  }

  /** What the interact key would use, as something to draw a line around. */
  function outlined(target: Pointing["target"]): Outlined | null {
    switch (target?.kind) {
      case "chop":
        return kitchen.set.board;
      case "cook":
      case "take":
        return kitchen.set.stoves[target.stove] ?? null;
      case "deliver":
        return kitchen.set.crate;
      case "refill":
        return scenery.well;
      case "harvest":
        return field.ripeAt(target.tile);
      default:
        return null;
    }
  }

  /** The hands of whoever stands closest to a place. */
  function handsNear(actors: readonly Actor[], place: Point): Vector3 | null {
    const closest = nearest(place, actors);
    if (!closest || distance(place, closest) > ARM_LENGTH) return null;
    return farmers[closest.slot].hands.at();
  }

  /** Where food in someone's hands came from: the closest stove, or the cutting board. */
  function sourceOf(actor: Actor, cooked: boolean): Vector3 {
    const { x, z } = (cooked ? nearest(actor, KITCHEN.stoves) : undefined) ?? KITCHEN.board;
    return new Vector3(x, 1, z);
  }

  return {
    groundAt: stage.groundAt,
    leaveTitle(): void {
      kitchen.reset();
      stage.leaveTitle();
    },
    screenAt: stage.screenAt,

    /** Clears away the farm that was just left, so the title has the stage to itself. */
    enterTitle(): void {
      for (const { farmer } of people) farmer.root.visible = false;
      slugs.update([], CLEAR_SECONDS);
      seeds.update(CLEAR_SECONDS);
      stage.enterTitle();
    },

    /** Shows something that just happened. */
    react(event: GameEvent, source: EventSource = "server"): void {
      // Seeds always wait for the server, because it decides when they hit. The flash covers the wait.
      if (event.type === "shot" && source !== "early") {
        muzzle(event.slot, barrel);
        seeds.add(event, barrel);
      }
      if (event.type === "hit" || event.type === "killed") seeds.stop(event);
      if (source === "confirmed") return;
      act(event);
      effects.react(event, "slot" in event && event.slot === self);
    },

    render(frame: Frame): void {
      const { seconds, actors, phase, secondsLeft, stoves, crate } = frame;
      ({ self } = frame);
      kitchen.begin(seconds);
      for (const { slot, farmer, feels } of people) {
        const actor = actors.find((each) => each.slot === slot);
        if (actor && !farmer.root.visible) farmer.reset();
        farmer.root.visible = actor !== undefined;
        if (!actor) continue;
        farmer.update(actor, (cooked) => sourceOf(actor, cooked), seconds);
        farmer.hands.draw(kitchen.items);
        if (!feels(actor.hp, seconds)) continue;
        farmer.hurt();
        effects.hurt(slot, slot === self);
      }
      for (const slug of frame.slugs) {
        const tile = slug.eating ? tileAt(slug) : null;
        if (tile !== null) field.shiver(tile);
      }
      field.update(frame.tiles, frame.highlight, seconds);
      slugs.update(frame.slugs, effects.update(frame));
      seeds.update(seconds);
      shadows.update(actors, frame.slugs);
      scenery.update(phase === "night", seconds);
      van.update(timeOfDay(phase, secondsLeft), seconds);
      kitchen.update(
        {
          stoves,
          crate,
          chopping: actors.find(({ chopping }) => chopping)?.chopping ?? null,
          vanIsThere: van.group.visible,
          lamps: stage.lamps(),
          handsNear: (place) => handsNear(actors, place),
        },
        seconds,
      );
      glow.update(outlined(frame.target), seconds);
      stage.render(frame.focus, frame.aim, phase, seconds, effects.shake());
    },

    renderTitle(now: number, seconds: number): void {
      field.update(SHOW_TILES, null, seconds);
      scenery.update(false, seconds);
      kitchen.begin(seconds);
      kitchen.update({ stoves: SHOW_STOVES, crate: NO_DISHES, chopping: null, vanIsThere: false, lamps: 0, handsNear: () => null }, seconds);
      van.update(timeOfDay("morning", 0), seconds);
      glow.update(null, seconds);
      // Lets whatever was still flying when a farm was left come down.
      effects.update({ seconds, actors: [], slugs: [] });
      stage.renderOrbit(now, seconds);
    },
  };
}

export type GameScene = ReturnType<typeof createScene>;
