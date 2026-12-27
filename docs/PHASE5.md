# Phase 5: the farm remembers

The first part of the long run, on top of phases 1 to 4. It is built first because everything after it reads what it counts. The rest of the earlier phase 5 plan moved, with its numbers: nights to phase 6, pests to 8, machines to 10, elites to 11, events to 12. `docs/ROADMAP.md` has the whole list. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** after any night both players can say how it went, and within five days a pair opens the book unasked and can name the record they are chasing.

## 1. What the farm counts

Nineteen counters, kept in the save from the day this goes live. A day that was not counted never comes back, and these names stay in every save for good. So the list is short, holds only things the rules of phase 4 can already count, and is frozen when step 1 is joined.

| Counter | Counts |
|---|---|
| `beaten`, by pest kind | every pest that died, whoever or whatever did it |
| `finished`, by pest kind | of those, the ones finished with the boot |
| `weakHits`, by pest kind | of those, the ones killed through a weak point |
| `picked`, by crop and quality | crops harvested |
| `served`, by dish | dishes the van took |
| `elites`, by elite | times beaten |
| `built`, by structure kind | structures placed, from the `placed` event the rules already make |
| `wrecked`, by structure kind | structures broken, from the `broken` event |
| `nights` | nights lived through |
| `cleanNights` | nights with the Field star (below) |
| `standingNights` | nights nobody went down |
| `orders` | full orders |
| `earned` | money the van paid, tips included |
| `lost` | crops eaten, carried off or trampled |
| `revives` | times one player helped the other up |
| `perfectDodges` | perfect dodges |
| `flipped` | beetles turned over |
| `tipped` | full orders that stood ready when the van came |
| `threeStarNights` | nights with all three stars (below) |

* The first eight are maps by kind. A new pest, crop, dish, elite or structure adds a key, never a save field.
* "With skill" in the book and in the goals of phase 7 means `finished` plus `weakHits`. They are counted apart because phase 7 asks for boot finishes alone.
* The list grew from fourteen to nineteen before it was frozen: `skilled` was split in two, and `flipped`, `tipped`, `built` and `wrecked` were added, because phase 7's goals and the guide's statistics (structures built and destroyed) need them and a day not counted never comes back.
* **Firsts:** one map from a name to the farm day it first happened: each pest beaten, each dish served, each quality picked, each piece of land, each blueprint, each thing built, each goal reached (phase 7 pays a goal when its name is written here). Later phases add names, never fields. A first can open something, and the phase that adds the thing says which first; the book shows it as "opened by".
* **Bests**, each with its day: most money from one van, longest streak of full orders, most pests in one night, longest run of clean nights, longest run of three-star nights, the dearest single crop picked or dish served.
* Old farms: `nights` is the day minus 1. Firsts the save proves (weapons, tech, land, blueprints and gear the farm owns) get the day of the upgrade. Everything else starts at zero.

## 2. Three stars for a night

Shown in the morning above the summary, each with one line saying why it was or was not earned.

