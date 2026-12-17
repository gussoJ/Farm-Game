// shortcut: the enemy timings of docs/PHASE1.md section 4, for the picture only. Use the names in shared/tuning.ts once p1-enemies adds them there.
/** A slug's attack: seconds of windup and when its aim is fixed, meters and seconds of the lunge, how wide it hurts, and how long it lies flat after. */
export const SLUG_ATTACK = { windup: 0.7, lock: 0.45, reach: 3, lunge: 0.35, radius: 0.6, recover: 0.9, hurt: 0.4, retreat: 1.5 } as const;
/** A crow's attack: seconds it marks a crop, how fast it dives in meters per second, how wide it hurts, and seconds of pecking. */
export const CROW_ATTACK = { mark: 0.9, speed: 10, radius: 0.7, peck: 1.2 } as const;
