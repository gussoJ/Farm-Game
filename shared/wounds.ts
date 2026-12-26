// What stays on an enemy after a hit: a barbed bolt's bleeding, a sticky shell, and the mark of a marker seed or a watchman turret.
import type { Afflicted, EnemyKind, Farm, GameEvent, Gun, Point, Slot, Wound } from "./state";
import { BLUEPRINT_EFFECTS } from "./tuning";

export type Wounded = Afflicted & Point & { readonly id: number; readonly hp: number; readonly angle: number };
type Clock = Pick<Farm, "secondsLeft">;

/** Left on an enemy, and what to say about it. */
interface Left<T> {
  readonly enemy: T;
  readonly events: readonly GameEvent[];
}

/** True while a wound lasts. Its end is a fixed time on the night's clock, so a wounded enemy is sent once, not every tick. */
export const lasts = ({ secondsLeft }: Clock, wound: Wound | undefined): wound is Wound => wound !== undefined && secondsLeft > wound.until;

/** Seconds a wound has left, or 0. What the pictures show. */
export const secondsOf = (farm: Clock, wound: Wound | undefined): number => (lasts(farm, wound) ? farm.secondsLeft - wound.until : 0);

export const isBleeding = (farm: Clock, enemy: Afflicted): boolean => lasts(farm, enemy.bleeding);
export const isMarked = (farm: Clock, enemy: Afflicted): boolean => lasts(farm, enemy.marked);

/** A wound by `by` for `seconds` from now. */
export const woundFor = ({ secondsLeft }: Clock, by: Slot | null, seconds: number): Wound => ({ by, until: secondsLeft - seconds });

/** What a hit by `slot` does to this enemy, as a share. Whoever marked it gains nothing by it, and neither do turrets. */
export function markShare(farm: Clock, enemy: Afflicted, slot: Slot | null): number {
  if (slot === null || !lasts(farm, enemy.marked) || enemy.marked.by === slot) return 1;
  return enemy.marked.by === null ? BLUEPRINT_EFFECTS.watchmanShare : BLUEPRINT_EFFECTS.markerShare;
}

/** Marks an enemy for `seconds`. Said only if it was not marked, so a stream of seeds stays quiet. */
export function tagged<T extends Wounded>(farm: Clock, kind: EnemyKind, enemy: T, by: Slot | null, seconds: number): Left<T> {
  const { id, x, z } = enemy;
  const events: GameEvent[] = isMarked(farm, enemy) ? [] : [{ type: "tagged", enemy: kind, id, by, seconds, x, z }];
  return { enemy: { ...enemy, marked: woundFor(farm, by, seconds) }, events };
}

/** Starts the bleeding, or starts it again: a second barb does not make it bleed faster. */
function barbed<T extends Wounded>(farm: Clock, kind: EnemyKind, enemy: T, by: Slot | null): Left<T> {
  const { id, x, z } = enemy;
  const { seconds } = BLUEPRINT_EFFECTS.barbedBleed;
  const events: GameEvent[] = isBleeding(farm, enemy) ? [] : [{ type: "bleeding", enemy: kind, id, seconds, x, z }];
  return { enemy: { ...enemy, bleeding: woundFor(farm, by, seconds) }, events };
}

/** What this gun leaves on an enemy that lived through its hit. */
export function afflict<T extends Wounded>(farm: Clock, kind: EnemyKind, enemy: T, gun: Gun, slot: Slot | null): Left<T> {
  const bled = gun.bleeds ? barbed(farm, kind, enemy, slot) : { enemy, events: [] };
  const marked = gun.marks ? tagged(farm, kind, bled.enemy, slot, BLUEPRINT_EFFECTS.markerSeconds) : { enemy: bled.enemy, events: [] };
  return { enemy: marked.enemy, events: [...bled.events, ...marked.events] };
}
