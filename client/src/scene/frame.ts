// What the scene is given to draw, once a frame.
import type { Look } from "../../../shared/looks";
import type { DishCounts, Farm, Find, Phase, Point, Pot, Slot, Structure, Thorn, Tile, Worn } from "../../../shared/state";
import type { Owned } from "../../../shared/world";
import type { Pointing } from "../controls";
import type { Impact } from "../net/ownShots";
import type { CrowState } from "./crows";
import type { Mover } from "./effects/knacks";
import type { FarmerState } from "./farmer";
import type { Phase2State } from "./phase2";
import type { SlugState } from "./slugs";
import type { VanTimes } from "./van";

export interface Actor extends Omit<FarmerState, "helping"> {
  readonly slot: Slot;
  readonly look: Look;
  readonly hp: number;
  /** How far along being helped up is, from 0 to 1. */
  readonly revive: number;
  /** Which tick of a dodge, from 1 to ROLL.ticks (8 on is recovery), or 0. */
  readonly dodge: number;
  readonly sprinting: boolean;
  /** Nothing can hurt them now: early in a dodge, just hit, or downed. */
  readonly safe: boolean;
  /** The boots and belt this player wears. Missing means none. */
  readonly worn?: Worn;
  /** The knacks this player's seat has, and whether the doubled shot of a perfect dodge is in hand. */
  readonly knacks?: Mover["knacks"];
  readonly empowered?: boolean;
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
  /** Meters a second this player can run right now, with this breath, these boots and this weapon. */
  readonly pace: number;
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
  /** Seconds into the day when the van comes and leaves. */
  readonly van: VanTimes;
  readonly stoves: readonly (Pot | null)[];
  readonly crate: DishCounts;
  /** This player's own seeds that reached an enemy on this screen since the last frame. Each stops there with a small puff. */
  readonly impacts: readonly Impact[];
  /** Beetles, spitters, moles, what they throw and the puddles. */
  readonly phase2?: Phase2State;
  /** Thornbushes on open ground, what lies on the farm today, and baskets of compost. Missing means none. */
  readonly thorns?: readonly Thorn[];
  readonly finds?: readonly Find[];
  /** This player can pocket another mushroom, so a thrown one is worth walking to. */
  readonly hasRoom?: boolean;
  readonly compost?: number;
  /** The land the farm owns. Missing means only the home farm. */
  readonly land?: Owned;
  /** The blueprint the turret, the kitchen and the field hold, and tiles being cleared. Missing means none. */
  readonly fitted?: Farm["fitted"];
  readonly clearing?: Farm["clearing"];
}