* **Field:** at most one crop in ten was lost, rounded down, and at least one crop stood at nightfall. An empty field earns no Field star ("No crop stood at nightfall."), so a pair cannot earn it by planting nothing; such a night is no clean night and ends the runs. Decided at the build, 2026-12-27; the owner can turn it back.
* **Standing:** nobody went down.
* **Craft:** of the pests the players killed, at least a third fell to the boot or a weak-point hit. Pests that a turret, a plant, a barrel or a burst killed are not in the share, and neither are the slugs of a swarm night, which die before they can stagger. That is one more number in the night's report (pests the players killed) and no new counter. A night on which the players killed no pest earns no Craft star. On a night with a task (from phase 6), keeping the task takes this star's place.
* No star is about walls. A wall that was chewed through did its work.
* Pay: two stars put one more find on the farm that morning (phase 3's finds). Three stars also give one material: slime, feathers or shell, whichever the night's pests leave most of. Never money, and never more than that one material, so materials still come from skill, as phase 4 wants.
* To check before it goes live: the play script's average pair (`npm run play`) should earn three stars on about one night in four. If it earns them on more than half, the Craft share goes up.

## 3. The book

One screen with three tabs. It opens from the morning screen, or with E at the **notice board** by the kitchen. That board is not new here: by the owner's decision it stands from the release of phases 1 and 2 and holds today's order in full, tonight's forecast, the shop's wares and the last 12 messages that went away on their own. The book is one more page of that same board, never a second board. Opening it stops nobody else.

* **Farm:** the counters as plain sentences ("412 pests beaten, 96 of them with skill"), the bests, last night's stars.
* **Pests:** a page per kind: its picture, its first-meeting line, its weak point, what it leaves, how many were beaten. A page is **finished** at 25 beaten and one with skill.
* **Field and kitchen:** crops with their days, the neighbors they like and the qualities picked; dishes with what they need and pay; the blueprints and gear the farm owns.
* What has not been met is a grey shape without a name. Only the next few show, not the whole list.
* When a best falls, the morning says so in one line. Nothing is added to the HUD. A best that is a run (nights in a row) is announced only from a run of three (`BEST_NEWS.runFrom` in `shared/tuning.ts`), because every farm's second night would otherwise be a "new best"; the book shows every best, and beside a run best where the run stands now ("Day 6 · now 3").
* The way in: the morning's Book button carries a gold dot when a best was announced or a first of yesterday brings a page to the book, and the line for the fallen best is itself a button that opens the book's Farm tab. The Book button opens the book on the tab that holds the news: Farm for a best, else the tab of yesterday's newest page. The dot is gone once the book was opened that morning. While the book is open over the morning sign, the sign behind it takes no click.

**The unlock table.** The book's list of entries is one table, `shared/unlocks.ts`: every thing the game can show for the first time, with the earliest farm day it can be met. A test fails if six farm days in a row hold no new entry, up to a last day that each phase raises. The same test also fails when any three farm days in a row hold more than two new entries (the shop's and the trader's stock are not counted for this), so nothing floods a pair either. This second check counts only rows added by phase 5 and later. What phases 1 to 4 already bring on days 1 to 12 (pests, dishes, squads, the special order, the two elites) is in the table for the book and for the six-day check, but is not counted for the flood, as shop stock is not. Decor is shop stock. Things that arrive together under one name (the three night cards, the tasks of day 20, the day cards, the daily challenges, the four regulars) are one entry, and a rule that only widens (two kinds or two cards on a night) is none. The first days of phases 6 to 15 are spread over days 6 to 60, about one new thing every three days; the calendar is in `docs/ROADMAP.md`. The last day starts at 12, reaches 82 with phase 12 (the trader's last new thing) and ends there. Nothing at home is dated after day 82; what follows is the other places (phases 18 to 20), each with a short table by its own rounds.

* **Opened by a first.** About eight rows are opened by something the pair did, not by the day alone, so that fights and finds feed what arrives: the dig night (first mole beaten), the gold sack (first harvester pest beaten), the nesting night and the trader's stink shell (first nest broken), the workshop sign (first elite beaten), the kitchen sign (first contract kept), the old chest (first piece of land bought), the trader's hard pumpkin seeds (first shell wall built) and the decor in the farm tab (first building stage finished). Each keeps an earliest day as well, which is what the test reads. The lantern, the barrel and the long nights were opened by a first already.

## 4. Over the network

