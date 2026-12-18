import { tileAt } from "../../../shared/field";
import { type Beetle, type Crow, type Lob, nearest, type Point, type Slug } from "../../../shared/state";
import type { LoopName } from "./sounds";

/** Crows that just came in over the fence, or that dare to come back after a hit. */
export function calling(before: readonly Crow[], now: readonly Crow[]): readonly Crow[] {
  if (before === now) return [];
  return now.filter(({ id, act }) => {
    const last = before.find((crow) => crow.id === id);
    return !last || (last.act === "flee" && act !== "flee");
  });
}

/** Beetles that just set off on a charge. The rules send no event for it, because a scrape can be staggered or cut short by a kill. */
export function charging(before: readonly Beetle[], now: readonly Beetle[]): readonly Beetle[] {
  if (before === now) return [];
  return now.filter(({ id, act }) => act === "charge" && before.find((beetle) => beetle.id === id)?.act !== "charge");
}

/** Globs that just left a spitter. A swell that was stopped throws none. */
export function spat(before: readonly Lob[], now: readonly Lob[]): readonly Lob[] {
  if (before === now) return [];
  return now.filter(({ id, kind }) => kind === "glob" && !before.some((lob) => lob.id === id));
}

/** Where each sound of the night should be heard from right now: always the closest one, or null for silence. */
export function nightLoops(
  slugs: readonly Slug[],
  crows: readonly Crow[],
  listener: Point,
): Readonly<Record<Extract<LoopName, "wings" | "chew">, Point | null>> {
  return {
    wings: nearest(listener, crows.filter(({ height }) => height > 0)) ?? null,
    // Off the field there are no crops, so a slug that eats there is eating a wall.
    chew: nearest(listener, slugs.filter((slug) => slug.act === "eat" && tileAt(slug) === null)) ?? null,
  };
}
