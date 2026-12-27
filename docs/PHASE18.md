# Phase 18: the home base and the portal

Built on phases 5, 17 and 8, and built sixth in the order, right before phase 19 (the order is in `docs/ROADMAP.md`). Its parts come from the owner's words of 2026-12-21 (`docs/handoff/playtest-2026-12-21.md`): the night the defenses win alone, the portal, and one home base that keeps levelling up. The owner answered the five questions in section 4 of that file on 2026-12-26: keep the defaults. Every rule here names the default it rests on. This phase is two days of agent work, and it is the most expensive phase to undo (section 10). Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** the morning after its defenses first win a night alone, a pair can say why the stones woke; it goes through within two rounds; and when it comes home the farm is as it left it, to the last seed.

## 1. A held night

The rule, word for word: *a night is held when it is an ordinary night (no elite), neither player damaged an enemy, nobody went down, and the Field star of phase 5 was earned (at most one crop in ten lost). It can happen from round 15 on.* It rests on default 5.

* **Where it is judged.** At dawn, in the night's report, where phase 5 judges the stars (`endNight` in `shared/phases.ts`). One pure function gives yes or no and the first thing that failed. The client uses the same function for the morning line.
* **"Damaged"** is health a player took off a pest: a shot, a burst, the boot, or something a player set off (phase 6's barrel). Turrets, thornbushes, puffballs, glue and walls are the defenses. Dodging, flipping a beetle and reviving are not damage. The report gets one number for it, `hurtByPlayers`, beside phase 5's count of pests the players killed.
* **"Ordinary"** needs one more number, and that is a decision of this plan. `NIGHT_ENEMIES_PER_CROP` (0.66) cuts a night to the size of the field: with one crop planted, round 20 brings one slug and one crow (checked with `enemiesTonight`). So an ordinary night is also a full one: at least 44 crops stood at dusk, the fewest that bring the 24 slugs and 5 crows of `NIGHT_MAX_SLUGS` and `NIGHT_MAX_CROWS`. Home's four plots hold 48.
* A held night earns the Field and Standing stars and never the Craft star, which needs kills by hand. So it pays one find and no material: materials still come from skill.
* **The book** gets two counters, both maps by place, as phase 5 lets a feature add when it ships: `held` (held nights) and `nightsAt` (nights lived through there; a place's round is that plus 1). The first held night of a place also writes the first `held:<place>`. A first is stamped with the pair's round over all places (`nights` plus 1), which is the home round for every farm that never travelled.
* **The morning line, and how a pair finds out it may try.** Nothing is added to the dusk forecast. The portal's hover card and the notice board carry the rule in one sentence. From round 15 on, and not after an elite night, one line under the stars says "Held." or what was missing: "Not held: you hurt 14 pests." / "6 crops lost, 4 allowed." / "someone went down." / "the field was not full (44 crops)." Trying is not a mode: the pair stops shooting.

| Number | Start | From |
|---|---|---|
| `HELD.fromRound` | 15 | default 5 |
| `HELD.fullField` | 44 | worked out from the three constants above, for each place; not a free number |

## 2. The second half of the tuning

Phase 17 tunes with a night in which no player acts. Before step 1 goes live that simulation is run again with phase 8 in it: moles from round 9, harvester pests from round 18, at most one of the two kinds a night. The idle players stand by the well; if one goes down the night is not held, and that is counted too.

* **The band:** on 20 seeds of the average pair's farm that spent on defenses, no held night before round 18, and a first held night in rounds 18 to 22 on at least 15 seeds. From round 20 about one ordinary night in three is held. Both shares are first guesses; the run settles them.
* A mole takes three bites and a harvester pest one crop, and the Field star forgives four crops of 44. So a night with one of them may be held and a night with two moles may not. If the band cannot be met with moles in, mole nights stay nights the pair must fight, and the band is read on the other nights. That fits the frame: each new pest needs the pair at first.
* **What may move,** in this order: the round phase 17's late kinds arrive, their prices, then how many fit inside the fence. Never the rule, and never a pest's health.

## 3. The portal

* **The spot.** The north-west corner of the home farm, behind the workbench: middle at x -14.7, z -11.9, the middle of building square 518 (column 12, row 11). It is a solid box 2 m by 2 m, an obstacle of the new kind `portal` that stops shots and is kept clear like the well (`BUILD_CLEARANCE` 1).
* **Checked** with the real functions of `shared/world.ts` on phase 4: it is home ground, so every save has it. Nine squares stop being buildable (columns 11 to 13, rows 10 to 12); all nine are buildable today, with no land bought and with all of it. It is 12 m from the nearest soil, 4.1 m from the workbench (slugs need 0.7), 11.4 m from the north way in and 14.5 m from the west one, on no path, and 5.3 m from the north land's sign. The clothes line a meter to its north is a prop, not an obstacle.
* **Old saves.** On opening, whatever stands on those nine squares makes room. A wall goes back into `walls`; a shell wall or a glue trap back into `gadgets`, whole; a turret stays owned and is back in stock, as `tech` already counts it. A thornbush moves to the nearest free square where one may grow and keeps its days and uses. This runs at every opening and does nothing on clear ground. The morning says it once: "The old stones in the corner pushed 2 walls aside. They are in your stock."
* **The look.** A ring of five standing stones from the Ultimate Nature Pack's `Rock_Moss` models (the pack the boulder comes from), stood on end and merged into one model. Closed, it is cold and mossy. Open, a pool of light turns inside it, drawn like the scene's other marks on the ground. The owner picks from three renders. These renders go in the one batch of `docs/PHASE8.md` section 6. No space or sci-fi pack is on the build machine yet; if phase 19 brings one, a gate from it may take the stones' place.
* **When.** It stands, closed, in every home farm from step 1. It opens on the morning after the first held night at home, or with the release that brings the first place if that night came earlier, and never closes. In every other place it stands where that place's definition says and is open from the first morning.

## 4. Going and coming

* **In the morning only, both together** (default 4). The morning screen gets one row, "Spend this round:", with a tick for each open place, like the tick of phase 15. A player's tick starts on the place the pair is in.
* **Agreeing.** The pair travels when both are ready and both ticks name the same other place. Staying needs no agreement: if the ticks differ, the day starts where they are. Either player takes it back by moving the tick or by taking back "ready", until the second "ready" lands.
* **Arriving.** The pair stands at the place's spawn, in that place's own morning, not ready. So a pair can go, look, and come back in one morning. Home while away is safe and still (default 3): a place the pair is not in is never stepped. No clock, no night, no growth, no van.
* **One player connected:** the clock stands still as today, a lone tick does nothing, and nobody travels alone. **A rejoin** gets a welcome that names the place the farm is in; a pair is never in two places. A player who drops in the morning loses tick and "ready", as "ready" is lost today.
* **The test partner** (`?bot=1`) copies its partner's tick as it copies "ready". It shoots at night, so a night with it is never held; tests reach a held night through a local variable, as `DEV_START_DAY` does.
* **The server** simulates one place. In memory the farm stays one flat `Farm`: the place in play joined with what the pair owns everywhere, so no rule changes how it reads the farm. Parked places lie beside it untouched. Travelling is one step inside a tick: park this place, join the other (or make it new), put both players at its spawn, save, and send each a fresh welcome.

## 5. What goes and what stays

Default 2: skills, looks, weapons and boots go with the player; money, land, buildings and crops stay.

* **Goes everywhere, stored once.** Each seat's kit: weapon levels, ammunition, the big can, weapon blueprints, boots and belts, and the skills phase 16 keeps by seat. The farm's own blueprints. The book. Everything learned: kinds of defense, recipes, dishes met. Looks belong to the person and are sent on joining.
* **Stays with its place, stored once for each place.** Round, phase and clock; money; seeds, golden seeds among them; crops and their quality; compost and branches; the three materials; walls and gadgets not yet placed; turrets and sprinklers owned; the quick stove; tiles, structures, thornbushes, finds; land; orders, the crate, the stoves, the special order; the streak, the raises and the streak rewards, because each place has its own van; which blueprint the turret, kitchen and field hold; tonight's plan, the report, the pests of a night in play; the random number and the next id.
* **On the player, never saved, so it simply comes along:** the water in the can as full as it is, and phase 8's two mushrooms. Hands are empty in the morning. One field has two owners: `tech.bigCan` is the first seat's can and goes with the kit, and the rest of `tech` is the place's.
* **Nothing in a store crosses the portal.** What comes home is what the pair knows. A crop first picked in any place (the book's `picked`) is sold as seed in every place's shop from the next morning, at twice its own shop's price (`AWAY_SEED_PRICE` 2, a first guess, to be weighed with the simulated pairs once phase 19 has prices). Things learned are built anywhere with that place's money, crops and materials, and phase 17's rising price counts what that place owns. **The limit:** never free, 24 at a time as ever (`MAX_SEEDS_PER_PURCHASE`), and a van orders only its own place's dishes, so away from its place a crop is for building and ammunition, not for income.
* **A new place starts with little:** round 1, morning, `START_MONEY` (30), 12 seeds of its first crop (`START_SEEDS`), nothing planted, no land bought, nothing built, no materials. Its nights follow its own round; a definition may start them higher (`nightsFrom`, home 0).

## 6. The home base level

One number: 1, plus one for each place held, plus one for each building stage finished. It is counted from the book alone: the firsts named `held:<place>` and `stage:<site>:<n>`. So it needs no field, and it is right wherever the pair is. It shows on the notice board ("Home base: level 3. Home: round 23. The moon: round 4.") and on the portal's hover card. The morning says one line when it rises.

Each level is a first, so it pays skill points by phase 16's rule; this phase adds no points of its own. Seven levels also open a thing. A row is given when its level is reached or when the row goes live, whichever is later, and a row that is live never changes.

| Level | Opens | Filled by |
|---|---|---|
| 2 | the space suit as a look at the mirror: four pieces of the character pack in use | this phase, by phase 16's rule for looks |
| 3 | one row of the moon's: the level of a pair that holds home and the moon | 19 |
| 4 | the recipe of the precision weapon | 20 |
| 6 | the hangar's sign, where the helicopter is built as a project | 20, by phase 9's rule |
| 8 | the recipe of a second new gun | 20 |
| 10 | the recipe of a third new gun | 20 |
| 12 | a new kind of defense | 20, or the place after it |

The frame asks for a row at every level. The things that exist by the end of phases 17 to 20, 9 and 10 fill seven; levels 5, 7, 9, 11 and 13 to 19 pay their points and wait for a later place. Which level holds which row is a first guess: with every phase in, a pair that never leaves home is at level 4 about round 30 (held at 20, two stages of the water tower after day 24).

**The calendar.** The unlock table of phase 5 goes on by home rounds, `nightsAt.home` plus 1, and stands still while the pair is away. What it has opened is known in every place. Each place has a short table by its own rounds, and its elites, night strength and prices follow its own round.

## 7. One world becomes one definition

This is the real cost of a second place. Today the world is module constants. Counted on phase 4, 28 modules in `shared/` and 44 in `client/src` read them, on about 80 and 200 lines, the calls of `isOpen` not counted: plots, zones, ways in and the fence in `shared/world.ts`; the well, workbench, kitchen, barn, windmill, compost heap, notice board, land signs, spawn and obstacles in `shared/tuning.ts`; `STOVES`, `startTile` and `newPlayer` in `shared/state.ts`; `HOME_SOLIDS` as the default of seven functions in `shared/movement.ts`; the route cache in `shared/route.ts`, keyed by land alone; and on the client mostly `scene/land.ts`, `scene/layout.ts`, `scene/ground.ts`, `scene/kitchen.ts`, `ui/stall.ts`, `ui/lessons.ts`, `prompts.ts`, `bot/decide.ts` and `audio/cues.ts`.

* `shared/places.ts` holds one **definition** for each place: zones, plots, obstacles, ways in, the well, workbench, kitchen, crate and van lane, notice board, compost heap, portal, spawn, land signs and the start of section 5. Home's definition is today's constants, value for value. Every definition has every station, so no rule asks whether there is a well. The same in every place: the world's size, the building grid, the tile size and the plot of 4 by 3; `TILE_COUNT` becomes the place's plots times 12.
* **What a piece of land gives** is decided by its name today, in `shared/land.ts`, `shared/soil.ts`, `shared/plants.ts`, `shared/kitchen.ts` and `DISH_NEEDS_LAND`, and the yard's half size is `FARM_HALF_SIZE`. So a definition's zone also holds its perks (guard plants a day faster, the luck of far plots, mushroom beds, overgrown tiles, compost at dawn, a board and a stove), and the definition holds the yard's size. The rules ask the zone and never a name. `LandId`, `EntranceId` and `PlotId` become names checked against the place's definition, in `Farm.land`, in `buyLand` and in the saved night. The compiler does not list these lines, because a name is a plain string to it; a search for the four land names does.
* `shared/world.ts` becomes `layoutOf(place)`: the same functions (`tileCenter`, `tileAt`, `isOpen`, `entrancesFor`, `fenceFor`, `isBuildableGround` and the rest), made once for a place and remembered. The module then exports no layout of its own, so the compiler lists every line that must change. The route cache's key gets the place in front.
* The rules reach it through `farm.place`, which nearly every rule already holds. The client builds its scene from `layoutOf(view.place)` and builds it again on a welcome that names another place. No "current place" is kept in a module: two farms can run in one server process, and a rule stays a pure function.
* **The test:** home's fence boxes, ways in, tile middles and buildable squares are the same before and after for all 16 combinations of land, but for the portal's nine squares.

## 8. What the player sees

* The stones in the corner, seen from the workbench. Their hover card says what they wait for, then where they lead. One line the morning they wake: "The stones in the corner are awake."
* The row of ticks on the morning screen, with the partner's tick beside each place. Going through: the pool of light swells, the screen goes white for a moment, and the other place is there. On the notice board: the level, each place's round and whether it was held. Nothing new on the HUD, and the dusk forecast is as it was.

## 9. Over the network and in the save

* **The snapshot.** The welcome view names the place (`place`, beside `tick`). The header and every slow part but `book` and `skills` describe that place and no other; a later phase sorts its part when it adds it. The level and the open places are worked out from `book` on the client, so there is no new part. After travelling each player gets a new welcome, not a difference. A player gets one field, `going` (the place ticked, or none), sent with the players and never saved. One new message, `go`, sent a few times a morning and refused outside the morning or for a place that is not open.
* **Step 1 keeps version 10:** `held`, `nightsAt` and `hurtByPlayers` are filled in on opening, the way `withPhase2` does in `shared/migrate.ts`. **Version 11 is the split,** in step 2. The farm is then stored under these keys:

| Key | Holds |
|---|---|
| `save` | `{ version: 11, seats, here, pair }`: the place the pair is in, and all of section 5's first list (`kits` for both seats, `blueprints`, `book`) |
| `place:home` | the home place: all of section 5's second list, and `place` |
| `place:<id>` | one value for each other place, first written when the pair arrives |
| `save-before-version-11` | the version 10 value of `save`, as it was read |

* A version 10 farm becomes the home place by one table that sorts every field of `Farm` to "pair" or "place". The build fails when a field is missing from it, so a later phase cannot forget to sort its own. The test: split and joined again, every upgraded save of every older version is equal to itself.
* Every save is one `put` of `save` and the place in play; travelling is one `put` of `save` and both places, so a crash never leaves a pair in two places or in none. All places are read at start and kept in memory. From version 12 on, an upgrade copies each key it rewrites to `<key>-before-version-N`.
* **Sizes,** measured on phase 4 as JSON: a new farm 20 KB; a late one with all land sown, 60 walls and 150 thornbushes 34 KB; with phase 17's 80 turrets, 200 walls and 300 thornbushes 57 KB. A place is one such value. The storage's limit for one value and the free plan's rows written each day were not looked up for this plan and are checked before step 2; each save now writes two rows, not one.

## 10. Hard to undo, and what is measured first

* **Which list a thing is on.** Moving money, materials or ammunition to the other list later rewrites every save and takes something from somebody. The owner kept the default of question 2 on 2026-12-26.
* **The held rule and its full field:** a portal that opened cannot close again. **The spot:** things are moved off it once. **The level's count and its rows,** once a farm has them, and the names of the keys and of the firsts.
* **Before step 1:** section 2's simulation. **Before step 2:** the split and join test on real saves of every version, and the two storage limits. **Before step 3:** the server's time for one journey against the 50 ms of a tick, the size of the welcome, the client's time to build a scene again, and its memory after ten journeys.

## 11. Order, each step can go live alone

1. **Held nights.** The rule, the counters, the morning line, the stones standing closed, old things moved off the spot. No other place exists yet, so the stones stay closed; a farm that holds a night now finds them open when phase 19 is live.
2. **The split.** Version 11, the keys, the table, `farm.place`. Nothing a player can see.
3. **Travel, into a bare test place** that only a local build can open: section 7, the ticks, the journey. The test place has one plot at x 0, z 2.1, a well, a workbench, a kitchen, two ways in and one piece of land with one perk, so every kind of thing lies somewhere else than at home.
4. **The level:** the notice board's lines, the table, row 2.

## 12. Not in phase 18

* **The moon** and anything in it: phase 19. This phase needs its definition, its start, its `nightsFrom`, row 3, and a yes or no to "a van orders only its own place's dishes".
* **From other phases, one line each:** phase 16 counts `held:` and `stage:` firsts for points and keeps the space suit out of the free looks; phases 9 and 10 write `stage:<site>:<n>` for each finished stage and put no site on the portal's nine squares; phase 17's simulation takes a farm and a round.
* **A pouch of seeds carried through:** it moves goods between two stored values and makes a journey a chore. **A second portal at home, a map screen, a fast-travel menu:** the morning's row is the interface.
* **Home attacked while the pair is away, time passing there, travel by day or at night, one player going alone:** defaults 3 and 4, and the server simulates one place.
* **Pay for a held night** beyond its two stars. It is the sign that a place is finished, not a way to earn.

It costs two draw calls at home, the stones and their light. A place is drawn in home's stead, never beside it.
