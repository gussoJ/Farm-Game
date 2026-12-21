# Sprint notes: the day (branch `p2-day`, based on `p2-fixes`)

Three jobs, each its own commit, test first. Status is updated at every commit.
This file lives on the branch itself (the tools would not let the agent write outside its own worktree); copy it to the main documents folder when merging.

## 1. Sprinting is free by day. DONE in commit 6bec672.

- Rule: `isCalm(farm)` in shared/movement.ts is true in every phase but "night". While calm, `stepTick` spends no stamina for sprinting, so the bar even refills while running. The dodge costs as before.
- How it is threaded: a fourth, optional argument `calm` (default false) on `stepTick`, `advance` and `stepPlayer`. The server passes `isCalm(world.farm)` in `moveOnce` and `startLate`.
- Client: `prediction.calm(boolean)` and `walker.calm(boolean)`, called every frame in client/src/game.ts right after `walker.wet(...)` with `isCalm(view)`.
- Tests: shared/daySprint.test.ts (rule), client/src/net/daySprint.test.ts (prediction equals server by day and at night). client/src/net/roll.test.ts: its play helper now tells the walkers `calm` every frame as the game does, and the "breath runs out" test runs in a night.
- Decision: "by day" means phase is not "night" (morning, day, dusk). A night whose enemies are all dead still counts as night until dawn; simpler, and it lasts five seconds.
- Not checked: how it feels in a browser. For one snapshot at nightfall the client may still think it is day; the usual correction blends that away.

## 2. Ready for night from anywhere. DONE (see "Finished on 2026-12-19" below for the last pieces and the checks). The rule is in (plan steps 1 to 4, commit "feat: both players ready ends the day"). Steps 6 and 7 are also in (commit "feat: ready for night button and key at the clock"): client/src/ui/readyVote.ts makes a small button inside `#sky` and listens for the N key itself (so client/src/controls.ts is untouched); hooked in client/src/ui/hud.ts with `createReadyVote(options.onReady, options.signal)` and `drawVote(view.phase, self, partner)`; style at the end of client/src/ui/hud.css. Steps 5 and 8 are in too (commit "feat: the bell casts the ready vote at any time of day"): `canRing` is true all day at the well; a full ring sets the ringer's `ready` (it never takes it back) and no longer ends the day alone; the prompt reads "Ring: ready for night"; the hint "The bell rings once the van has gone" is gone from client/src/prompts.ts. shared/fuzz.test.ts: its random players now send `ready: false` by day, or they would vote every day over before cooking. So job 2 is complete in code. NOT RUN when this was written: the long shared/fuzz.test.ts and the whole suite (`npm test`), and `npm run lint` on everything; run them first and fix what they show. The lesson in client/src/ui/lessons.ts still teaches the bell only after the van has left, which is harmless. Not checked: the button was never seen in a browser, so its place, size and whether it takes clicks (the HUD may switch pointer events off) need a look; the tutorial does not mention N yet.

State after that commit: sending `{ type: "ready", ready: true }` by day sets the sender's `ready`; when every player is ready `endIfAllReady` in shared/bell.ts pays the crate if the van had not come, settles the order and ends the day on that tick. Tests in shared/readyVote.test.ts. The bell still works the old way (ends the day alone, only after the van left). No client control sends the vote by day yet.

What exists today (read, not changed):
- shared/bell.ts: `canRing` is true only once the van has left (`vanHasLeft`: phase "day" and `report.orderMet !== null`), the player is alive and within WELL_REACH of WELL. Holding interact sets `farm.bell = { slot, seconds }`; `ring` counts it up in `stepDay`; at BELL_SECONDS (1) it sets `farm.secondsLeft` to 0 and adds the event `bellRung`. `stepClock` in shared/phases.ts then runs `endDay` on the same tick: `sendVanOff` (settles the order once), dusk for DUSK_SECONDS (45), tonight is planned.
- The van: `welcomeVan` (shared/economy.ts) pays for the crate in full, with a tip for a whole order, at the moment the van arrives. It is called only from `stepClock` when the clock passes VAN_ARRIVES (210 of DAY_SECONDS 300), or earlier through `report.vanComes`, which `callVan` in bell.ts sets VAN_EARLY_SECONDS (6) after a whole order is in the crate. So a day that ends before the van came must call `welcomeVan` itself, or the crate is never paid.
- Players already have `ready: boolean` and there is already an action `{ type: "ready", ready }` (shared/actions.ts, parsed in shared/protocol.ts). Today it is accepted only in phase "morning" and starts the day (`startDayIfReady`). `startDayIfReady` and `endNight` clear it. The server (server/src/farm.ts, `remove`) takes a leaving player out of `world.players` and stores them with `ready: false`. With one player the world does not step at all (shared/simulation.ts, "no solo progress").

