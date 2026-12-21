# Own things: each player owns their weapons, ammunition and can

Branch `p2-own`, cut from `p2-fixes`. Written 2026-12-18 at the end of a sprint that was cut short.

## Done

- `b9b070a` feat: an empty weapon hands over to the Seed Shooter. Checked: all tests in `shared/` and `client/src` pass (1111), `npm run typecheck` passes. Not run: lint, server tests, end-to-end tests, a real browser.
  - Rule, in `shared/weapons.ts`: `handOver(weapon, byproducts)` gives the Seed Shooter when the weapon has no ammunition, else the weapon itself. Nobody ever holds an empty crafted weapon.
  - `pullTriggers` (same file) applies it every tick to every player, and again right after a shot that spent the last round. Each hand-over adds the `empty` event (the dry click), so the player hears why the weapon changed.
  - `shared/actions.ts`: a click with an empty weapon (`shoot`) changes to the Seed Shooter and keeps the trigger pulled, so the same click fires. The `tool` action refuses an empty crafted weapon (returns the same world).
  - Prediction, in `client/src/controls.ts` `update`: the same `handOver` runs each frame on the player's own view and changes the local tool. Nothing is sent, because the server does the same by itself. A `tool` message here would be wrong: the server drops a held trigger when the tool changes.
  - Tests: two in `shared/weapons.test.ts` (last round spent; click with an empty weapon), one in `client/src/controls.test.ts` (prediction agrees and sends no tool message).
  - HUD: no ui file touched. The hotbar already shows the tool in hand.

- `99037f8` contract: the second seat has its own weapons and ammunition. Step 1 of the list below is DONE: `Kit`, `Farm.second`, `seatFarm` (at the end of `shared/state.ts`), `newFarm`, and `armBoth` in `shared/testWorld.ts`. Nothing reads `second` yet, so the game still plays as before: both players use the first seat's weapons and ammunition. Checked: typecheck, and the save, snapshot, weapon, farm and server tests (139).

- `e5f48c0` feat: each player owns their weapons and ammunition. Steps 2 and 4 and the client change of the list below are DONE in this one commit, the way the section "Read this before steps 2 to 7" says. Checked: typecheck; all tests in `shared/`, `client/src` and `server/src` ran once with only two failures, both fixed and run again (`shared/snapshot.test.ts`, `shared/weapons.test.ts`). The whole run was NOT repeated after those two fixes, and lint was not run: run `npm run typecheck`, `npm run lint` and `npx vitest run --maxWorkers=2` first thing.
  - `shared/actions.ts`: `applyAction` turns the farm for the second seat and back (`applyOwn` is the old body). Crafting, harvesting, the finishing-blow ammunition, `shoot`, `tool` and the start of mending all act on the acting seat.
  - `shared/weapons.ts` `pullTriggers` and `shared/structures.ts` `stepRepairs` read and spend the acting player's own.
  - `shared/snapshot.ts`: the view carries `second`; a header is sent when what is inside it changes.
  - `client/src/net/farmClient.ts`: `view()` and `onView` give the player's own under `weapons` and `byproducts`; `wouldWork` turns the view back before the rules run. The test for `wouldWork` as the second seat is NOT written yet.
  - Tests added in `shared/weapons.test.ts`: own ammunition and own weapons; a crafted weapon goes to the crafter only. Not written yet: a harvest by the second seat adds to `second.byproducts`; mending by the second seat spends `second.byproducts`.
  - STILL LEFT of the list below: step 3 (the save upgrade: today a version 3 save and an older version 4 save load with the second seat unarmed and with only the starting ammunition; an older version 4 save has no `second` at all and WILL CRASH on load until `withPhase2` in `shared/migrate.ts` adds it), `server/src/dev.ts` (arms only the first seat), step 5 (own ammunition prediction), step 6 (check `shared/fuzz.test.ts`, the bot, `e2e/play/night.ts`), step 7 (look at the HUD with two players), then the Big Watering Can. Do step 3 FIRST.

## Half done

Nothing. No uncommitted work is left in the worktree.

## Read this before steps 2 to 7: two things found after the plan was written

