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

5. `fbfa089` Step 5. The order no longer opens by itself near the kitchen: `isOrderOpen` is gone from `client/src/ui/showing.ts`, and `hud.ts` passes only `isTabbed` to the order card. Looked at since; `e2e/` checked (item 7).

6. `ae66c4b` The object. `prop("Signpost", 2.9, -11, [0.9, 1.9, 0.6])` in `client/src/scene/dressing.ts`, beside the path from the well where it meets the kitchen, west of the counter. `BOARD_AT` in `client/src/ui/board.ts` is the same spot. It is more than twice `KITCHEN_REACH` from the cutting board, both stoves and the crate, so no spot reaches the board and a kitchen station at once (one E never both chops and reads). Two tests in `board.test.ts` hold this and that the signpost stands at `BOARD_AT`; `layout.test.ts` passes. (The earlier spot `12.8, -10.8` was within 3.2 m of the second stove.)
7. End-to-end tests: read all of `e2e/`. Nothing there expects the whole order card at the kitchen, the order's words, or "Quiet" (the `quiet` in `e2e/play/notes.ts` is a measure of seconds with no enemy near, not screen text). No walk in them passes within reach of the new board. No change was needed; typecheck covers `e2e/` and passes. The suite was not run (shared ports).
8. `2b56ba3` Stove dials: `cardFor` in `client/src/ui/stoveDials.ts` gives each dial a `data-card`, such as "Carrot Soup is cooking, done in 6 s", "... is done. Take it off before it burns", "... is about to burn. Take it off now", "... burnt. The stove is free again", "This stove is free". The card sits centred under its dial; hidden dials catch no pointer. Test in `stoveDials.test.ts`.
9. `9620050` Two fixes found by looking: the money card slid under the settings button (the gear stands just left of the purse) and lost its first word; the lesson sign over the head covered the dials' words and the dial card. Now `#stoves.shown` is part of the top band in `client/src/ui/frame.ts`, so world signs stay below the dials, and `#right` or `#overhead` rise above their neighbours while one of their cards is hovered (`client/src/ui/hud.css`).
10. `e1d945e` A lint error in `notices.test.ts` (reduce's type).

Checks at `e1d945e`: `npm run typecheck` passes, `npx eslint . --max-warnings 0` passes, `npx vitest run --maxWorkers=2` 104 files, 1156 tests pass.

## Looked at (2026-12-19, Playwright, two players on one farm, 1440x900, zero console errors or warnings)

Pictures: `/private/tmp/claude-501/s/014404636770/scratchpad/board/01-signpost.png` (the farm with the signpost east of the well, beside the vegetable crate) and `/private/tmp/claude-501/s/014404636770/scratchpad/board/03-board.png` (the panel open). Scripts beside them: `look.mjs` (signpost, order hover, board) and `dial.mjs` (stove dial and money cards; it needs a server without `DEV_DAY_SPEED`, or the day is over before the soup is on).

- The prompt "E: Read the notice board" shows at the signpost; E opens the panel, Esc closes it.
- The panel stands at the left edge (384 px wide, 16 px in), readable, in the game's look; the middle stays free. At 1280x720 it is shorter and scrolls (the notices are below the fold).
- The order unfolds in its own corner under the pointer and folds back when the pointer leaves (measured: 36 px to 228 px tall and back).
- The stove dial card and the money card were seen after the fixes, both readable.

## Left, in order

1. A real notice board model. The signpost is a thin post with three small boards; from the game's camera it reads as a signpost, not a board with notices, and the prompt or a lesson over the head covers its boards when you walk up from the south. A board on two posts with a roof and pinned papers, made the way `tools/models/world.mjs` makes the other props, would fix it (then swap the model name in `dressing.ts`).
2. The hotbar belongs to another agent; it has no hover cards from this branch.
3. While the board or the shop is open, the prompt still says "Read the notice board" / "Open the shop" (the shop did this before; left alike).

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

- The crop cards in the purse (the crops row was not on screen in the runs); they share the money card's fix.
- Whether `pointer-events: auto` on `#order` gets in the way of clicks on the farm by day (the card is only shown by day).
- The end-to-end suite (shared ports). Real GPU speed and how it feels to play.
