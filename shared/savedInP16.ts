import { SAVED_IN_P5, SAVED_IN_P5_AT_NIGHT } from "./savedInP5";

/** A seat's tree with nothing bought, as phase 16 saved it. */
const TREE = {
  ranks: { wind: 0, spring: 0, stride: 0, grit: 0, heavyHand: 0, secondWind: 0, quickHands: 0, steady: 0, keenEye: 0, sharpKnife: 0, longArm: 0, mender: 0 },
  knacks: [],
};

/** What phase 16 added to a save, written out by hand so it can never change along with the code. */
const withPhase16 = <Saved extends Pick<typeof SAVED_IN_P5, "weapons" | "second">>(saved: Saved) => ({
  ...saved,
  version: 8,
  weapons: { ...saved.weapons, wobbler: 0 },
  second: { ...saved.second, weapons: { ...saved.second.weapons, wobbler: 0 }, found: [] },
  skills: [TREE, TREE],
  stood: [],
  chipped: [],
  found: [],
});

/** Exactly what phase 16 saved (version 8): the farm of phases 5 and 21 with what phase 16 added, and tech for four things only. */
export const SAVED_IN_P16 = withPhase16(SAVED_IN_P5);

/** The same farm saved in the middle of a night. */
export const SAVED_IN_P16_AT_NIGHT = withPhase16(SAVED_IN_P5_AT_NIGHT);
