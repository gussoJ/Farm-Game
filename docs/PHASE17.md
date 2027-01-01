# Phase 17: defenses without a cap

Built on phase 5 (its `built` counter, its firsts and the unlock table) and on phase 4's turret, sprinklers, walls and shop. It is built fourth, after phase 16 and before phase 8 (the order is in `docs/ROADMAP.md`). Its parts come from the owner's words of 2026-12-21 (`docs/handoff/playtest-2026-12-21.md`): different turrets, no cap, the next one dearer, and defenses that hold a night alone at about round 20. The kinds are ones `docs/DIRECTION.md` (section 24) and `docs/LONGTERM.md` (section 8) already name. Numbers are starting values in `shared/tuning.ts`. A first local run on phase 4's rules was made for this plan; what it did not cover is marked as a guess.

**The test for this phase:** a pair that wants one more turret, sprinkler or wall is never told no, can say what each kind of turret is for, and at about round 20 can stand by the well through an ordinary night and watch the farm hold, which it could not do before round 18.

## 1. Measure first

No price is final until this is done on the build that will go live. A new script under `tools/` builds a round 21 farm with all land, 80 crops, 200 walls, 300 thornbushes and 20, 40 or 80 turrets, and plays a full ordinary night on eight seeds with both players idle (`run` in `shared/testWorld.ts` already steps a farm nobody acts on).

| What | Tool | First local run, 80 scarecrow turrets | Budget |
|---|---|---|---|
| Server tick | time around `stepWorld`, in node and in `wrangler dev`; on Cloudflare, ticks the loop had to catch up (`MOST_CATCH_UP` in `server/src/farm.ts`), read with `wrangler tail` | mean 0.2 ms, 95th 0.9 ms, in node | 95th at most 5 ms locally, a tenth of the 50 ms between ticks (`TICK_HZ` 20); under 1 tick in 100 late on Cloudflare |
| Snapshot | bytes of `encode(diff(...))` each second | mean 11 kB/s, worst second 48 kB; with 300 thornbushes 28 and 105 | no heavier than a farm of today: mean 16 kB/s, worst second 55 kB |
| Frame | draw calls and triangles from the renderer's counters in the end-to-end run, as on 2026-12-21; frame time on the owner's machine | not run | 220 draw calls (`docs/ROADMAP.md`); triangles: below |

