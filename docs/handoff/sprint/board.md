# Notice board, hover cards, calmer screen (branch `p2-board`, based on `p2-fixes`)

The owner's words: remove the "Quiet now" line; make the order and other icon-only groups readable on hover; keep messages that go away by themselves readable later; put them on a notice board in the game.

## Done (all committed on `p2-board`; typecheck passes; unit tests under client/src pass)

1. `b1e8fe3` Step 1. The text "Quiet now" is not in this code any more. The only line of that kind left was "Quiet for now. More are coming" in `client/src/ui/night.ts` (`nightNews`, kind "lull"). It was never drawn, and it is now removed: `nightNews` returns null in a lull. Test in `client/src/ui/night.test.ts`.
2. `228a7e4` Step 2. Hover cards.
   - The order: `client/src/ui/orderCard.ts`, `createOrderCard`. The card `#order` can take the focus (tabIndex 0). Pointer on it, or focus in it, sets `isPointedAt`, and the card then shows its whole face (dishes with names and ticks, what the van pays, the tip, how long it stays) in its own corner. It folds back when the pointer leaves.
   - The purse: the money line has `data-card` in `client/index.html`; each crop in `client/src/ui/purse.ts` gets `data-card` ("Carrots in store, for cooking and crafting").
   - The general rule is at the end of `client/src/ui/hud.css`: any element with `data-card="words"` shows a small dark green card with a gold line, 200 ms fade. Not at night (a click there must still shoot). In the purse the card sits to the left of the purse, so it never covers the order below it.
3. `077000c` Step 3. Notices. `client/src/ui/notices.ts`: `addNotice` (newest first, last 12), `noticeWhen` ("Day 3, dusk"). Tests in `notices.test.ts`. The list lives in `createHud` in `client/src/ui/hud.ts` (`let notices`), filled in `react` right after `news.show(item)`. A new farm makes a new HUD, so the title screen empties it.
4. `ca21028` Step 4. The panel. `client/src/ui/board.ts` (logic and drawing), `client/src/ui/board.css` (look, imported in `client/src/style.css`), markup `#board` in `client/index.html` (after `#stall`), prompt "E: Read the notice board" in `client/src/prompts.ts` (`explain`, right after the shop line). Wired in `hud.ts`: `createBoard(options.signal)` and `drawBoard(view, self, secondsLeft, notices)` at the end of `update`. Tests in `board.test.ts`.
   - Opens with E while standing within `KITCHEN_REACH` of `BOARD_AT`, with empty hands, not in the morning. Closes with E, Esc, the round close button, walking away, being hit (health lower than a frame ago) or an enemy close by (`isInAFight`). It never opens by itself and does not pause anything.
   - The panel is at the left edge, centred up and down, at most 24rem wide and never past `50vw - 160px`, so the middle stays free.
   - Four parts: "Today's order" on cream paper (the same dish rows as the order card, made by `createOrderLines`, and one sentence from `vanWords`); "Tonight" (`forecastWords`, which asks `waveLine("dusk", view.night)`, the dusk line); "The shop" (`shopWords` for when it is open, then seeds and the upgrades not yet owned in full, with prices); "Notices" (title, when, detail).

5. `fbfa089` Step 5. The order no longer opens by itself near the kitchen: `isOrderOpen` is gone from `client/src/ui/showing.ts`, and `hud.ts` passes only `isTabbed` to the order card. Not looked at; the end-to-end tests in `e2e/` were not run and may expect the whole card at the kitchen.

## Half done

- The spot: `BOARD_AT` in `client/src/ui/board.ts` is `{ x: 12.8, z: -10.8 }`, free ground between the stoves and the crate, more than `KITCHEN_REACH` from both. There is NO object there yet.
- The object: the model "Signpost" exists (in the world model, already used once in `client/src/scene/dressing.ts`: `prop("Signpost", 1.6, 5.4, [0.9, 1.9, 0.6], 0.3)`). Tried once (commit `9373d67`, whose message wrongly says "revert": it ADDS the signpost; the commit after it takes it out again, so the tip has no signpost): `prop("Signpost", 12.8, -11.8, [0.9, 1.9, 0.6])` in `dressing.ts` after the "WaterBarrel" line. It FAILS `client/src/scene/layout.test.ts` ("Signpost off the path"): that spot is on a path. To finish: pick a spot near the kitchen where `distanceToPath` (in `client/src/scene/layout.ts`) is above 0.15 for the prop and its four corners, more than 1.6 m from the stoves and the crate, and clear of `OBSTACLES`; put the prop there; set `BOARD_AT` in `client/src/ui/board.ts` to the same spot; run `npx vitest run --maxWorkers=2 client/src/scene/layout.test.ts client/src/ui/board.test.ts`. It needs no collision.

## Left, in order

1. Look at it in a browser (nothing has been looked at; see "Not checked").
2. Add the Signpost as described above.
3. Step 5 is done (see above); check `e2e/` for tests that expect the whole order card at the kitchen.
4. Stove dials (`client/src/ui/stoveDials.ts`) are icons only and have no hover card yet: set `data-card` on each dial with the dish name and its state.
5. The hotbar belongs to another agent; it has no hover cards from this branch.
6. Run the whole test suite and lint once (only unit tests under client/src and typecheck were run).

## Decisions

- Hover on the order reuses the whole card instead of a new one: it already says everything asked for, and it sits in a corner.
- Tab still opens and closes the whole order card, as before: the game takes the Tab key, so this is the keyboard way.
- Notices keep only what `newsFor` in `client/src/ui/news.ts` makes (van, full order, raise, new weapon). Lessons are not kept, as asked.
- The board cannot be read in the morning (the morning sign covers it) or with a dish in hand (E belongs to the kitchen then).
- "The forecast is pinned up at dusk" is shown while tonight's plan is not known yet.

## Where things are made

- Order lines: `orderLines` in `client/src/ui/order.ts`; drawn by `createOrderLines` in `orderCard.ts`.
- Messages that go away: `newsFor` and `createNews` in `client/src/ui/news.ts`.
- The dusk and wave line: `waveLine` in `client/src/ui/night.ts`.
- Prompts: `promptFor` and `explain` in `client/src/prompts.ts`; drawn by `client/src/ui/promptSign.ts`.

## Not checked

- No browser run, no screenshots: the look of the panel, the hover cards, the place of the purse card, and the board prompt in play are all unseen. Check at 1440x900 and 1280x720: the panel must not cover the middle, the purse card must not leave the screen, the order must fold back when the pointer leaves.
- Whether `pointer-events: auto` on `#order` gets in the way of clicks on the farm by day (the card is only shown by day).
- Lint was not run.