* A new **slow part** of the snapshot is a set of named parts: `book` now, and `goals`, `projects`, `cards`, `decor` and `stock` as later phases add them. Each part is sent alone, and only when its own object changed; `diff()` in `shared/snapshot.ts` already compares by identity.
* Every part is sent in the welcome view, so a player who joins or rejoins has them all. None is ever in the header, which goes out whole every second with the clock.
* `thorns` leaves the header for a list of its own, sent like structures: one bush when it changes. `finds` leaves the header too. Both were left over from the fix for the vanishing thornbushes (`docs/HANDOFF.md`), and phase 17 measures its snapshot on this.
* The book changes on every kill, harvest and perfect dodge, so it is **not** sent when it changes. It goes out only at phase changes (dawn, dusk) and in the welcome view. The live progress of open goals travels as plain numbers beside it.
* Budget, estimated and not measured: the book about 3 KB as JSON once phase 13 is in (the firsts alone reach about 80 names), every other part under 1 KB.
* Two tests: a tick in which only the clock moved carries no slow part, and a tick with a kill or a harvest carries no book.
* The counters are added up on the server from events the rules already make: a kill, a harvest, a delivery.

## 5. Saves

Version 7. Steps add only fields with empty defaults, filled in on opening the way `withPhase2` does in `shared/migrate.ts`. The old save is kept as before, and only when the version rises (decided at the build, 2026-12-27): a version 7 farm that opening changes would otherwise take the kept version 6 save's place. So a later step that changes version 7 saves in a way that cannot be undone raises the version.

