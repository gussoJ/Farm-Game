import { CROW, SLUG } from "../../../shared/tuning";

/** A slug's attack, read from the real rules so the drawn lane is exactly as long, wide and quick as the one that hurts. */
export const SLUG_ATTACK = {
  windup: SLUG.windupSeconds,
  lock: SLUG.aimSeconds,
  reach: SLUG.lungeMeters,
  lunge: SLUG.lungeSeconds,
  radius: SLUG.lungeRadius,
  recover: SLUG.recoverSeconds,
  hurt: SLUG.hurtSeconds,
  retreat: SLUG.retreatSeconds,
} as const;
/** A crow's attack, read from the real rules: seconds it marks a crop, dive speed, how wide it hurts, seconds of pecking. */
export const CROW_ATTACK = { mark: CROW.markSeconds, speed: CROW.diveSpeed, radius: CROW.diveRadius, peck: CROW.peckSeconds } as const;
