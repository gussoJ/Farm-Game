import { tileAt } from "../../../shared/field";
import { type Beetle, type Crow, type Harvester, type Lob, type Mole, nearest, type Point, type Slug } from "../../../shared/state";
import { isUp } from "../../../shared/moles";
import type { LoopName, SoundName } from "./sounds";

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

/** Harvester pests that just came: heard wherever one is, since it is gone again within seconds. */
export function scurrying(before: readonly Harvester[], now: readonly Harvester[]): readonly Harvester[] {
  if (before === now) return [];
  return now.filter(({ id }) => !before.some((each) => each.id === id));
}

interface Heard {
  readonly crows: readonly Crow[];
  readonly beetles: readonly Beetle[];
  readonly lobs: readonly Lob[];
  readonly harvesters: readonly Harvester[];
}
export interface NightSound {
  readonly name: Extract<SoundName, "crowCall" | "charge" | "spat" | "harvesterCame" | "sackCame">;
  readonly at: Point;
}

/**
 * Remembers the last night seen and says what began since. A frame without the farm changes nothing, so a lost connection repeats no sound.
 * The first frame after joining, or after `forget`, only shows what was already under way, so it is quiet.
 */
export function createNightEars() {
  let last: Heard | null = null;
  return {
    hear(now: Heard | null): readonly NightSound[] {
      if (!now) return [];
      const before = last ?? now;
      last = now;
      return [
        ...calling(before.crows, now.crows).map((at) => ({ name: "crowCall" as const, at })),
        ...scurrying(before.harvesters, now.harvesters).map((at) => ({ name: at.loaded ? ("sackCame" as const) : ("harvesterCame" as const), at })),
        ...charging(before.beetles, now.beetles).map((at) => ({ name: "charge" as const, at })),
        ...spat(before.lobs, now.lobs).map(({ from }) => ({ name: "spat" as const, at: from })),
      ];
    },
    forget(): void {
      last = null;
    },
  };
}

/** Where each sound of the night should be heard from right now: always the closest one, or null for silence. */
export function nightLoops(
  slugs: readonly Slug[],
  crows: readonly Crow[],
  moles: readonly Mole[],
  listener: Point,
): Readonly<Record<Extract<LoopName, "wings" | "chew" | "digging">, Point | null>> {
  return {
    wings: nearest(listener, crows.filter(({ height }) => height > 0)) ?? null,
    // Off the field there are no crops, so a slug that eats there is eating a wall.
    chew: nearest(listener, slugs.filter((slug) => slug.act === "eat" && tileAt(slug) === null)) ?? null,
    digging: nearest(listener, moles.filter((mole) => !isUp(mole))) ?? null,
  };
}