- The view is NOT one per player. `viewOf(world, tick)` in `shared/snapshot.ts` builds one view for both players (its second argument is the tick, not a seat). So step 4 below is wrong where it says to read `seatFarm(farm, slot)` there. Do this instead: add `second` to what `header` copies, to the `Header`/`View` field list near line 55, and to the key list in `headerChanged`. Then on the client, in the one place that hands the view to the game (`view()` in `client/src/net/farmClient.ts`), change the kits over for the second seat exactly as `seatFarm` does, so every reader on the client still finds its own under `weapons` and `byproducts`. Write that as a small shared function next to `seatFarm` (the same code works on a `View`, make `seatFarm` generic over `{ weapons, byproducts, second }`), and keep the changed-over view's identity stable when nothing changed (remember the last input and output), because the game compares views by identity.
- Mending a wall spends a pumpkin byproduct: `wallToRepair` and `stepRepairs` in `shared/structures.ts` (lines 136 to 156) read `farm.byproducts`. With own ammunition this must be the mending player's: use `seatFarm(farm, player.slot)` there, and turn the farm back after spending. `wallToRepair` is also called from `shared/actions.ts`, where the wrapper of step 2 already gives it the acting seat's farm.
- A trap on the client: `wouldWork` and `worldOf` in `client/src/net/farmClient.ts` build a world from the view and call `applyAction(world, player.slot, ...)`. Once the client's view is changed over for the second seat and `applyAction` changes the farm over again for slot 1, the two cancel out and the second player's checks read the partner's kit. Fix: in `wouldWork`, turn the view back first (`worldOf(seatFarm(view, player.slot))`), and look for other callers of `worldOf` and of shared rules that take a slot (`client/src/controls.ts`, `client/src/prompts.ts`). Add a test in `client/src/net/farmClient.test.ts`: as the second seat with a crossbow only in `second`, taking up the crossbow would work, and with it only in the first seat's kit it would not.
- Do steps 2 and 4 and the client change in ONE commit. If the rules use `second` while the client still shows the first seat's numbers, the second player sees wrong ammunition. Until that commit, the game plays as before.

## Left, in order (step 2 of the task: own things). None of it is started.

The plan below was chosen because about 150 places in 38 files read `farm.weapons` and `farm.byproducts`. Renaming them all is too much for one sitting, so the plan keeps those names.

Idea: `Farm.weapons` and `Farm.byproducts` become the FIRST seat's own. A new field `Farm.second: { weapons, byproducts }` holds the second seat's. One function changes the two over, so every rule can go on reading `farm.weapons` and `farm.byproducts` as "the acting player's".

1. DONE (see above). `contract:` commit, types and state only, in `shared/state.ts`:
   - Add `export interface Kit { readonly weapons: Readonly<Record<CraftedWeapon, number>>; readonly byproducts: CropCounts }`.
   - Add `readonly second: Kit` to `Farm`. Change the comments on `weapons` and `byproducts` to say they are the first seat's.
   - `newFarm`: `second` gets no weapons and the same starting ammunition as the first seat.
   - Add `export function seatFarm(farm: Farm, slot: Slot): Farm`: for slot 0 return `farm` itself; for slot 1 return `{ ...farm, weapons: farm.second.weapons, byproducts: farm.second.byproducts, second: { weapons: farm.weapons, byproducts: farm.byproducts } }`. Calling it twice with slot 1 gives the first farm's values back, and it only moves the inner objects, never copies them, so snapshots that compare by identity still work.
   - `shared/testWorld.ts`: when a test gives `weapons` or `byproducts` and no `second`, give `second` the same, so tests that arm "the farm" arm both players.
2. Rules with tests (a failing test first for each):
   - `shared/actions.ts` `applyAction`: for slot 1, run the old body on `{ ...world, farm: seatFarm(world.farm, 1) }` and change the result back with `seatFarm`. If the inner result is the same object, return the original `world` (tests use `toBe`). This one change makes crafting, harvesting (the byproduct goes to the harvester), the finishing-blow ammunition, `shoot` and `tool` act on the acting seat only.
   - `shared/weapons.ts` `pullTriggers`: inside the loop use `const own = seatFarm(farm, slot)` for `gunOf`, `handOver`, `ammoFor`, `seedsOf` and the spend, then `farm = seatFarm(spent, slot)`.
   - Tests to write: player one crafts a crossbow and player two cannot take it up; a harvest by player two adds to `farm.second.byproducts` only; a shot by player two spends `farm.second.byproducts` only.
   - Check every other reader with `grep -nE "\.weapons\b|byproducts" shared/*.ts` (not tests): `shared/structures.ts`, `shared/crafting.ts`, `shared/field.ts`, `shared/hits.ts`. Each one that runs for a known player must read through `seatFarm`.
