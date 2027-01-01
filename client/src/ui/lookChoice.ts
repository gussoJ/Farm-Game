// What the choices at the mirror and on the title do to a look. Pure: the panel only shows it.
import { bodyIn, isOpen, type Look, LOOKS, type Opened, type Part } from "../../../shared/looks";

/** A look with one of its numbers changed. */
export function withPlace(look: Look, place: number, value: number): Look {
  const next: readonly number[] = look.with(place, value);
  return next as Look;
}

/** The place of the piece called the same in another list, or that list's first. */
function sameIn(rows: readonly Part[], part: Part | undefined): number {
  return Math.max(0, rows.findIndex(({ id }) => id === part?.id));
}

/**
 * The same colors on the other body. `before` is what that body last wore here, so going there and back loses nothing;
 * without it, it takes the pieces both bodies have.
 */
export function inBody(look: Look, body: number, before: Look | null): Look {
  const [, , , , ...colors] = look;
  if (before) return [body, before[1], before[2], before[3], ...colors];
  const from = bodyIn(look);
  const { heads, tops, trousers } = LOOKS.bodies[body] ?? from;
  return [body, sameIn(heads, from.heads[look[1]]), sameIn(tops, from.tops[look[2]]), sameIn(trousers, from.trousers[look[3]]), ...colors];
}

/**
 * What the browser goes on keeping of a look chosen where not everything is open. `wished` is what it kept until now, `came` what this
 * farm made of that, and `tried` what is worn now: only what was changed here is new, so a find from home is not lost to a new color.
 */
export function keptLook(wished: Look, came: Look, tried: Look): Look {
  // The numbers of clothes mean other things on the other body.
  const isOtherBody = tried[0] !== wished[0];
  const next: readonly number[] = tried.map((value, place) => (value !== came[place] || (isOtherBody && place < 4) ? value : (wished[place] ?? value)));
  return next as Look;
}

/** The piece each color is for, by their places in a look. Skin shows somewhere under everything. */
const DYES: Readonly<Record<number, readonly [place: number, pieces: "heads" | "tops" | "trousers"]>> = { 5: [1, "heads"], 6: [2, "tops"], 7: [3, "trousers"] };

/** Whether the color at this place does anything: a rare piece keeps its own, and a rare head is a hood that hides the hair. */
export function isDyed(look: Look, color: number): boolean {
  const dye = DYES[color];
  return !dye || bodyIn(look)[dye[1]][look[dye[0]] ?? 0]?.rare === undefined;
}

/** Whether there is more than one to choose from: before anything small was found, "Nothing" stands alone. */
export const hasChoice = (rows: readonly Part[], opened: Opened): boolean => rows.filter((row) => isOpen(row, opened)).length > 1;

/** The next row that is open here, `step` 1 or -1 along, round the end if need be. */
export function nextOpen(rows: readonly Part[], from: number, step: 1 | -1, opened: Opened): number {
  const along = Array.from({ length: rows.length }, (_, index) => (from + step * (index + 1) + rows.length * 2) % rows.length);
  return along.find((place) => rows[place] && isOpen(rows[place], opened)) ?? from;
}
