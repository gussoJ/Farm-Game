import { tileAt } from "../../../shared/field";
import { type Crow, nearest, type Point, type Slug } from "../../../shared/state";
import type { LoopName } from "./sounds";

/** Crows that just came in over the fence, or that dare to come back after a hit. */
export function calling(before: readonly Crow[], now: readonly Crow[]): readonly Crow[] {
  if (before === now) return [];
  return now.filter(({ id, act }) => {
    const last = before.find((crow) => crow.id === id);
    return !last || (last.act === "flee" && act !== "flee");
  });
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
