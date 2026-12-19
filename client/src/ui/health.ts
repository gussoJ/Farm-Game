import { PLAYER_MAX_HP } from "../../../shared/tuning";

/** Below this share of health, the screen and the sound warn. */
const LOW_HEALTH = 0.3;

/** Hurt enough to need a warning, and still standing. */
export const isLow = (hp: number): boolean => hp > 0 && hp / PLAYER_MAX_HP < LOW_HEALTH;
