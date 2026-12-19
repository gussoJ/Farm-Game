# Second review: were the 30 phase 1-2 findings really fixed?

A finding-by-finding check of the fixes on the branch `p2-fixes` at commit aac11c7, highest severity first. Only fixes that are missing, partial, or untested are listed.

## Batch 1: the three high findings, the rules, the net code

### Problem 1 (low): a shot just shown is still lost when the weapon is changed right after it

- Finding it belongs to: `shared/actions.ts`, "Letting go of the trigger just after the client's own trigger fired a held shot can cancel that shot on the server."
- What was fixed: letting go of the mouse. The client now waits one tick after its own shot before it sends `shoot` up (`controls.ts`, `firedAt`), and a test covers it.
- What still goes wrong: changing weapon takes a different path. `pick()` sends `tool` at once, and the server's `tool` action sets `firing: false, tapped: false`. Hold the Seed Shooter, and press 2 within about 50 ms after a seed is shown: the `tool` message reaches the server before its own rhythm fires that seed, so the server never fires it. The player sees a seed (and maybe a hit spark) that did no damage, exactly as in the finding. With a 0.3 s rhythm this is roughly one weapon change in six made while holding fire.
- Smallest fix: in `pick()`, if `performance.now() - firedAt < 1000 / TICK_HZ`, hold the `tool` message back until the next `update` after that tick (the same wait the release already has). Or fix it once on the server as the finding first proposed: on `tool` and on `shoot` up, keep `tapped` when `player.firing && player.cooldown <= 1 / TICK_HZ`, then drop the client-side wait.

Checked and fine: both high queue findings in `shared/movement.ts` (the `after` of every waiting move is now capped in `enqueue`, the line is capped at 16, three tests fail without it); the stale key timestamp in `client/src/game.ts`; the Queen's reward (both findings; a crow cannot be staggered, so the finishing-blow path cannot take her either); the idle spitter; held keys after a reconnect; the message limit and the repeated aim; the patch list sent every tick; `become()` dropping `since` (all callers read, Old Ironback still re-aims for 0.2 s of his turn); the Queen's extra pass after her call; poise drained during a stagger; the corner cut in `startWaiting`; releases missed in a quiet spell (the `tool` message that `resend()` already sends clears `firing` on the server, the new lines cover E and the movement keys); the sprint that jumped with the trigger; the click that never expired; own shots shown while not connected.

