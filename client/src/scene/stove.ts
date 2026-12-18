import { Color, Vector3 } from "three";
import type { BlueprintId, DishId, Point, Pot } from "../../../shared/state";
import { COOK_SECONDS, DONE_SECONDS, WARNING_SECONDS } from "../../../shared/tuning";
import { hash } from "../art/noise";
import { advance, easeOut, type Hop, hopFrom, hopMatrix, LANDED } from "./hop";
import type { Flames } from "./flames";
import { DISH_ITEMS, type ItemKind, type Items } from "./items";
import { createRing, potRing } from "./ring";

/** Where a pot stands on the stove, and the fire below it, in meters above the ground. */
const TOP = 0.9;
const FIRE = { y: 0.78, radius: 0.4, count: 11, height: 0.52 } as const;
const RING_HEIGHT = 2.2;
/** A low fire while all is well, and flames around the pot once it is about to burn. As shares of the full height. */
const FLAME = { calm: 0.55, wild: 1.15 } as const;
const POT_SCALE = 0.95;
/** Just above the dark inside of the pot. */
const FILL_LINE = 0.45;
const PIE_SCALE = 1.1;
const GROW_RATE = 12;
/** Fires catch slower than they go out of the way. */
const FIRE_RATE = 5;
/** A burnt pot shakes itself away over this many seconds. */
const BURN_SECONDS = 0.7;
const FRESH = new Color(1, 1, 1);
/** Dishes that sit on the stove as they are served; the rest simmer in a pot with this on top. */
const ON_STOVE: Partial<Record<DishId, ItemKind>> = { pie: "DishPie", skillet: "DishSkillet" };
const TOPS: Readonly<Record<DishId, ItemKind>> = { soup: "SoupTop", sauce: "SauceTop", stew: "StewTop", feast: "FeastTop", pie: "SoupTop", skillet: "SoupTop" };
/** The big pot is this much bigger than the usual one. */
const BIG_POT = 1.3;
const CHARRED = new Color(0.16, 0.12, 0.12);

/** One stove: the fire, the pot on it, and the ring that says how it is doing. */
export function createStove({ x, z }: Point) {
  const ring = createRing();
  const top = new Vector3(x, TOP, z);
  const place = new Vector3();
  const tint = new Color();
  let dish: DishId | null = null;
  let hop: Hop = LANDED;
  let size = 0;
  let fire = 0;
  let burning = 0;
  let lastSeconds = 0;
  let started = false;

  return {
    ring: ring.mesh,
    /** Forgets the last farm, so a pot in the next one simply stands there. */
    reset(): void {
      dish = null;
      size = 0;
      fire = 0;
      burning = 0;
      started = false;
    },
    /** The dish was forgotten. Call before the next update, which no longer has a pot. */
    burn(): void {
      burning = BURN_SECONDS;
    },
    /** `hands` finds where new ingredients came from. `index` keeps the two fires from flickering alike. */
    /** `fit` is the kitchen's blueprint: a big pot, or a slow cooker's lid. */
    update(pot: Pot | null, hands: () => Vector3 | null, items: Items, flames: Flames, index: number, seconds: number, fit: BlueprintId | null = null): void {
      if (pot && (pot.dish !== dish || pot.seconds < lastSeconds - 1 || size === 0)) {
        // A pot that was already here on joining simply stands there.
        hop = started ? hopFrom(hands()) : LANDED;
        size = started ? 0.01 : 1;
        dish = pot.dish;
        burning = 0;
      }
      started = true;
      lastSeconds = pot?.seconds ?? 0;
      hop = advance(hop, seconds);
      burning = Math.max(0, burning - seconds);
      if (pot) size += (1 - size) * (1 - Math.exp(-GROW_RATE * seconds));
      else size = burning > 0 ? Math.min(size, easeOut(burning / BURN_SECONDS)) : size * Math.exp(-GROW_RATE * 1.6 * seconds);
      if (size < 0.02) size = 0;
      fire += (Number(pot !== null) - fire) * (1 - Math.exp(-FIRE_RATE * seconds));

      ring.update(pot && potRing(pot.seconds), x, RING_HEIGHT, z, seconds);
      const late = pot ? Math.min(1, Math.max(0, (pot.seconds - COOK_SECONDS - DONE_SECONDS) / WARNING_SECONDS)) : 0;
      const blaze = late > 0 ? FLAME.wild : FLAME.calm;
      for (let flame = 0; flame < FIRE.count; flame += 1) {
        const angle = ((flame + hash(flame, index + 60) * 0.5) / FIRE.count) * Math.PI * 2;
        const height = FIRE.height * blaze * (0.8 + hash(flame, index + 70) * 0.45) * fire;
        flames.draw(x + Math.cos(angle) * FIRE.radius, FIRE.y, z + Math.sin(angle) * FIRE.radius, height);
      }
      if (!dish || size === 0) return;

      tint.lerpColors(FRESH, CHARRED, burning > 0 ? 1 : late * 0.6);
      const shake = burning > 0 || late > 0 ? Math.sin(lastSeconds * 40 + burning * 70) * 0.02 : 0;
      place.copy(top).setX(x + shake);
      const simmer = pot ? Math.sin(pot.seconds * 9) * 0.012 : 0;
      const served = ON_STOVE[dish];
      const potSize = POT_SCALE * size * (fit === "bigPot" ? BIG_POT : 1);
      if (served) items.draw(served, hopMatrix(LANDED, place, 0.4, PIE_SCALE * size), tint);
      else {
        items.draw("Pot", hopMatrix(LANDED, place, 0.5, potSize), tint);
        place.y += FILL_LINE * potSize + simmer;
        items.draw(TOPS[dish], hopMatrix(LANDED, place, (pot?.seconds ?? 0) * 0.8, potSize), tint);
      }
      place.copy(top).setX(x + shake);
      if (fit === "slowCooker" && !served) items.draw("FitSlowCooker", hopMatrix(LANDED, place, 0, potSize), tint);
      // The chopped things tumble in while the pot grows around them.
      if (pot && hop.from && hop.progress < 1) items.draw(DISH_ITEMS[dish].chopped, hopMatrix(hop, top, 0, 0.8 * (1 - hop.progress ** 3)));
    },
    dispose: ring.dispose,
  };
}
