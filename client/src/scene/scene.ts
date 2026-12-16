import { Vector3 } from "three";
import { tileAt, tileCenter } from "../../../shared/field";
import type { DishId, GameEvent, Phase, Point, Slot, Tile } from "../../../shared/state";
import { FIELD_COLUMNS, FIELD_ROWS, PLAYER_SLOTS } from "../../../shared/tuning";
import type { Models } from "../art/models";
import type { SettingsStore } from "../settings";
import { createBlobShadows } from "./blobShadows";
import { createEffects } from "./effects/effects";
import { createPain } from "./effects/feel";
import { createFarmer, type Farmer, type FarmerState } from "./farmer";
import { createField } from "./field";
import { createGround } from "./ground";
import { createScenery } from "./scenery";
import { createSeeds } from "./seeds";
import { createSlugs, type SlugState } from "./slugs";
import { createStage } from "./stage";

export interface Actor extends FarmerState {
  readonly slot: Slot;
  readonly hp: number;
  /** How far along being helped up is, from 0 to 1. */
  readonly revive: number;
  /** The dish being chopped, if any. */
  readonly chopping: DishId | null;
}

/**
 * Where an event comes from. "early" ones are this player's own, shown before the server has answered.
 * "confirmed" is the server's answer to one of those, so it has mostly been shown already.
 */
export type EventSource = "server" | "early" | "confirmed";

export interface Frame {
  readonly seconds: number;
  /** Which of the actors is this player. */
  readonly self: Slot;
  readonly phase: Phase;
  readonly focus: Point;
  readonly aim: Point | null;
  readonly actors: readonly Actor[];
  readonly slugs: readonly SlugState[];
  readonly tiles: readonly Tile[];
  /** The tile that a click would affect, if any. */
  readonly highlight: number | null;
}

/** Long enough for every seed to land and every slug to finish dying, in seconds. */
const CLEAR_SECONDS = 10;

/** A farm in full swing, for the title screen. */
const SHOW_TILES: readonly Tile[] = Array.from({ length: FIELD_COLUMNS * FIELD_ROWS }, (_, index) => ({
  crop: "carrot",
  grown: 2 - Math.floor(index / FIELD_COLUMNS / 2),
  watered: index % 3 !== 0,
}));

export function createScene(canvas: HTMLCanvasElement, models: Models, settings: SettingsStore) {
  const stage = createStage(canvas);
  const scenery = createScenery(models);
  const field = createField(models);
  const slugs = createSlugs(models.slug);
  const seeds = createSeeds();
  const shadows = createBlobShadows();
  const farmers: Readonly<Record<Slot, Farmer>> = { 0: createFarmer(models.farmer, 0), 1: createFarmer(models.farmer, 1) };
  const people = PLAYER_SLOTS.map((slot) => ({ slot, farmer: farmers[slot], feels: createPain() }));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hands = (slot: Slot, target: Vector3) => farmers[slot].hands(target);
  const muzzle = (slot: Slot, target: Vector3) => farmers[slot].muzzle(target);
  const effects = createEffects({
    ...{ models, hands, muzzle },
    canShake: () => settings.get().shake && !calm.matches,
    canFreeze: () => !calm.matches,
  });
  const barrel = new Vector3();
  let self: Slot | null = null;

  stage.add(...createGround(), ...scenery.objects, field.group, slugs.group, seeds.group, shadows.mesh, effects.group);
  for (const { farmer } of people) {
    farmer.root.visible = false;
    stage.add(farmer.root);
  }
  settings.watch(({ quality }) => {
    stage.setQuality(quality);
    shadows.mesh.visible = quality === "low";
  });

  /** The direction a shot from this player flew in to reach `spot`. */
  const shotAngle = (slot: Slot, spot: Point): number => {
    const { x, z } = farmers[slot].root.position;
    return Math.atan2(spot.z - z, spot.x - x);
  };

  /** What the farmers and slugs themselves do about an event. */
  function act(event: GameEvent): void {
    switch (event.type) {
      case "shot":
        farmers[event.slot].gesture("Gun_Shoot");
        farmers[event.slot].kick();
        break;
      case "hit":
        slugs.hit(event.slug, shotAngle(event.slot, event));
        break;
      case "killed":
        slugs.kill(event.slug, shotAngle(event.slot, event));
        break;
      case "eaten":
        slugs.burp(tileCenter(event.tile));
        break;
      case "revived":
        farmers[event.slot].cheer();
        break;
      case "planted":
      case "watered":
      case "harvested":
      case "refilled":
      case "cooking":
      case "taken":
      case "delivered":
        farmers[event.slot].gesture("Interact");
        break;
    }
  }

  return {
    groundAt: stage.groundAt,
    leaveTitle: stage.leaveTitle,
    screenAt: stage.screenAt,

    /** Clears away the farm that was just left, so the title has the stage to itself. */
    enterTitle(): void {
      for (const { farmer } of farmers) farmer.root.visible = false;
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
      const { seconds, actors } = frame;
      ({ self } = frame);
      for (const { slot, farmer, feels } of people) {
        const actor = actors.find((each) => each.slot === slot);
        if (actor && !farmer.root.visible) farmer.reset();
        farmer.root.visible = actor !== undefined;
        if (!actor) continue;
        farmer.update(actor, seconds);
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
      scenery.update(frame.phase === "night", seconds);
      stage.render(frame.focus, frame.aim, frame.phase, seconds, effects.shake());
    },

    renderTitle(now: number, seconds: number): void {
      field.update(SHOW_TILES, null, seconds);
      scenery.update(false, seconds);
      stage.renderOrbit(now, seconds);
    },
  };
}

export type GameScene = ReturnType<typeof createScene>;
