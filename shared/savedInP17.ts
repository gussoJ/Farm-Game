import { SAVED_IN_P16, SAVED_IN_P16_AT_NIGHT } from "./savedInP16";

/** What phase 17 added to a save, written out by hand so it can never change along with the code. */
const withPhase17 = <Saved extends Pick<typeof SAVED_IN_P16, "tech">>(saved: Saved) => ({
  ...saved,
  version: 9,
  tech: { ...saved.tech, mortarTurret: 1, boltThrower: 2, crowRattle: 0 },
});

/** Exactly what phase 17 saved (version 9): the farm of phase 16 with three of the new turrets bought. */
export const SAVED_IN_P17 = withPhase17(SAVED_IN_P16);

/** The same farm saved in the middle of a night. */
export const SAVED_IN_P17_AT_NIGHT = withPhase17(SAVED_IN_P16_AT_NIGHT);
