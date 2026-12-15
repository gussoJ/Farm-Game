import type { Phase } from "../../../shared/state";

/** The game's colors. Grows to about 12 with the real art. */
export const PALETTE = {
  grass: 0x8dbb5a,
  soil: 0x9a6b43,
  wetSoil: 0x5f3f2a,
  playerOne: 0xe8743b,
  playerTwo: 0x3f7fb5,
  seed: 0xfff0b8,
  highlight: 0xfff8e8,
  standIn: 0x9a9a94,
} as const;

export interface Mood {
  readonly sky: number;
  readonly sun: number;
  readonly sunStrength: number;
  readonly fillStrength: number;
}

/** Light for each phase. The scene blends between them. */
export const MOODS: Readonly<Record<Phase, Mood>> = {
  morning: { sky: 0xcfe6df, sun: 0xffe2b0, sunStrength: 2.2, fillStrength: 1.5 },
  day: { sky: 0xbfe3e0, sun: 0xfff0d0, sunStrength: 2.6, fillStrength: 1.5 },
  dusk: { sky: 0xe0a184, sun: 0xffa868, sunStrength: 1.8, fillStrength: 1 },
  night: { sky: 0x26385c, sun: 0x8fb0ff, sunStrength: 0.9, fillStrength: 0.8 },
};
