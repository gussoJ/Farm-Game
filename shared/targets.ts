import { distance, type Farm, type Player, type Point, type Slot } from "./state";
import { TARGET_FALLOFF, TARGET_SHARED, type TARGETS } from "./tuning";

/** One row of the table in tuning.ts: what each kind of target is worth to one kind of enemy. */
export type TargetRow = (typeof TARGETS)[keyof typeof TARGETS];

/** Something an enemy could go for, and its worth before distance and rivals. */
export interface Option<T> {
  readonly at: Point;
  readonly weight: number;
  readonly what: T;
}

/** Whatever remembers who shot it. */
interface Hunter extends Point {
  readonly foe: Slot | null;
  readonly foeUntil?: number;
}

/** Whether `slot` shot this enemy recently enough to stand higher on its list. */
export function isShotBy({ secondsLeft }: Pick<Farm, "secondsLeft">, { foe, foeUntil }: Hunter, slot: Slot): boolean {
  return foe === slot && foeUntil !== undefined && secondsLeft > foeUntil;
}

/** An option's worth from `from`: less with distance, and less for every rival already nearer to it. */
function worth({ at, weight }: Option<unknown>, from: Point, rivals: readonly Point[]): number {
  if (weight <= 0) return 0;
  const meters = distance(from, at);
  const nearer = rivals.filter((rival) => distance(rival, at) < meters).length;
  return weight / (1 + meters / TARGET_FALLOFF) / (1 + TARGET_SHARED * nearer);
}

/** The option worth most, or nothing if none is worth anything. */
export function choose<T>(from: Point, options: readonly Option<T>[], rivals: readonly Point[]): T | undefined {
  let best: { readonly value: number; readonly what: T } | undefined;
  for (const option of options) {
    const value = worth(option, from, rivals);
    if (value > 0 && (!best || value > best.value)) best = { value, what: option.what };
  }
  return best?.what;
}

/** Every standing player as an option, the one who shot it worth more. */
export function playerOptions(farm: Pick<Farm, "secondsLeft">, row: TargetRow, hunter: Hunter, standing: readonly Player[]): readonly Option<Player>[] {
  return standing.map((player) => ({ at: player, weight: row.player + (isShotBy(farm, hunter, player.slot) ? row.shot : 0), what: player }));
}
