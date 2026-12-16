import { Vector3 } from "three";
import type { Interaction } from "../../../shared/actions";
import { COLD_STOVES, type DishCounts, distance, type GameEvent, nearest, NO_DISHES, type Phase, type Point, type Pot, type Slot, type Tile } from "../../../shared/state";
import { FIELD_COLUMNS, FIELD_ROWS, KITCHEN, PLAYER_SLOTS } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { createFarmer, type FarmerState } from "./farmer";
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
}

export interface Frame {
  readonly seconds: number;
  readonly phase: Phase;
  readonly focus: Point;
  readonly aim: Point | null;
  readonly actors: readonly Actor[];
  readonly slugs: readonly SlugState[];
  readonly tiles: readonly Tile[];
  /** The tile that a click would affect, if any. */
  readonly highlight: number | null;
  /** What the interact key would do, if anything. */
  readonly target: Interaction | null;
  /** Seconds left in the phase right now. */
  readonly secondsLeft: number;
  readonly stoves: readonly (Pot | null)[];
  readonly crate: DishCounts;
}

/** Further than this, nobody can have just put something down, in meters. */
const ARM_LENGTH = 2.6;

/** A farm in full swing, for the title screen. */
const SHOW_TILES: readonly Tile[] = Array.from({ length: FIELD_COLUMNS * FIELD_ROWS }, (_, index) => ({
  crop: (["pumpkin", "tomato", "carrot", "carrot"] as const)[Math.floor(index / FIELD_COLUMNS)] ?? "carrot",
  grown: [4, 3, 2, 1][Math.floor(index / FIELD_COLUMNS)] ?? 1,
  watered: index % 3 !== 0,
}));
const SHOW_STOVES = COLD_STOVES;

export function createScene(canvas: HTMLCanvasElement, models: Models) {
  const stage = createStage(canvas);
  const scenery = createScenery(models);
  const field = createField(models);
  const slugs = createSlugs(models.slug);
  const seeds = createSeeds();
  const kitchen = createKitchen(models);
  const van = createVan(models);
  const glow = createGlow();
  const farmers = PLAYER_SLOTS.map((slot) => ({ slot, farmer: createFarmer(models.farmer, slot) }));
  stage.add(...createGround(), createRoad(), ...scenery.objects, field.group, slugs.group, seeds.mesh);
  stage.add(kitchen.group, van.group, glow.mesh);
  for (const { farmer } of farmers) {
    farmer.root.visible = false;
    stage.add(farmer.root);
  }

  /** What the interact key would use, as something to draw a line around. */
  function outlined(target: Interaction | null): Outlined | null {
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
    return farmers.find(({ slot }) => slot === closest.slot)?.farmer.hands.at() ?? null;
  }

  /** Where food in someone's hands came from: the closest stove, or the cutting board. */
  function sourceOf(actor: Actor, cooked: boolean): Vector3 {
    const { x, z } = (cooked ? nearest(actor, KITCHEN.stoves) : undefined) ?? KITCHEN.board;
    return new Vector3(x, 1, z);
  }

  return {
    groundAt: stage.groundAt,
    leaveTitle: stage.leaveTitle,
    screenAt: stage.screenAt,

    /** Shows something that just happened. */
    react(event: GameEvent): void {
      const farmer = "slot" in event ? farmers.find(({ slot }) => slot === event.slot)?.farmer : undefined;
      switch (event.type) {
        case "shot":
          seeds.add(event);
          farmer?.gesture("Gun_Shoot");
          break;
        case "hit":
          seeds.stop(event);
          slugs.hit(event.slug);
          break;
        case "killed":
          seeds.stop(event);
          slugs.kill(event.slug);
          break;
        case "planted":
        case "watered":
          farmer?.hands.work();
          break;
        case "burnt":
          kitchen.burn(event.stove);
          break;
        case "harvested":
        case "refilled":
          farmer?.gesture("Interact");
          break;
      }
    },

    render(frame: Frame): void {
      field.update(frame.tiles, frame.highlight, frame.seconds);
      slugs.update(frame.slugs, frame.seconds);
      seeds.update(frame.seconds);
      kitchen.begin(frame.seconds);
      for (const { slot, farmer } of farmers) {
        const actor = frame.actors.find((each) => each.slot === slot);
        if (actor && !farmer.root.visible) farmer.reset();
        farmer.root.visible = actor !== undefined;
        if (!actor) continue;
        farmer.update(actor, (cooked) => sourceOf(actor, cooked), frame.seconds);
        farmer.hands.draw(kitchen.items);
      }
      const { phase, secondsLeft, stoves, crate, actors } = frame;
      van.update(timeOfDay(phase, secondsLeft), frame.seconds);
      kitchen.update(
        {
          stoves,
          crate,
          chopping: actors.find(({ chopping }) => chopping)?.chopping ?? null,
          vanIsThere: van.group.visible,
          lamps: stage.lamps(),
          handsNear: (place) => handsNear(actors, place),
        },
        frame.seconds,
      );
      glow.update(outlined(frame.target), frame.seconds);
      stage.render(frame.focus, frame.aim, frame.phase, frame.seconds);
    },

    renderTitle(now: number, seconds: number): void {
      field.update(SHOW_TILES, null, seconds);
      kitchen.begin(seconds);
      kitchen.update({ stoves: SHOW_STOVES, crate: NO_DISHES, chopping: null, vanIsThere: false, lamps: 0, handsNear: () => null }, seconds);
      van.update(timeOfDay("morning", 0), seconds);
      stage.renderOrbit(now, seconds);
    },
  };
}

export type GameScene = ReturnType<typeof createScene>;