A farm the release cuts in the middle of a night keeps that night: its tally starts with the crops the night had already lost (the old report's eaten and trampled), and a swarm night stays a swarm.

Counting starts here. The owner was asked on 2026-12-20 whether the counters might ride in phase 4's save and did not answer, and phase 4 went live without them. So rounds played on phase 4 before this goes live are not counted; an old farm gets what section 1 says it can prove.

## 6. Order, each step can go live alone

1. **Counting:** counters, firsts and bests in the save, the slow part, the unlock table and its test. On screen only the line for a fallen best.
2. **Stars:** the three stars in the morning and their pay.
3. **The book:** the three tabs and the grey shapes, as a page of the notice board.
4. **A tip each morning, and a quieter field** (section 8).
5. **Four wishes from the play-test** (section 9). They need none of steps 1 to 4 and can be built beside them.

## 7. Not in phase 5

* Goals and contracts (phase 7), trophies on the notice board (phase 13).
* A research tree or a laboratory. A first opens the thing, and the shop of phase 4 still sells it. The farmer's own skill tree is phase 16, which reads this phase's counters for its points.
* Kill counts or totals in the HUD.
* More counters "in case". A feature that needs one adds it when it ships.

It costs one screen. The notice board is already standing.

## 8. A tip each morning, and a quieter field

Added on 2026-12-26 from the owner's words (`docs/handoff/playtest-2026-12-26.md`): "there is a little too much information when planting things and hovering over some specific things so maybe have a tips system at the beginning of each day in the summary screen rather than showing everything every time you plant."

**The test for this step:** a player planting a row reads nothing they have read before, and still knows by day 5 what soil, water and neighbors do, because a morning told them.

* **What is said today, every time.** Pointing at a tile with seeds in hand shows a line (`client/src/ui/tileLine.ts`) with the soil's name and up to four sentences: "Wants tomatoes beside it", "Missed a watering", "Rich soil would make it good", "Same as last time, tires the soil". Hover cards on the shop's wares, the order, the purse and the stove dials carry a sentence or two each (`client/src/ui/does.ts` and the cards' own files). The first step of this work is a list of every such text with its words counted, so nothing is missed.
* **While planting: one short line, and only what can still be acted on now.** The line keeps the soil's name. Advice (a neighbor it wants, richer soil, tired soil) is said in words the first three times a player meets that advice, then becomes a small mark on the line with the words on its hover card. A warning the player can still mend today ("Missed a watering") stays in words. Never more than one sentence at a time: the most pressing wins.
* **Hover cards: one line each,** at most about eight words, saying what the thing does. What a card said beyond that moves to the notice board's page for it, or to a tip.
* **One tip each morning,** on the summary screen among the cream notices under the shop, starting with the word "Tip:" (it stood under the stars in the plan; there it pushed "Yesterday" under the fold on a laptop), in one or two short sentences with the game's own icon beside it. It is chosen from what happened yesterday first (a crop missed its water, a tile was planted with the same crop twice, a crop stood beside nothing it likes, a wall was chewed through, someone went down, ammunition ran dry), and only if yesterday gave nothing, the next tip in a fixed order that the player has not seen. A tip is shown once; when all are seen, the line is gone. Never two. The morning after a night under two stars gives the tip that says what stars pay before any other, because the sign itself says it only once two stars are earned.
* **Read again on the notice board:** a page "Tips" lists every tip this player has seen, newest first, beside phase 5's book. Nothing is lost by closing the morning.
* The first-days lessons (`client/src/ui/lessons.ts`) stay for what must be learned in the moment (the dodge, the bell, cooking). A lesson that only explains farming's finer points (soil, neighbors, compost, rows) becomes a tip.
* **Each player's own, kept in the browser,** as the lessons are: which tips were seen and how often each advice was met. Nothing is saved on the server and nothing travels, so no save version and no message. Settings get one switch, "Tips in the morning", on by default.
* About 20 tips to start, one sentence of plain words each, written for this step and listed in one file so the owner can read and change them all at once.
* **Not in this step:** tips during a fight or over the field by day; a tutorial screen; pop-ups that must be clicked away; advice that depends on what the partner did wrong.
* For the owner to check, because it is a matter of taste: before and after pictures of planting a row and of each hover card, and the list of tips.

## 9. Four wishes from the play-test

Added on 2026-12-26 from the owner's words (`docs/handoff/playtest-2026-12-26.md`). They are in this phase because it is the next one built, it rebuilds what is on screen (section 8) and the notice board (section 3), and its Field star counts what crows take.

* **No red lane for a slug's lunge or leap.** "Get rid of the red indicator for slugs dashing, keep the rest." The lane drawn by `slugWarning` in `client/src/scene/telegraph.ts` goes, for every slug. The slug still rears up before it strikes, so the attack is still seen coming. Every other warning on the ground stays as it is: the beetle's lane and ring, the crow's line and ring, the Queen's marks, the spitter's and the mortar's landing rings. A lesson or first-meeting line that tells a player to watch a slug's red lane is reworded to what is still there to see.
* **Crows pick at random.** "All the birds dive for one plant so change it so that they randomly pick a new one after every dive and when they come in and it has to be random and different from another bird." Today every crow that takes its turn goes for the crop worth most (`mostValuable` in `shared/crows.ts`). New rule: a crow chooses among the tiles that hold a crop, each as likely as the next, with the farm's random number, when it comes in to mark and again after every dive, whatever ended the dive. It never chooses the crop it went for last, and never one another crow has as its target, while another crop is left; with one crop left it may take that one. The Magpie Queen keeps her three marks on the best crops: she is an elite with a pattern of her own. `mostValuable` stays, for phase 8's harvester pest. Tests: over many seeds two crows never hold one target while two crops stand; a crow scared off a crop comes back for another; every crop of a small field gets chosen; the same farm and seed choose the same crop.
* **The notice board is a real board, and bigger.** "Make the bulletin board an actual board and so bigger." It is the prop `Signpost` at `NOTICE_BOARD` today (`client/src/scene/dressing.ts`). A new prop `NoticeBoard` is put together from the CC0 packs' pieces: two posts, a wide plank board at reading height, a small roof, a few pinned papers; about 2.6 m wide and 2.2 m tall against the signpost's 0.9 by 1.9; one merged model, one draw call. It faces the path from the well. Its solid box fits the model. If it no longer fits at its place without standing on a path or in an enemy's way (the layout and route tests say), `NOTICE_BOARD` moves by as little as needed, and whatever an old farm has built on a square it now covers goes back into stock. Pictures by day and at night for the owner.
* **Three walls from one pumpkin.** "Walls are too expensive, make one pumpkin get you a few walls." Crafting a wall costs one pumpkin today and gives one wall (`WALL.cost`). It gives three (`WALL.perPumpkin` 3). Nothing else about a wall changes, and the limit of 60 stays until phase 17 takes it away and makes later walls dearer.
