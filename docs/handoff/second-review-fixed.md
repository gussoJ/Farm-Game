# Second review: were the 30 phase 1-2 findings really fixed?

A finding-by-finding check of the fixes on the branch `p2-fixes` at commit aac11c7, highest severity first. Only fixes that are missing, partial, or untested are listed.

## Batch 1: the three high findings, the rules, the net code

### Problem 1 (low): a shot just shown is still lost when the weapon is changed right after it

- Finding it belongs to: `shared/actions.ts`, "Letting go of the trigger just after the client's own trigger fired a held shot can cancel that shot on the server."
- What was fixed: letting go of the mouse. The client now waits one tick after its own shot before it sends `shoot` up (`controls.ts`, `firedAt`), and a test covers it.
- What still goes wrong: changing weapon takes a different path. `pick()` sends `tool` at once, and the server's `tool` action sets `firing: false, tapped: false`. Hold the Seed Shooter, and press 2 within about 50 ms after a seed is shown: the `tool` message reaches the server before its own rhythm fires that seed, so the server never fires it. The player sees a seed (and maybe a hit spark) that did no damage, exactly as in the finding. With a 0.3 s rhythm this is roughly one weapon change in six made while holding fire.
- Smallest fix: in `pick()`, if `performance.now() - firedAt < 1000 / TICK_HZ`, hold the `tool` message back until the next `update` after that tick (the same wait the release already has). Or fix it once on the server as the finding first proposed: on `tool` and on `shoot` up, keep `tapped` when `player.firing && player.cooldown <= 1 / TICK_HZ`, then drop the client-side wait.

Checked and fine: both high queue findings in `shared/movement.ts` (the `after` of every waiting move is now capped in `enqueue`, the line is capped at 16, three tests fail without it); the stale key timestamp in `client/src/game.ts`; the Queen's reward (both findings; a crow cannot be staggered, so the finishing-blow path cannot take her either); the idle spitter; held keys after a reconnect; the message limit and the repeated aim; the patch list sent every tick; `become()` dropping `since` (all callers read, Old Ironback still re-aims for 0.2 s of his turn); the Queen's extra pass after her call; poise drained during a stagger; the corner cut in `startWaiting`; releases missed in a quiet spell (the `tool` message that `resend()` already sends clears `firing` on the server, the new lines cover E and the movement keys); the sprint that jumped with the trigger; the click that never expired; own shots shown while not connected.

## Batch 2: the scene, the sounds, the interface

### Problem 2 (low): E held through a lost connection is still not sent again

- Findings it belongs to: `client/src/game.ts`, "After a reconnect, the re-send of keys that are still held is silently dropped", and `client/src/game.ts`, "When the server goes quiet but the socket stays open, `act` drops everything."
- What was fixed: movement keys and Shift are sent again (`walker.resend`), and E is sent as let go when it is not held.
- What still goes wrong: `controls.resend()` does nothing when E is held. Case 1: hold E to revive the partner, the connection drops and comes back; the server's new player is not reviving, the client sends no new press, and the revive stands still until E is let go and pressed again. Case 2: press and hold E during a quiet spell; the press is dropped by `act`, `interactWanted` is already used up, and when the server is heard again it never learns that E is down.
- Smallest fix: in `controls.resend()`, replace the one-sided line with `if (interactHeld) interactWanted = true; else send({ type: "interact", down: false, tile: null, dish: null });`. The next `update` then sends the press as a held key would. One more line in the existing `controls.test.ts` test covers it.

### Problem 3 (low): spits and charges are heard a second time when the connection comes back

- Finding it belongs to: `client/src/audio/cues.ts`, "the 'spat' sound is booked ... Neither booking is ever cancelled."
- What was fixed: the sounds now come from what the snapshot shows (`charging` and `spat` in `audio/night.ts`), so a spit or charge that was called off is silent. Tested.
- What goes wrong now: `game.ts` calls `audio.setNight(null)` on every frame without a connection, and `setNight` then remembers an empty night. On the first connected frame every glob in the air counts as new and every beetle in a charge counts as just started, so each plays its sound again. The same happens on the first frame after joining a night under way.
- Smallest fix: in `setNight`, when `farm` is null, silence the loops and return without overwriting `night` (`if (!farm) { setLoops(nightLoops([], [], self)); return; }`), and reset `night` only where a new farm is joined.

### Problem 4 (low): nothing tests that leaving a farm at night clears the phase 2 parts

- Finding it belongs to: `client/src/scene/scene.ts`, "`enterTitle` clears slugs, crows, shots, slime and effects, but not the parts new in phase 2."
- The six lines added to `enterTitle` are right (read against each part's `update`; one `brutes.update([], [], 10)` both starts and finishes the fall). But no test would fail if they were removed or if a later part is forgotten the same way.
- Smallest fix: one e2e step in `e2e/screens.test.ts` (leave a farm at night, then check that the scene reports no brutes, lobs or warnings), or move the clearing into a small function over a list of parts that a unit test can call with fakes.

Checked and fine: the booked charge and spit sounds (root cause gone, see problem 3 for the side effect); the spitter understudy (hidden objects are still compiled by `renderer.compile`, same pattern as the slugs); Space after a mouse click in the shop at the crate; Tab in the shop at the crate (the stall's listener is added before the HUD's, so stopping the event there works); puddle and pulp size; the warning clock after a long frame; the safe-roll trail per second; the night track that never stopped; the farm link in a second tab; the old saved default graphics; the lesson skip on a new farm.