Plan (reuse `ready`; no new field, no new message):
1. Test first: new file shared/readyVote.test.ts. Cases: one vote does not end the day; both votes end it at once at any time of day, the crate is paid (`money` grows by the dish price when the van had not come yet), `report.orderMet` is set, event `vanLeft`, phase "dusk", both `ready` false again; no double pay when the van already came; a vote can be taken back; applying player 0's action twice never sets player 1's `ready` (and `parseClientMessage` drops extra fields such as `slot`); with one player left nothing ends; in "night" and "dusk" the action is ignored and even forced `ready: true` on both does not change the phase.
2. shared/actions.ts, case "ready": accept in "morning" or "day" (`phase === "morning" || phase === "day"`).
3. shared/bell.ts: add to `stepDay`, after `ring`, a function: if phase is "day" and every player is ready, then `const paid = vanIsHere(farm) ? world : welcomeVan(world)` (also set `report.vanComes` to the current second for the report), then `sendVanOff(paid)`, then `secondsLeft: 0`. The clock ends the day on the same tick.
4. shared/phases.ts `endDay`: add `ready: false` to the players it maps.
5. The bell casts the vote: `canRing` becomes `farm.phase === "day" && player.hp > 0 && distance(player, WELL) <= WELL_REACH` (any time of day). `ring` at BELL_SECONDS no longer sets `secondsLeft`; it sets that player's `ready` to true, clears `farm.bell`, keeps the `bellRung` event (the sound). Update shared/bell.test.ts: "held for a second... starts dusk" becomes "marks its ringer ready and does not end the day alone"; add "rung while the partner is ready starts dusk"; "does nothing while the van is still to come" becomes "works at any time of day".
6. Client key: in client/src/controls.ts add a key (KeyN is free; used keys are WASD, Shift, Space, E, Q, F, 1 to 4) that sends `{ type: "ready", ready: !self.ready }` in phase "day". client/src/game.ts already has `onReady: (ready) => client.send({ type: "ready", ready })`.
7. Client button: new file client/src/ui/readyVote.ts. It makes a small button inside `#sky` (client/index.html line 144, the clock is `#clock`) and returns a draw function `(phase, self, partner)`: hidden unless phase is "day"; text "Ready for night (N)" or "Not ready yet"; two small marks, one per player, lit when that player is ready. Hook in client/src/ui/hud.ts next to `const drawSky = createSky();` (line 250) and call it next to `drawSky(view.day, view.phase, secondsLeft)` (line 295). Styles go at the end of client/src/ui/hud.css. Another agent is rebuilding client/src/ui, so touch nothing else there.
8. Texts: client/src/prompts.ts line 61 "Ring for the evening" should read "Ring: ready for night"; client/src/ui/lessons.ts line 106 shows the bell lesson only after the van has left, which is still fine.
- Decisions: the vote reuses `ready`; the bell only ever sets the vote (taking it back is the key or the button); a rejoining player has not voted; alone, time stands still as before, so nothing can end.

### Finished on 2026-12-19 (the last pieces of job 2, and the review's problems)

Branch `p2-day`, one commit each, on top of f790cf3:
- 4522761: the bell lesson (client/src/ui/lessons.ts) now teaches the vote: key N, "Ready for night. Or ring the bell", standing at the well. Still shown only once the van has left (nothing is left to wait for then), and no longer to a player who has already voted. The prompt at the bell already read "Ring: ready for night" at any time of day (405afa7). Known small nag: the lesson counts as learned only when a bell is rung, so a player who only ever presses N sees it again the next day after the van leaves.
- d162049: the ready button. It already took clicks (`#hud button` and `#ready-vote` set `pointer-events: auto`), and a click cannot reach the game, because the game listens for `pointerdown` on the canvas only. What was wrong: the button kept focus after a click, so the next Space pressed it again (and changed the vote back) instead of rolling. It now uses `onGameClick` from hotbar.ts, as the hotbar and the bench do, which gives the focus back. It also takes no click while the news sign covers the clock and it is invisible.
- 8de5561: review problem 1. A weapon change within one tick of the player's own shot is held back in client/src/controls.ts (`toolDue`) and sent on the first frame after that tick, so the server still fires the shot that was shown. A trigger held through the change is sent only after the new tool, or the server would let go of it. Two tests in client/src/controls.test.ts.
- 35f10cd: review problem 2. `controls.resend()` presses E again when it is still held, so a revive or a chop goes on after a reconnect. Test in client/src/controls.test.ts.
- e2251a5: review problem 3. `createNightEars` in client/src/audio/night.ts remembers the last night seen. A frame without a connection changes nothing, so a spit, charge or crow call is not heard a second time when the connection comes back. The first frame after joining a night under way is quiet too. `audio.leave()` forgets it. Test in client/src/audio/night.test.ts.
- Review problem 4 (no test that leaving a farm at night clears the phase 2 parts of the scene): SKIPPED. A unit test needs the whole WebGL scene, and the e2e step belongs to e2e/, whose ports are not this branch's. It is still open.

