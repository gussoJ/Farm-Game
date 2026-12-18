# Phase 5: the farm remembers

The first part of the long run, on top of phases 1 to 4. It is built first because everything after it reads what it counts. The rest of the earlier phase 5 plan moved, with its numbers: nights to phase 6, pests to 8, machines to 10, elites to 11, events to 12. `docs/ROADMAP.md` has the whole list. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** after any night both players can say how it went, and within five days a pair opens the book unasked and can name the record they are chasing.

## 1. What the farm counts

Fourteen counters, kept in the save from the day this goes live. A day that was not counted never comes back, and these names stay in every save for good. So the list is short, holds only things the rules of phase 4 can already count, and is frozen when step 1 is joined.

| Counter | Counts |
|---|---|
| `beaten`, by pest kind | every pest that died, whoever or whatever did it |
| `skilled`, by pest kind | of those, the ones finished with the boot or killed through a weak point |
| `picked`, by crop and quality | crops harvested |
| `served`, by dish | dishes the van took |
| `elites`, by elite | times beaten |
| `nights` | nights lived through |
| `cleanNights` | nights with the Field star (below) |
| `standingNights` | nights nobody went down |
| `orders` | full orders |
| `earned` | money the van paid, tips included |
| `lost` | crops eaten, carried off or trampled |
| `revives` | times one player helped the other up |
| `perfectDodges` | perfect dodges |
| `threeStarNights` | nights with all three stars (below) |

* The first five are maps by kind. A new pest, crop, dish or elite adds a key, never a save field.
* **Firsts:** one map from a name to the farm day it first happened: each pest beaten, each dish served, each quality picked, each piece of land, each blueprint, each thing built. Later phases add names, never fields. A first can open something, and the phase that adds the thing says which first.
* **Bests**, each with its day: most money from one van, longest streak of full orders, most pests in one night, longest run of clean nights, longest run of three-star nights.
* Old farms: `nights` is the day minus 1. Firsts the save proves (weapons, tech, land, blueprints and gear the farm owns) get the day of the upgrade. Everything else starts at zero.

## 2. Three stars for a night

Shown in the morning above the summary, each with one line saying why it was or was not earned.

* **Field:** at most one crop in ten was lost, rounded down.
* **Standing:** nobody went down.
* **Craft:** at least a third of the night's pests fell to the boot or a weak-point hit. On a night with a task (from phase 6), keeping the task takes this star's place.
* No star is about walls. A wall that was chewed through did its work.
* Pay: two stars put one more find on the farm that morning (phase 3's finds). Three stars also give one material: slime, feathers or shell, whichever the night's pests leave most of. Never money, and never more than that one material, so materials still come from skill, as phase 4 wants.
* To check before it goes live: the play script's average pair (`npm run play`) should earn three stars on about one night in four. If it earns them on more than half, the Craft share goes up.

## 3. The book

One screen with three tabs. It opens from the morning screen, or with E at the **board** that hangs on the end of the kitchen counter, so it adds no obstacle. Opening it at the board stops nobody else.

* **Farm:** the counters as plain sentences ("412 pests beaten, 96 of them with skill"), the bests, last night's stars.
* **Pests:** a page per kind: its picture, its first-meeting line, its weak point, what it leaves, how many were beaten. A page is **finished** at 25 beaten and one with skill.
* **Field and kitchen:** crops with their days, the neighbors they like and the qualities picked; dishes with what they need and pay; the blueprints and gear the farm owns.
* What has not been met is a grey shape without a name. Only the next few show, not the whole list.
* When a best falls, the morning says so in one line. Nothing is added to the HUD.

**The unlock table.** The book's list of entries is one table, `shared/unlocks.ts`: every thing the game can show for the first time, with the earliest farm day it can be met. A test fails if six farm days in a row hold no new entry, up to a last day that each phase raises. It starts at 12 and reaches 60 with phase 12.

## 4. Over the network

* A new **slow part** of the snapshot holds what changes a few times a day. For now that is the book; every later phase puts its state there.
* It is sent whole in the welcome view, so a player who joins or rejoins has the book, and in a snapshot only when it changed. It is never in the header, which goes out whole every second with the clock.
* Budget: the book under 1 KB as JSON, the slow part under 3 KB once every later phase has added to it. A test checks that a tick in which only the clock moved carries no slow part.
* The counters are added up on the server from events the rules already make: a kill, a harvest, a delivery.

## 5. Saves

Version 7. Steps add only fields with empty defaults, filled in on opening the way `withPhase2` does in `shared/migrate.ts`. The old save is kept as before.

If the owner agrees (question 1 in `docs/ROADMAP.md`), the counters of section 1 go into phase 4's save, version 6, before phase 4 goes live, so no day played on phase 4 goes uncounted. They add fields and change no rule. Without a yes, counting starts here.

## 6. Order, each step can go live alone

1. **Counting:** counters, firsts and bests in the save, the slow part, the unlock table and its test. On screen only the line for a fallen best.
2. **Stars:** the three stars in the morning and their pay.
3. **The book:** the three tabs, the grey shapes, the board at the kitchen.

## 7. Not in phase 5

* Goals and contracts (phase 7), trophies on the board (phase 13).
* A research tree or a laboratory. A first opens the thing, and the shop of phase 4 still sells it.
* Kill counts or totals in the HUD.
* More counters "in case". A feature that needs one adds it when it ships.

It costs one draw call (the board) and one screen.