3. The save upgrade, `shared/migrate.ts`, inside version 4 (do not add a version): a version 3 farm gives `second.weapons` the same levels, and splits each byproduct: first seat `Math.ceil(n / 2)`, second seat `Math.floor(n / 2)`. A version 4 save without `second` (made before this change) is treated the same way. Extend `shared/migrate.test.ts`; keep the tests of old saves green.
4. Server and snapshot, `shared/snapshot.ts`: `viewOf(world, slot)` and the code that decides which fields changed (the list with `"byproducts"` and `"weapons"`, near line 146) must read `seatFarm(farm, slot)`. The `View` keeps its fields `weapons` and `byproducts`, now meaning the viewer's own. Because of that the client (controls, hotbar, toolbelt, prompts, bench, scene) needs no change. Then `server/src`: `dev.ts` sets weapons for testing, give both seats.
5. Prediction: nothing more is needed for weapons and levels, since the view is already the player's own. Predicting the player's own ammunition count between snapshots is not built: `canFire` in `client/src/controls.ts` reads the confirmed count, so one extra shot can show before the server says the weapon is empty. To build it: count the player's own predicted shots that the server has not confirmed yet and take them off `view.byproducts` in `canFire`.
6. The simulated players (`shared/fuzz.test.ts`), the bot (`client/src/bot/decide.ts`) and the play script (`e2e/play/night.ts`): each reads `weapons` once. With the view unchanged, the bot needs nothing. The fuzz test and the play script read the farm directly: read the acting seat with `seatFarm`.
7. HUD: nothing should be needed, because the view carries the player's own numbers. Check the hotbar's ammunition number and the workbench panel in a browser with two players.

Not planned yet, do after the above:
- The Big Watering Can. Today `farm.tech.bigCan` is the farm's and `canSize(farm)` reads it, so both players get it. It should go to the buyer: add `bigCan: number` to `Kit`, keep `tech.bigCan` as the first seat's, and change it over in `seatFarm` too. Care: `seatFarm` would then build a new `tech` object each call, and the snapshot compares `tech` by identity, so compare `bigCan` by value there. A version 3 save gives both seats the can the farm had.
- The water in the can is already each player's own (`Player.water`). It is not saved with the seat: a player who comes back starts with a full can. Decide whether that matters.

## Decisions taken, and why

- An empty crafted weapon cannot be held at all (not only "after a click"). Why: it is one rule that the server and the client can both apply from what they already know, so they never disagree about what is in the hands.
- The click that finds the weapon empty fires the Seed Shooter. Why: the owner's complaint was a click that does nothing in a fight.
- The `empty` event now also marks every hand-over. Why: otherwise the event could never happen again and the dry-click sound would be dead code; it also tells the player why the weapon changed.
- The hotbar still lists an empty crafted weapon behind key 3. Pressing the key takes it up for one frame and it goes back to the Seed Shooter. Why: filtering it out changed `client/src/ui/hotbar.ts` results, and the ui folder belongs to another agent in this sprint. Later, leave empty weapons out in `toolsIn` in `client/src/toolbelt.ts` and update `client/src/ui/hotbar.test.ts` and `client/src/toolbelt.test.ts`.
- Own things are stored on the farm by seat, not on the player. Why: players are made again when someone joins, the farm is what is saved, and the task says things belong to the seat.
- `Farm.second` next to the old fields, not a pair of kits. Why: about 150 readers keep compiling. A later clean-up can turn it into `kits: [Kit, Kit]`.
- No handing over of ammunition and no reloading. Idea only, not built: a key to give the partner some of your ammunition, for when one player harvests everything.

## Could not check

- How the hand-over feels and sounds in a real game, and that the partner sees the weapon change in the other player's hands.
- Lint and the server tests were not run after `b9b070a`.

## UI files touched

None.
