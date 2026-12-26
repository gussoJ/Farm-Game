import { Vector3 } from "three";
import { DISH_IDS } from "../../../shared/economy";
import type { DishCounts, DishId } from "../../../shared/state";
import { KITCHEN } from "../../../shared/tuning";
import { hash } from "../art/noise";
import { advance, type Hop, HOP_SECONDS, hopFrom, hopMatrix, LANDED } from "./hop";
import { DISH_ITEMS, type Items } from "./items";
import { PARKED_AT, roadAt } from "./road";
import { LOAD_SECONDS } from "./van";

/** Dishes side by side on one layer, as steps from the middle of the crate, in meters. */
const LAYER = [
  [-0.23, -0.15],
  [0.23, -0.15],
  [-0.23, 0.16],
  [0.23, 0.16],
] as const;
const LAYER_HEIGHT = 0.2;
const FLOOR = 0.1;
const DISH_SCALE = 0.62;
/** Seconds between one dish and the next going into the van, for a pile small enough to load at that pace. */
const LOAD_STEP = 0.09;
/** A dish flies to the van at this share of a hop's usual speed. */
const LEAVE_SPEED = 0.6;
/** The middle of the van's load, where it stands parked. */
const PARKED = roadAt(PARKED_AT);
const VAN_DOOR = new Vector3(PARKED.x, 1.1, PARKED.z);

/** Seconds a dish waits in the crate before it flies. A big pile goes faster, so the last dish is in before the van drives off. */
export function loadWait(index: number, count: number): number {
  const spread = LOAD_SECONDS - HOP_SECONDS / LEAVE_SPEED;
  return index * Math.min(LOAD_STEP, spread / Math.max(1, count - 1));
}

/** The dishes lying in the crate, oldest first, so the ones already there never move when another arrives. Every dish is paid for, so every one shows: past three layers the pile rises out of the crate. */
export function restock(lying: readonly DishId[], crate: DishCounts): readonly DishId[] {
  const inside = (dish: DishId, dishes: readonly DishId[]) => dishes.filter((each) => each === dish).length;
  const kept = lying.filter((dish, index) => inside(dish, lying.slice(0, index)) < crate[dish]);
  const added = DISH_IDS.flatMap((dish) => Array.from({ length: Math.max(0, crate[dish] - inside(dish, kept)) }, () => dish));
  return added.length === 0 && kept.length === lying.length ? lying : [...kept, ...added];
}

function slot(index: number): Vector3 {
  const [x, z] = LAYER[index % LAYER.length] ?? LAYER[0];
  return new Vector3(KITCHEN.crate.x + x, FLOOR + Math.floor(index / LAYER.length) * LAYER_HEIGHT, KITCHEN.crate.z + z);
}

/** What has been handed over today, lying in the pickup crate until the van takes it. */
export function createCrate() {
  let lying: readonly DishId[] | null = null;
  let hops: readonly Hop[] = [];
  /** Dishes on their way into the van. */
  let leaving: readonly { readonly dish: DishId; readonly hop: Hop; readonly wait: number; readonly turn: number }[] = [];
  const turnOf = (index: number) => hash(index, 91) * Math.PI * 2;

  return {
    /** Forgets the last farm, so what lies in the next one is simply there. */
    reset(): void {
      lying = null;
      leaving = [];
    },
    /** `hands` finds where a new dish came from: the hands of whoever stands closest. */
    update(crate: DishCounts, vanIsThere: boolean, hands: () => Vector3 | null, items: Items, seconds: number): void {
      // Whatever lay here before joining is simply there.
      const first = lying === null;
      const before = lying ?? [];
      const now = restock(before, crate);
      if (now.length < before.length && vanIsThere) {
        leaving = before.map((dish, index) => ({ dish, hop: hopFrom(slot(index)), wait: loadWait(index, before.length), turn: turnOf(index) }));
      }
      if (now !== before) hops = now.map((_, index) => (first ? LANDED : index < before.length ? (hops[index] ?? LANDED) : hopFrom(hands())));
      lying = now;
      hops = hops.map((hop) => advance(hop, seconds));
      now.forEach((dish, index) => {
        items.draw(DISH_ITEMS[dish].cooked, hopMatrix(hops[index] ?? LANDED, slot(index), turnOf(index), DISH_SCALE));
      });

      leaving = leaving
        .map((each) => (each.wait > 0 ? { ...each, wait: each.wait - seconds } : { ...each, hop: advance(each.hop, seconds * LEAVE_SPEED) }))
        .filter(({ hop }) => hop.progress < 1);
      for (const { dish, hop, turn } of leaving) {
        items.draw(DISH_ITEMS[dish].cooked, hopMatrix(hop, VAN_DOOR, turn, DISH_SCALE, 1.1));
      }
    },
  };
}