* **The server's limits, looked up on 2026-12-26.** Cloudflare's limits page for Durable Objects gives an invocation 30 s of CPU, says each incoming HTTP request or WebSocket message sets it back to 30 s, gives an alarm the same, and lists no lower number for the free plan. The Workers free plan gives the Worker in front 10 ms of CPU for each HTTP request, 100,000 requests a day (incoming WebSocket messages count 20 to 1) and 13,000 GB-s a day (Cloudflare's Workers limits and Durable Objects pricing pages). So a tick of 1 ms is far from any CPU limit. What a tick must fit is its own 50 ms. On Cloudflare the clock only moves after input or output (their page on performance and timers; in local development it runs on), so a tick cannot time itself there. That is why the deployed number is late ticks.
* **Two leaks the run found.** The first is mended in this step; the second was mended in phase 5 (its section 4). `fireTurrets` makes a new object for a turret on every tick it cools down, so `diff` sends the whole turret 20 times a second: about a sixth of the stream with 20 turrets. And `thorns` was in the header, which goes out whole every second: 19 kB/s with 300 bushes. Section 7 has the fix for the first.
* **Triangles are not known.** 1.10 million with all land and 1.51 million with 150 thornbushes (2,700 a bush) were counted on 2026-12-21. No frame time was written down with them, and a headless browser's says little. Until the owner has stood in the farm with 80 turrets, the budget is 2.0 million, a guess.
* **The ceiling** is the largest of 20, 40 and 80 turrets that stays inside all three budgets with the walls and bushes standing. **The rule for prices:** a farm that puts 30,000 money into turrets, always the cheapest next one, must end with no more than the ceiling. A test in `shared/` does that sum from the price table. 30,000 is a guess at what a careful pair earns through round 40 (the simulated careful pair makes about 700 a round on its home plots from round 11). With section 2's prices that farm owns 39. If the ceiling comes out at 20, no price can help, because a set that holds is about eleven turrets (section 5): then the turret gets a lighter model and the step is measured again.

## 2. No caps: what the next one costs

`TECH.turret.limit`, `TECH.sprinkler.limit` and `MAX_WALLS` go. The big can and the quick stove keep their limit of 1; they are not built. What a farm has is counted for each place (phase 18).

* **Things paid in money.** The next one costs `base × 1.15^max(0, owned − free)`, rounded to 5. `owned` is how many of that kind the farm has, standing or in stock. `free` is 1 for the scarecrow turret and the sprinkler, so the second still costs what it costs today, and 0 for the new kinds. This is phase 6's lantern rule (each next one dearer by a factor) with a gentler factor, as one function `nextPrice` in `shared/tech.ts`; the lantern keeps its 1.5.
* The first of each new kind also costs 3 of the material its prey leaves, as a blueprint does (`BLUEPRINTS` ask 2 or 3).

| Owned already | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| Scarecrow turret (`TECH.turret.price` 375) | 375 | 375 | 430 | 495 | 570 | 655 | 755 | 865 | 1000 | 1145 |
| Sprinkler (`TECH.sprinkler.price` 500) | 500 | 500 | 575 | 660 | 760 | 875 | 1005 | 1155 | 1330 | 1530 |
| Mortar turret (400, was 500; first: 3 slime) | 400 | 460 | 530 | 610 | 700 | 805 | 925 | 1065 | 1225 | 1405 |
| Bolt thrower (450, the dearest blueprint; first: 3 shell) | 450 | 520 | 595 | 685 | 785 | 905 | 1040 | 1195 | 1375 | 1585 |
| Crow rattle (325, was 275; first: 3 feathers) | 325 | 375 | 430 | 495 | 570 | 655 | 750 | 865 | 995 | 1145 |

* The twentieth scarecrow turret costs 4,640 and the thirtieth 18,775. That, and no refusal, keeps a farm under the ceiling.
* **Walls** stay paid in pumpkins. Since phase 5 one pumpkin makes three walls (the owner, 2026-12-26: "walls are too expensive, make one pumpkin get you a few walls"). That holds while the farm has fewer than 60 pumpkin walls, standing or in stock. From the 61st a pumpkin makes two, from the 121st one, and from the 181st a wall costs two pumpkins. So 60 walls cost 20 pumpkins in all, 120 cost 50, 180 cost 110 and 200 cost 150. It is phase 13's decor rule in shape: a stretch at the old price, then a rise. The price follows what the farm has now, never what it once built, so a wall lost in the night makes the next one cheaper again and nothing is upkeep.
* Shell walls (3 shell) and glue traps (3 slime) keep flat prices. Materials only come from skill, and that limits them already.
* **Thornbushes** have no cap today and cost 5 a seed (`DEFENSES.thornbush.seedPrice`). If step 1 shows 300 of them outside the budget, the pricks get a lighter model first. If that is not enough, the seed takes the wall's rule: 5 for the first 60 standing, 5 more for every further 30, so 300 bushes cost 6,900 and not 1,500.
* **Against what a pair earns.** The average pair of `shared/pairs.test.ts`, run to 24 rounds for this plan (home plots only, nights costing nothing): 2,633 after round 10, 4,868 after 15, 7,170 after 20, about 470 a round from round 11. Land's extra harvest, crops lost at night and materials are not in that sum.

## 3. Four kinds of turret, one job each

| Kind | Sold from | Aims at | One shot | Range | Wait | Cannot |
|---|---|---|---|---|---|---|
| **Scarecrow turret,** as it is (`TURRET`) | bought today | the nearest slug, beetle or spitter | 6 damage, a tenth of it through armor | 7 m | 0.6 s | hit crows, get through armor, reach a spitter that spits from 10 m |
| **Mortar turret** | round 11 | the spot where most ground enemies stand, and only when 3 or more are inside one burst | a level 1 mortar shell (`MORTAR.levels[0]`): 12 damage in 1.8 m, slows 3 s, 0.6 through armor, 0.8 s in the air | 3 to 10 m | 2.8 s | hit one or two alone, anything nearer than 3 m, anything fast (it aims where they stand now), crows |
| **Bolt thrower** | round 14 | only what stops turrets: the nearest beetle or spitter | a level 1 crossbow bolt (`CROSSBOW`): 9 damage, goes on through, and armor does not count (`armored: 1`, as phase 4's slug shot) | 12 m | 1.3 s | aim at slugs or crows |
| **Crow rattle** | round 18 | a crow that has marked a crop within range, however high it is | no damage: the crow is scared as by a hit (`scare` in `shared/hits.ts`), stays away 5 s and comes back at most twice (`CROW.tries`) | 7 m | 5 s | hurt anything, earn feathers, turn two crows at once, turn the Magpie Queen |

* **How the numbers were scaled.** A turret fires half as fast as the weapon it is made from and never staggers. The scarecrow turret already is so: 0.6 s to the Seed Shooter's 0.3, poise 0. So the mortar turret waits 2.8 s (twice 1.4) and the bolt thrower 1.3 s (twice 0.65), each with its weapon's level 1 damage and reach. The rattle has the scarecrow's 7 m and waits `CROW.fleeSeconds`, so one rattle holds off one crow. The "3 or more" and the 3 m are first guesses; section 5's run settles them.
* **Poise is 0 for every kind,** as `TURRET.poise` says and why. Staggers, finishing blows and so materials stay with the players. Turrets still cannot be broken and need no ammunition. No turret's shot is heavy: `isHeavy` in `shared/hits.ts` also asks that a player fired it (`slot !== null`), as the rule for a meal already does, so a turret never breaks off a windup or a spit.
* **In the rules** each kind is a `Gun` and a rule for whom it aims at, in `shared/turrets.ts`. On the farm it is a structure of kind `turret` with a `make`, as a shell wall is a wall with `shell`. So whatever deals with turrets deals with every make: slugs walk round it, a spitter's glob and a beetle's charge stop it for 4 s (`SPITTER.jamSeconds`), and phase 10's saboteur stops it until a player mends it. No make aims at the saboteur.
* **Blueprints.** Watchman and grumpy are held by the scarecrow turrets only, one for all of them, as today. The new kinds hold none; the kinds are the choice (roadmap row 8.9).
* Bought in the shop's farm tab by either player with the farm's money, placed and moved with key 4 by day or at dusk, never at night, as the turret is today. They stand on the farm, so they are shared.

## 4. Which gap each closes, and why then

* **Packs: the mortar turret, round 11.** A night's count reaches its cap of 24 (`NIGHT_MAX_SLUGS`) at round 9. Slugs come in three abreast, 0.9 m apart (`SLUG_SPACING`), so one burst can catch a column. The owner, at round 13, asked for more than the two turrets allowed.
* **What stops turrets: the bolt thrower, round 14.** A beetle has 120 health from round 10 and a scarecrow turret takes 0.6 off it a shot: two minutes. A bolt thrower needs 14 bolts, 18 s, or 9 s from behind (`BEETLE.backDamage`), so where it stands matters. A spitter stops a turret from 10 m (`SPITTER.spitRange`), outside the scarecrow's 7; the thrower reaches 12 and needs 5 bolts.
* **Crows: the crow rattle, round 18.** In the first local run crows took about 7 crops on every ordinary night whatever stood on the ground (five loose and a heist's two), and more than 20 on a raid. The Field star allows 6 of 60. So a farm with under about 80 crops is not held before the rattle is sold. That is what "not before round 18" rests on. It was measured while crows still went for the dearest crop; it is run again with phase 5's crows, which pick at random, before the rattle's round and price are set. A raid stays the pair's fight.
* **The mole** (phase 8, round 9) gets no kind. It asks for scarecrow turrets set inward, by the plots. Two in range take 24 off it each time it comes up, so its 50 health are gone on the third rise and it costs two crops; three in range, one crop. A mortar turret's shell that lands on a mound pushes it up, by phase 8's rule, but the mortar turret does not aim at mounds.
* **The harvester pest** (phase 8, round 18) gets no kind. At 5 m/s it crosses a scarecrow's 14 m in under 3 s: 5 shots, 30 of its 35 health. Slowed in the way in by a glue trap or a thornbush (`SLOWED_SPEED`, 3 s), or caught in the 2 s it needs to take a crop that a turret stands by, it falls to one. Its answer is laid on the ground.
* **Why about 20 and not sooner.** From round 17 an ordinary night no longer grows: count from round 9, crows from 9, speed from 11, slug health from 17 (with the two rounds tech adds, `NIGHT_DAYS_PER_TIER`). The first local run gave the same nights at rounds 17, 19 and 21. After that only the farm grows. Rounds 15, 20 and 25 are elite nights and are never held, so "about round 20" is round 19, 21 or 22.
* **Unlock table:** three rows, rounds 11, 14 and 18. They are shop stock, so the check for too much at once does not count them.

## 5. A night with no player acting

`heldNight(farm, round, seed)` in `shared/` takes a farm and a round, as phase 18 asks. It plans the night as dusk does, stands both players by the well, and steps to dawn without touching them. It reports crops lost, the Field star, health lost and who went down. The night counts as held when it is ordinary, the Field star is earned and nobody went down.

* **The farm:** home, the south paddock and the west woodland, 60 crops, the two scarecrow turrets a pair has by round 10. **Its money for defenses** is what the average pair of section 2 earns from round 11 on: 3,124 by round 17, 4,068 by 19, 5,009 by 21. That land pays for itself and for gear is a guess. The run is made with plain walls and again with walls of 155 health, the most a build gives them (`docs/SKILLS.md`, sections 4 and 5).
* **It buys in this order,** as kinds come on sale: mortar, scarecrow, bolt, scarecrow, bolt, scarecrow, three rattles, mortar, scarecrow. That is 5 scarecrow turrets, 1 mortar turret and 2 bolt throwers at round 17, three rattles more at round 19 (eleven turrets, 4,670 in all), and a second mortar turret at round 21.
* **Where they stand:** turrets 3 to 6 m inside tonight's ways in, three walls in each way in, rattles spread among the planted plots, so that as many crops as can lie inside a rattle's 7 m (crows pick any crop since phase 5). The pair is taken to move them at dusk, when the forecast names the ways in.
* **Target, on ten seeds of ordinary nights:** held on none at round 17 and on at least 4 at round 21. Swarm and siege nights are two in five; hunts and raids may stay the pair's.
* **What the first local run says** (scarecrow turrets only, players kept unhurt): 4 to 6 at the ways in brought five swarm and siege nights in six down to about the crows' 7 crops. Pincer and hunt nights still lost 13 to 17 crops with 6 turrets and 7 to 13 with 14, and bold slugs took thousands of health off the standing players. Scattered round the plots, 20 turrets did on those nights about what 6 did at the ways in. Where turrets stand counts for more than how many. That run was on phase 4's rules. Phase 21 is built first: more slugs hunt the players, a hit hurts more and a crop is eaten in 5 s. Every number in this section is run again on phase 21's build before a price is set.
* **What may move to hit the target, in this order:** the round a late kind is first sold, the base prices and the factor 1.15, then the new kinds' own numbers, then, for rounds 17 and later only, phase 21's bold share and `FINAL_BOLD.perDay`. Never the size of a night, a pest's health or the scarecrow turret. After any change the play script's two pairs are run with the turrets a pair owns at rounds 12 and 20, and must stay inside the crops-lost band of `docs/PHASE1.md` section 5 and the health and someone-down band of `docs/PHASE21.md` section 1.
* **Not known:** whether two players can move eleven turrets in the 45 s of dusk (`DUSK_SECONDS`). If they cannot, the run is made with turrets that never move, and the target is reached by price alone.
* The run is made again when phase 8's mole and harvester pest are in the night's plan, and once more before phase 18 puts "held" in the game. Needed from phase 8: a mole that is up and a harvester pest count among the scarecrow turret's targets.

## 6. What the player sees

* **The shop's farm tab:** one row for each kind with its picture, how many the farm has and what the next one costs ("Scarecrow turret. You have 2. The next: 430."). No row ever says sold out. A price that cannot be paid is quiet, and the morning's line names the next thing within reach, as now.
* A kind not yet sold is a grey shape. On its first morning the notice board says "New in the shop: the bolt thrower." Its hover card has two lines: what it is for and what it cannot do. Each kind gets an entry in the book (phase 5), with how many were built.
* **Each make reads from across the farm:** the mortar turret is the players' mortar on the scarecrow turret's cog base, the bolt thrower their crossbow on it, the rattle a post with a clapper and feathers. They are put together from kit pieces and from the CC0 turret pack the scarecrow's gun comes from (on this machine: `Base`, `Cannon_3`, `Cannon_6`, `GearCannon_1`, `Gun_2`, `Gun_5`, `Gun_8`). The owner picks from renders. These renders go in the one batch of `docs/PHASE8.md` section 6.
* While one is being placed, its reach shows as a ring on the ground; the mortar turret's has a hole of 3 m. A rattle claps and the crow veers off. Nothing is added to the HUD, and the forecast stays one line.
* **For the owner to try, because it cannot be checked here:** stand in the test farm with 80 turrets at night and watch the frame counter (a switch beside `DEV_START_DAY` builds it); move a full set to two ways in during one dusk; tell the four makes apart at night from the kitchen; hear the rattle and the mortar turret.

## 7. Over the network and in the save

* **No new kind of message.** Buying is `buyTech` with three more ids; placing and picking up are what walls use.
* **A turret's cooldown leaves the wire.** `diff` treats a structure whose only change is its cooldown as unchanged, as `stovesChanged` does for a pot that only got hotter. The client never reads it: it draws shots from `turretShot` and stops from `jammed`.
* **Thornbushes left the header** in phase 5 (its section 4).
* A structure gains `make`, left out for a scarecrow turret. `tech` gains three numbers. Phase 5's `built` and firsts get a key for each make, never a field.
* **Version 9.** It adds the three zeros to `tech`. Old farms keep every turret, sprinkler and wall, and their next one costs what the table says. `rebuild` in `shared/migrate.ts` loses its `MAX_WALLS` test, the only other place the cap was read. The old save is kept as `save-before-version-9`.
* **The client's pools.** `ROOM` in `client/src/scene/structures.ts` gives turrets and sprinklers twice the old limit, and `draw` returns without drawing when a pool is full: the same kind of fault as the owner's round 11. Pools grow by doubling, as `instancesOf` in `garden.ts` now does. A test puts 80 of each make, 120 sprinklers and 200 walls in the scene and counts every one drawn. Step 1 also lists every `CAPACITY` in `client/src/scene` (`shots.ts`, `lobs.ts`, `telegraph.ts`, `enemyBars.ts`, `blobShadows.ts`) with the most a farm at the ceiling can ask of it, and any that can be reached grows by doubling too: 80 scarecrow turrets alone hold about 52 shots in the air, against the 72 of `shots.ts`. The test fires all 80 turrets in one tick and counts 80 shots drawn.
* **Hard to undo:** once farms own thirty turrets a cap cannot come back, so step 1 comes first. The names of the makes stay in every save. Prices can fall at any time and rise only for what is not bought yet.

## 8. Order, each step can go live alone

1. **Measuring:** the script, the three budgets and the ceiling written into `docs/PROGRESS.md`, the turret's leak mended, the pools that grow. Nothing changes for a player.
2. **No caps:** the price rule for scarecrow turrets, sprinklers and walls, version 9, the shop rows.
3. **The mortar turret and the bolt thrower,** and `heldNight` with its first numbers.
4. **The crow rattle,** the tuning to section 5's target, and the price test against the ceiling.

About a day. A second one if the ceiling comes out at 20.

## 9. Not in phase 17

* The rule "held" in the game, its line in the morning and the portal: phase 18. This phase only makes such a night reachable.
* The electric fence, a shield, a drone: what the moon brings home (phase 19). The helicopter: phase 20.
* A kind against the mole, the harvester pest or the saboteur. Each new pest is something the defenses cannot answer alone at first; that is why the home base keeps being levelled up.
* A decoy scarecrow (roadmap row 8.4): it would draw pests with no player involved.
* Levels, damage upgrades or blueprints for the new kinds, and poise on any turret.
* Ammunition, fuel or repairs for anything built. Selling a turret back.
* Lanterns and barrels (phase 6) and decor (phase 13) keep their own prices.
* A building menu or a map of ranges. The shop row, the hover card and the ring are the interface.

It costs about 7 draw calls, two or three parts for each new make on the shared base, and in triangles what step 1 measures.

## 10. Decided while building

Phase 17 was built on 2026-12-30 and 31 by five builders (prices and version 9; the turrets in the rules; measuring; models; the join with the shop, the board and the scene), read by three fresh readers, tuned, and repaired once. What changed against the sections above:

* **The ceiling is 40 turrets** (section 1): 80 need 2.24 million triangles. 30,000 money buys 39, or 40 from the two a pair already has. With 40 turrets, 200 walls and 300 thornbushes on a siege night the game draws 129 times a frame, 164 at most, and 1.86 million triangles at most.
* **Two prices moved, and nothing else:** the mortar turret from 500 to 400, the crow rattle from 275 to 325. A pair now affords a third mortar turret at round 21.
* **The watched night, on forty seeds with plain walls:** held 2 times at round 17, 7 at 18, 8 at 19, 17 at 21 and 17 at 22. So the farm begins to hold at about round 20, as the owner asked. "None at round 17" became "at most one in fifteen": the nights held there are swarms on which few crows came, and no move this plan allows loses them. A raid is never held, and hunts and pincers less than half the time.
* **Where turrets stand counts:** 5 m off the best places loses about half the held nights, and turrets that never move hold none. Two players can move a set at dusk: in a browser a simulated pair set eleven down in the 45 s, and on the next dusk had moved the shooters with 21 s left.
* **An easy fight for a pair that paid for the set.** A pair that fights among all its turrets has someone down on 11.5% of nights at round 12 and about 6% around round 20; `docs/PHASE21.md` asks for about one in three. Most of that was there before: no earlier measurement had put up the two turrets such a pair already owns. No move this plan allows repairs it, so it waits for the owner.
* **Each make is one model,** so its recoil and its clap are moves of the whole. All three have a small lit face at night, which goes out while the turret is stopped.
* **The mortar turret** aims at the enemy with the most others inside one burst, not at a point between them.
* **The rattle** goes by where the picked crop is, and leaves a crow alone that already carries something.
* **New makes push as little as a seed does,** so a turret never throws a slug off its meal or scatters the pack it aims at.
* **What a turret cannot do stays with turrets:** a thornbush and a puffball still leave material and still break off a windup, as before this phase.
* **The shop** shows a kind that is not sold yet as a grey shape with its day. The turrets stand first in the farm tab, the can and the stove last.
* **Sprinklers cast no shadow,** to stay inside the triangles.
* **Older clients:** a client says `knows: 17`; one that says less is spared the rattle's clap and the purchase of a new kind, and sees a new make as a scarecrow turret.
* **The play script** now buys turrets and sets them down (`PLAY_PURSE`, `e2e/play/turrets.ts`), in the order and at the places of the plan's own farm.
* **After the critic** (2027-01-01). A fresh reader who played it says the phase passes half of its own test: buying without a cap is a clear yes; "can stand by the well at about round 20 and watch the farm hold" is a half. Mended at once: by day the notice board gave last night's forecast as tonight's (older than this phase). What stays, and where it goes:
  * **The kind of night decides.** On sixty seeds at round 21 a swarm always holds (14 of 14), a siege 6 of 10, a hunt 4 of 12, a pincer 3 of 13, a raid never; 27 of 60 in all, against 4 of 60 at round 17. On 7 of the 13 pincers the farm held but slugs put down somebody standing at the well. The plan's last allowed move, fewer slugs that hunt players from round 17 on, is not measured; it would also make the fight still easier. Phase 18 runs this simulation again before it puts "held" in the game and decides it there.
  * **The well is a poor place to watch from:** on 32 of those 60 nights no shooting turret was on the screen. A camera that draws back or goes to the way in under attack is not in any plan: for the owner (`docs/HANDOFF.md`, section 8).
  * **The morning does not say that the farm held by itself.** Phase 18 brings that line ("Held.", or what was missing).
  * **Small, for the next work on the screen:** nothing says that turrets are still in the bag when night falls, or that the mortar turret is waiting for three; at dusk the signs at the ways in can lie over the forecast line; the click that sets a turret down picks it up again; the new makes show their lit face only in front.
