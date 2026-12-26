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

* **Field:** at most one crop in ten was lost, rounded down.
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
* When a best falls, the morning says so in one line. Nothing is added to the HUD.

**The unlock table.** The book's list of entries is one table, `shared/unlocks.ts`: every thing the game can show for the first time, with the earliest farm day it can be met. A test fails if six farm days in a row hold no new entry, up to a last day that each phase raises. The same test also fails when any three farm days in a row hold more than two new entries (the shop's and the trader's stock are not counted for this), so nothing floods a pair either. Decor is shop stock. Things that arrive together under one name (the three night cards, the tasks of day 20, the day cards, the daily challenges, the four regulars) are one entry, and a rule that only widens (two kinds or two cards on a night) is none. The first days of phases 6 to 15 are spread over days 6 to 60, about one new thing every three days; the calendar is in `docs/ROADMAP.md`. The last day starts at 12, reaches 82 with phase 12 (the trader's last new thing) and ends there. Nothing at home is dated after day 82; what follows is the other places (phases 18 to 20), each with a short table by its own rounds.

* **Opened by a first.** About eight rows are opened by something the pair did, not by the day alone, so that fights and finds feed what arrives: the dig night (first mole beaten), the gold sack (first harvester pest beaten), the nesting night and the trader's stink shell (first nest broken), the workshop sign (first elite beaten), the kitchen sign (first contract kept), the old chest (first piece of land bought), the trader's hard pumpkin seeds (first shell wall built) and the decor in the farm tab (first building stage finished). Each keeps an earliest day as well, which is what the test reads. The lantern, the barrel and the long nights were opened by a first already.

## 4. Over the network

* A new **slow part** of the snapshot is a set of named parts: `book` now, and `goals`, `projects`, `cards`, `decor` and `stock` as later phases add them. Each part is sent alone, and only when its own object changed; `diff()` in `shared/snapshot.ts` already compares by identity.
* Every part is sent in the welcome view, so a player who joins or rejoins has them all. None is ever in the header, which goes out whole every second with the clock.
* The book changes on every kill, harvest and perfect dodge, so it is **not** sent when it changes. It goes out only at phase changes (dawn, dusk) and in the welcome view. The live progress of open goals travels as plain numbers beside it.
* Budget, estimated and not measured: the book about 3 KB as JSON once phase 13 is in (the firsts alone reach about 80 names), every other part under 1 KB.
* Two tests: a tick in which only the clock moved carries no slow part, and a tick with a kill or a harvest carries no book.
* The counters are added up on the server from events the rules already make: a kill, a harvest, a delivery.

## 5. Saves

Version 7. Steps add only fields with empty defaults, filled in on opening the way `withPhase2` does in `shared/migrate.ts`. The old save is kept as before.

Counting starts here. The owner was asked on 2026-12-20 whether the counters might ride in phase 4's save and did not answer, and phase 4 went live without them. So rounds played on phase 4 before this goes live are not counted; an old farm gets what section 1 says it can prove.

## 6. Order, each step can go live alone

1. **Counting:** counters, firsts and bests in the save, the slow part, the unlock table and its test. On screen only the line for a fallen best.
2. **Stars:** the three stars in the morning and their pay.
3. **The book:** the three tabs and the grey shapes, as a page of the notice board.

## 7. Not in phase 5

* Goals and contracts (phase 7), trophies on the notice board (phase 13).
* A research tree or a laboratory. A first opens the thing, and the shop of phase 4 still sells it. The farmer's own skill tree is phase 16, which reads this phase's counters for its points.
* Kill counts or totals in the HUD.
* More counters "in case". A feature that needs one adds it when it ships.

It costs one screen. The notice board is already standing.
