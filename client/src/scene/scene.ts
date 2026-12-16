import type { GameEvent, Phase, Point, Slot, Tile } from "../../../shared/state";
import { FIELD_COLUMNS, FIELD_ROWS, PLAYER_SLOTS } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { createFarmer, type FarmerState } from "./farmer";
import { createField } from "./field";
import { createGround } from "./ground";
import { createScenery } from "./scenery";
import { createSeeds } from "./seeds";
import { createSlugs, type SlugState } from "./slugs";
import { createStage } from "./stage";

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
}

/** Long enough for every seed to land and every slug to finish dying, in seconds. */
const CLEAR_SECONDS = 10;

/** A farm in full swing, for the title screen. */
const SHOW_TILES: readonly Tile[] = Array.from({ length: FIELD_COLUMNS * FIELD_ROWS }, (_, index) => ({
  crop: "carrot",
  grown: 2 - Math.floor(index / FIELD_COLUMNS / 2),
  watered: index % 3 !== 0,
}));

export function createScene(canvas: HTMLCanvasElement, models: Models) {
  const stage = createStage(canvas);
  const field = createField(models);
  const slugs = createSlugs(models.slug);
  const seeds = createSeeds();
  const farmers = PLAYER_SLOTS.map((slot) => ({ slot, farmer: createFarmer(models.farmer, slot) }));
  stage.add(...createGround(), ...createScenery(models), field.group, slugs.group, seeds.mesh);
  for (const { farmer } of farmers) {
    farmer.root.visible = false;
    stage.add(farmer.root);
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
      for (const { slot, farmer } of farmers) {
        const actor = frame.actors.find((each) => each.slot === slot);
        if (actor && !farmer.root.visible) farmer.reset();
        farmer.root.visible = actor !== undefined;
        if (actor) farmer.update(actor, frame.seconds);
      }
      stage.render(frame.focus, frame.aim, frame.phase, frame.seconds);
    },

    renderTitle(now: number, seconds: number): void {
      field.update(SHOW_TILES, null, seconds);
      stage.renderOrbit(now, seconds);
    },
  };
}

export type GameScene = ReturnType<typeof createScene>;