Checks at e2251a5: `npm run typecheck` clean, `npx eslint . --max-warnings 0` clean, `npx vitest run --maxWorkers=2` 106 files and 1165 tests passed (the long shared/fuzz.test.ts included). Not checked: anything in a browser. The ready button's place, size and look under the clock have never been seen, and neither has the lesson sign with N.

## 3. The first days table and tuning. TABLE "BEFORE" WRITTEN; NO NUMBER CHANGED YET.

Numbers read in shared/tuning.ts and shared/state.ts (`newFarm`): DAY_SECONDS 300, VAN_ARRIVES 210, VAN_EARLY_SECONDS 6, DUSK_SECONDS 45, NIGHT_SECONDS 180. Start: 12 carrot seeds (START_SEEDS), 4 carrots in store (START_CARROTS), 6 carrots planted one watering from ripe (START_PLANTED, `grown` = days - 1), 30 money, 50 carrot tops. Carrot: 2 watered days, seed price 2. Soup: 2 carrots, pays 20, tip 20 percent for a whole order. CHOP_SECONDS 3, COOK_SECONDS 12, can 10 pours and each pour waters two tiles. The order (`orderFor` in shared/economy.ts) is one dish on days 1 to 3, and only soup can be ordered before day 5, so days 1 to 3 each ask for exactly one soup. FREE_SEEDS tops carrot seeds up to 4 each morning.

The times below are worked out from those numbers with walking guessed at 5 to 10 seconds per trip. They were NOT measured with the simulated players; do that if there is time (client/src/bot.ts and the bot tests).

Day 1 as it is now (two new players, 300 seconds):

| Time | What there is to decide or do |
| --- | --- |
| 0:00 to 0:20 | One waters the 6 planted carrots (3 pours). The other takes 2 carrots to the board, chops (3 s) and puts the soup on (12 s). |
| 0:20 to 0:50 | Plant the 12 seeds and water them (6 pours, the can lasts). The soup is done at about 0:25 and goes in the crate. That is the whole order. |
| 0:50 to 1:00 | The van comes 6 seconds after the order is whole, pays 20 and a tip of 4, and leaves. Money 54. Up to 27 more carrot seeds can be bought, planted and watered (one refill): about 60 more seconds for two players if they think of it. |
| 1:00 to 2:00 | Buying, planting and watering those seeds, if they do. A second soup from the 2 carrots left earns nothing: the van is gone. |
| 2:00 to 5:00 | NOTHING. About 180 seconds with nothing to decide or do. Before this branch the bell could end it, but only once a player found the bell. |

Day 2 as it is now (300 seconds):

| Time | What there is to decide or do |
| --- | --- |
| 0:00 to 0:30 | Harvest the 6 ripe carrots (8 in store with the 2 left). Water what was planted on day 1 (12 to 39 tiles, one or two refills). |
| 0:30 to 1:00 | Cook the one soup of the order, crate it, the van comes 6 seconds later and leaves. Plant the 4 free seeds and any bought. |
| 1:00 to 1:30 | Spend the money (seeds or the first craft at the workbench). |
| 1:30 to 5:00 | NOTHING. About 210 seconds. |

So both first days have a dead stretch of about three minutes, far over the 40 second limit. That is what the owner felt.

What already helps on this branch: job 2. Both players press N (or the button at the clock, or ring the bell) and the day ends at once, so the dead stretch is now as short as the players want.

What is LEFT for job 3, in order (numbers in shared/tuning.ts only):
1. Make the day itself shorter, because new players will not know the vote on day 1. Suggested: DAY_SECONDS 300 to 180 and VAN_ARRIVES 210 to 120 (keep the 90 seconds of PAY_FALL_SECONDS before the day ends). Check a late day still fits: days 7 and later order 3 dishes; two stoves, 3 chops of 3 s and 12 s of cooking each is about 60 seconds of kitchen work plus harvest, so 120 seconds to the van is enough for two players. A first day only shorter than the others is NOT possible with numbers alone: `startDayIfReady` in shared/phases.ts uses the one DAY_SECONDS for every day; it would need a small rule change there (for example a table of seconds for the first days in shared/tuning.ts).
2. After any change run the whole suite: many tests use DAY_SECONDS and VAN_ARRIVES by name, some may hold fixed seconds (shared/bell.test.ts uses `DAY_SECONDS - VAN_ARRIVES - 5`, client/src/ui/sky.test.ts and the bot tests may assume 300).
3. Give day 1 more to do rather than less time: START_PLANTED 6 to 8 does not add a decision. A better number change is START_CARROTS 4 to 2 with the 6 planted carrots ripe at the start is not possible by numbers (ripeness is `days - 1` in `newFarm`). So prefer step 1.
4. Write the table "after" here, with the same rows, once the numbers are changed.
Do not touch nights, enemies or shared/nights.ts.
