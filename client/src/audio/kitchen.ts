import { type StoveStage, stoveStage } from "../../../shared/kitchen";
import type { Player, Point, Pot } from "../../../shared/state";
import { KITCHEN, PLAYER_SLOTS } from "../../../shared/tuning";
import type { LoopName } from "./sounds";

/** Where each kitchen loop should be heard from right now, or null for silence. */
export function kitchenLoops(
  stoves: readonly (Pot | null)[],
  players: readonly Player[],
): Readonly<Record<LoopName, Point | null>> {
  // Without both players the farm stands still, and a frozen pot must not beep until someone comes back.
  if (players.length < PLAYER_SLOTS.length) return { chop: null, sizzle: null, alarm: null };
  const stoveAt = (...stages: readonly StoveStage[]): Point | null =>
    KITCHEN.stoves.find((_, index) => {
      const pot = stoves[index];
      return pot && stages.includes(stoveStage(pot.seconds));
    }) ?? null;
  return {
    chop: players.some((player) => player.chopping) ? KITCHEN.board : null,
    sizzle: stoveAt("cooking"),
    // A pot that is still there has not burnt yet. The clock here can just run a little ahead of the server's.
    alarm: stoveAt("warning", "burnt"),
  };
}
