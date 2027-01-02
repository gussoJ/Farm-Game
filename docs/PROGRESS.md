# Progress

Last updated: 2027-01-01. Current stage: **phase 8 is live** on top of phases 1 to 5, 21, 16 and 17: pests with a point. Next: phase 18, held nights and the stones (`docs/PHASE18.md`), after the week's usage resets on 2027-01-06.

## Done

* Brief saved to `docs/DESIGN.md`.
* `CLAUDE.md`, `docs/PROGRESS.md` and `docs/IDEAS.md` created.
* Step 0 questions answered (see Decisions).
* M0, foundation: built, deployed and playtested. Pull request: https://github.com/gussoJ/Farm-Game/pull/1
  * Live game: https://farm-game-62o.pages.dev (Cloudflare Pages). Game server: https://farm-game-server.fairlead-studios.workers.dev (Worker plus one Durable Object per farm). The live version is phase 21 with its patch, commit 79e2d2f on `phase-21`, save version 7, since 2026-12-30.
  * Playtest, 2026-12-15: steady 60 FPS, ping 45 to 80 ms. Smoothness and rejoining after losing Wi-Fi were not reported either way.

## In progress: M1, core loop

Branch `m1-core-loop`, built on `m0-foundation`.

Built, with tests:

* Rules in `shared/`: day, dusk and night; plant, water, harvest and overnight growth; slugs; Seed Shooter; downing and reviving; both players down ends the night early.
* Server: joining with a saved identity, seats that are remembered, saving at phase changes, every 30 seconds and when the last player leaves.
* Client: lobby with code and invite link, predicted movement, smoothed partner and slugs, `?bot=1` test partner.
* Art: Quaternius models recolored to one palette (`client/src/art/palette.ts`), cel shading, thin outlines, shadows, fog, glow, painted ground, woods, animated farmers and slugs, a mood for each phase.
* Interface: enamel farm signs, a sun and moon clock arc, icons drawn from the game's models, self-hosted Baloo 2 and Figtree.
* Independent code review done, findings fixed.

Still needed before M1 is finished:

* Done in M2: something to hold while planting and watering, and torches for the night lights.
* Playtest by both players on the live site. Not tested by anyone yet: how movement and shooting feel, rejoining after losing Wi-Fi, and frame rate on a laptop with integrated graphics.

Looks or feels cheap, found by studying screenshots (fixed ones removed):

1. Empty hands while planting and watering.
2. Night light has no visible lantern or torch.
3. A downed player slides on their back instead of crawling. The character pack has no crawl animation.
4. No sound at all (M4).
5. No splash, dirt, muzzle flash or damage numbers (M4). Hit slugs flash white and play a death.
6. The farm beyond the field is empty until the kitchen, crates and workbench arrive (M2, M3).
7. All flowers are the same blue.
8. Characters have fine detail that is lost from this height.
9. The seed icon is thin next to the others.
10. The windmill does not turn.

## Art sources

All CC0, from https://quaternius.com. The zips are not in the repo. Unzip them into one folder and run `node tools/models/convert.mjs <folder>` to rebuild `client/public/assets/models` and the icons.

* Used now: ultimatemodularcharacters (Farmer, and the SWAT pistol as the Seed Shooter), ultimatecrops, farmbuildings, ultimatenature, ultimatemonsters (PinkBlob is the slug).
* Chosen for M3: Pigeon from ultimatemonsters, recolored, is the crow.
* Kitchen, dishes, torches and held tools are put together from pieces of those packs. The recipes are in `tools/models/kits.mjs`.
* The van is Ambulance.fbx from publictransport, repainted. For the converter, put it in any `FBX` folder next to the other packs.
* Weakest models so far: the seed bag and the chopped pumpkin.
* The turret and the workbench also use pieces of turretpack (`Base`, `Gun_2`) and survival (`Axe_Small`, `Shovel`).
* `node tools/models/convert.mjs <folder> defense.glb` rebuilds only the named files. `node tools/models/icons.mjs` redraws the icons from the finished models and needs no packs.
* Quaternius's Google Drive refused scripted downloads for about a day ("Quota exceeded"), then worked again for single files.
* **The women's pack is here since 2026-12-27** (ultimatemodularwomen, "Ultimate Modular Women - April 2022", CC0; the owner downloaded it by hand) and was checked against the men's before phase 16 promises anything. The same: 62 bones with the same names in the same order under the same parents, the same 24 clips by name with the same number of keys, the same four parts a character (head, body, legs, feet), the same height (the highest joint at 1.587 m). **Not the same:** the body. The hips sit 11 cm higher, the legs are longer and 2.4 cm closer to the middle on each side, the shoulders 3.5 cm narrower; 45 of the 62 bones rest differently (arms and legs turned about 90 degrees in their own space), so a clip's keys differ and a men's clip cannot move a woman's parts. The women's clips are also written at 24 keys a second where the men's have 30, so each is 1.25 times as long (Run 1.0 s, not 0.8) until it is scaled back. So phase 16's second case holds (`docs/PHASE16.md`, section 4: "If the skeleton differs, the women's clips are converted too and the farmer's file grows"): a woman's body is its own skeleton with its own 24 clips, played at 1.25 times their speed, and its heads, tops and trousers mix among the ten women only, never with a man's. Its characters: Adventurer, Casual, Formal, Medieval, Punk, SciFi, Soldier, Suit, Witch, Worker (Medieval carries a loose sword and SciFi a loose pistol, which are dropped). The heaviest woman put together is about 9,360 triangles, over the 8,660 the plan gives a farmer. Not checked: whether the hand poses of phase 21 and the held weapon sit right on the women's bones; that needs the game's own pictures.

## In progress: M2, cooking economy

Branch `m2-cooking`, built on `m1-core-loop`.

Built and joined, with tests:

* Rules: three crops, three dishes, chopping, stoves, the crate, the van's falling pay, tips, the streak, orders and the seed shop. Farms saved in M1 are upgraded when opened, and the old save is kept under `save-before-version-2`.
* World: open-air kitchen, stoves with fires and rings, food and tools in the farmers' hands, the crate filling up, the van's round, tomatoes and pumpkins, a line around whatever E would use.
* Interface: order card, purse, stove dials, recipe picker, seed shop, morning summary, first-day hints, settings, credits. Leaving a farm stops everything it started.
* Feel: particles, flashes, pops, damage numbers, a short freeze on kills, subtle shake, wind, fireflies. A player's own actions show and sound at once (`client/src/net/early.ts`) instead of after the server's answer.
* Sound: every event, made by code in `client/src/audio/`, no files. To hear each one: `npx vite tools/audio`, then open http://localhost:5180/board.html. Any single sound can be replaced by a file later.
* Quality setting: low has no outlines, glow or cast shadows; medium has no glow.

Still needed before M2 is finished:

* Done: two code reviews and an 11-day play-test by an agent, with the bugs and the confusing first-day moments fixed.
* Left from that play-test, to be done along with M3 and M4: the news sign can cover your own farmer, signs pile up on very small screens, text at 200% does not enlarge the HUD, soup and pie icons are easy to mix up, the slug is too smooth, the order card is big, the barn path and the van's gateway look open but are not, a downed player slides.
* Playtest by both players. Nobody has heard the sounds yet; they were only measured.
* Music for day and night: done in M4.

## In progress: M3, defense

Branch `m3-defense`, built on `m2-cooking`.

Built and joined, with tests:

* Rules: crafting at the workbench, crossbow and mortar with three levels, pumpkin walls, Scarecrow Turret, sprinkler, Big Watering Can, Quick Stove, crows, rolling, pings. Farms saved in M2 are upgraded when opened, and the old save is kept under `save-before-version-3`.
* World: crows, weapons in both hands, flying shots, landing ring and stains, walls with three damage looks, the turret, the build preview, the workbench, ping pins, gates, a slug with eye stalks and a trail, a downed farmer who crawls.
* Interface: four tool slots, recipe cards, farm upgrades in the morning shop, enemies left and arrows to the last ones, pings at the screen edge, roll recovery.
* Sound: 18 new sounds and two loops, made by code like the others.
* A critic's play-test (25 findings) and a code review (8 findings) were done, and nearly all of it is fixed.
* Played in the real game with two players: buying, crafting, building, pinging, rolling, a night with both weapons, slugs chewing through a ring of walls, going down, crawling and being helped up.

Still needed before M3 is finished:

* Playtest by both players.

## In progress: the owner's new direction

On 2026-12-17 the owner played M3, said it was not fun yet, and wrote `docs/DIRECTION.md`. Its five phases replace the rest of M4 and all of M5. On 2026-12-18 the owner added `docs/LONGTERM.md`, a guide for long-term play. `docs/ROADMAP.md` lists every phase, says which phase builds each part of the guide and what is left out, and ends with four questions for the owner. Read both at the start of a session, like the direction. How each phase is built: `docs/PHASE1.md` to `docs/PHASE15.md`.

* **Phases 1 and 2 are live** since 2026-12-19 (`phase-2` at 7abe525), shipped together because a play-test of phase 1 alone said fights were still passive. With them: the fixes of all 30 review findings (`docs/handoff/findings-phases-1-2.json`), spitters readable at night, and from the owner's play-test of 2026-12-18 sprinting free by day, "ready for night" (button at the clock, N key, or the bell at any time of day; both players end the day at once), hover cards on the order, the purse and the stove dials, and a notice board (a signpost west of the kitchen counter) with the order, tonight's forecast, the shop and the last 12 notices. Checks before going live: types, lint, 1177 unit tests, 15 end-to-end tests locally and 15 on the live site, a farm made on live M3 opened on the new version with its day, money, stores and seeds. Pull requests: `phase-1` onto `m3-defense`, `phase-2` onto `phase-1`.
* **The owner's play-test of 2026-12-18** (they played M3): the day is too long with too little to do early, weapons, ammunition and water should belong to each player, "Quiet now" should go, orders and passing messages should be readable again on hover and on a notice board, and sprinting should be easy by day. Their words, the decisions and the three jobs are in `docs/handoff/playtest-2026-12-18.md`. The jobs were started on `p2-own`, `p2-day` and `p2-board` in a last sprint that evening and ship with the first release; how far each got is in `docs/handoff/sprint/`.
* **Phase 3 is live** since 2026-12-19 (`phase-3` at e9c5dbf): soil, quality, neighbors, row harvest, compost, defensive plants, finds, streaks, and **own things** from the owner's play-test (weapons, weapon levels, ammunition, water and the Big Watering Can belong to one player; money, seeds, crops, materials and buildings are shared; live farms upgrade with both seats keeping the farm's weapons and the ammunition split). Also the six problems of the phase 3 reviews and more found after them, phase 3's words moved to hover and a "The fields" part of the notice board. Checks: types, lint, 1303 unit tests, 15 end-to-end tests locally (first run) and 15 on the live site, a farm saved by the live phase 2 version opened as version 5, two days of the play script with no console errors. A critic said "not yet, but close"; its points are the next step in `docs/HANDOFF.md`. Pull request: gussoJ/Farm-Game#7, `phase-3` onto `phase-2`.
* **Phase 3's polish is live** since 2026-12-20 (`phase-3` at 83610ea), from the critic's points: good crops at 3 soil points (as `docs/PHASE3.md` said) paying 40% more, a four-minute day with the van at 2:30, two or three finds and a few tomato seeds on day 1, the compost lesson on day 1 and the bell lesson last, "Dark soil" and "Rich soil would make it good" on the tile line, the thornbush's own build ghost, a van that settled the order never paying again, and the play script's bots composting, planting guards and harvesting rows. Checks: types, lint, 1320 unit tests, 15 end-to-end tests in one run and 15 on the live site, old saves, play runs from day 1 and day 5 with no console errors, a farm made on live phase 3 opened unchanged. A second critic said "not yet": money is capped at the order (the van leaves seconds after the order is full) and nobody has played one farm from day 1 to day 10; both go into phase 4's first step. The same pull request carries it.
* **Phase 4 is live** since 2026-12-21 (`phase-4` at 3f1725c, save version 6): four pieces of land bought at their signs, the barn kitchen and the windmill, blueprints for weapons, turret, kitchen and field, boots and belts, slime, feathers and shell from enemies, glue traps and shell walls, special orders. Weapon blueprints, boots and belts belong to the player who bought them; money, materials, land and the farm's own blueprints are shared. The crate pays for every dish: the van comes at 2:30 or at the ready vote and stays, paying less as time passes. Land costs 600, 1400, 1600 and 2400; blueprints 225 to 450; gear 150 to 250. Checks: types, lint, 1562 unit tests, 15 end-to-end tests locally (first run) and 15 on the live site, live version 3, 4 and 5 saves opening as version 6, at most 172 draw calls and 1.22 million triangles with all land bought, and a farm made on live phase 3 that opened with its day, money, stores and seeds.
  * Its critic (on Sonnet) said "not yet": no play run had bought anything, and the bots earned 280 coins in ten days against 2633 for the simulated pair. That second number came from the bots: their clock ran six times too fast for their cooking, they cooked only the order, and they tried to plant behind the fence. With those three fixed and the day at its real speed a pair had 554 coins by the evening of day 4 (the simulated average has 338), so the prices stayed. A second run, on a day-8 farm given 3500 coins, bought the south paddock and the woodland, two blueprints and two pairs of boots, and played two nights. No console errors in either.
  * Fixed on the way: an enemy pressed against the fence stood there for good instead of walking round to a way in (`shared/route.ts`).
  * **The glitch the owner saw at round 11 is fixed, live since 2026-12-26** (`phase-4` at 240b46e). Past about 53 grown thornbushes the compost heap, the finds and the newest bushes were not drawn, though they were there and worked: everything in the garden was drawn from one batch with room for 320 things. The batch now grows, and the heap and finds are drawn first. Fixed with it, found by the readers: thornbushes can be sown on bought land (they could not be at all), the crate shows every dish (it stopped at twelve), morning finds no longer land inside a bush, a bush on the paddock's open ground grows a day faster as its sign says, and dishes fly into the van where it stands. Checks: types, lint, 1570 unit tests, 15 end-to-end tests in one run and 15 on the live site, two days of the play script, a saved farm with 80 bushes, and a farm made before the deploy that opened after it unchanged. How it went and what is left: step 4f in `docs/HANDOFF.md`.
  * Not good yet: in the real-speed run the order was missed on days 5 to 7 and the pair earned 31 a day (the bots buy only five seeds a day and spent all their money on gear, so probably the bots, but nobody has checked a person's day 5); half of nights 1, 2 and 4 passed with no enemy near; blueprint cards look alike; the barn's doorway is a flat black plane; bought land's scenery casts no shadow; bots are sometimes held back with nothing seen in the way (cause unknown, seen since phase 3); a spitter was seen standing still for 5 s at the east gate, before the fence fix.
* **Phase 5 is live** since 2026-12-27 (`phase-5` at 7370d29, save version 7; pull request https://github.com/gussoJ/Farm-Game/pull/9). The farm remembers:
  * **The book.** Nineteen counters, firsts and bests in the save (`shared/book.ts`, `shared/counting.ts`), counted in one place on the server. It opens from the morning sign and with E at the notice board, with tabs Farm, Pests, Field and kitchen. What has not been met is a grey shape. A best that falls is one gold line on the morning; the Book button carries a dot when the book has news and opens on the tab that holds it.
  * **Three stars for a night:** Field (at most one crop in ten lost), Standing (nobody went down), Craft (a third of the players' kills by boot or weak point). Two stars put one more find on the farm, three add one material.
  * **The unlock table** (`shared/unlocks.ts`, 58 rows) with its two tests: no six farm days without something new up to day 12, and no flood.
  * **A tip each morning** among the shop's notices, read again on the notice board's Tips page, kept in the browser. While planting, one short line; hover cards of at most eight words.
  * **Four wishes of 2026-12-26:** no red lane for a dashing slug; crows pick their plant at random and never the one another crow is on; the notice board is a real board, 2.7 m wide with a roof, and solid; one pumpkin gives three walls.
  * **Old farms:** a version 6 farm opens as version 7 with its nights counted as day minus one and its firsts dated the day of the upgrade. The old save is kept as `save-before-version-7`. Walls and seeds under the new, larger notice board go back into stock. Thornbushes and finds left the snapshot's header, so a tab left open through the release shows them standing still until it is reloaded.
  * **Checks on the released code:** types, lint, 1781 unit tests, 15 end-to-end tests locally and 15 on the live site, build (346 kB of script gzipped), play runs from day 1 (two days) and day 5 (three days) twice each with no console errors, three real version 6 saves made by the phase 4 code opened by the phase 5 server (day 1, day 32 with land and bushes, and one cut in the middle of a night), and a farm made on live phase 4 that opened with its day, money and seeds. Three stars came on 3 of 10 played nights; the plan aims at about one in four.
  * **How it was built:** one workflow of eleven agents (count, stars, book and wishes in parallel after the counting base), then three rounds of repair, each read by fresh readers: a critic who played (nothing sent a pair to the book, no record to chase, the morning did not fit a laptop), three readers of code, screen and release, and two more of the last repair. About 70 commits.
  * **Not good yet:** in a window lower than 1280x720 the shop scrolls as one and its last notice is cut with no fade; choosing an order in a low window makes the slips jump; the book's new page carries no mark and can lie below the fold; on a swarm night the Craft star can hardly be earned; by day at the crate the Farm and Gear shelves' prices are cut at the panel's edge at 1280x720 (older than phase 5, from phase 4); the one-column sign at 640x360 shows almost nothing; no browser but Chromium was looked at, and Firefox shows no fades.
* **Phase 21 is live** since 2026-12-29 (`phase-21` at 78304ec, save version 7 as before; pull request https://github.com/gussoJ/Farm-Game/pull/10). Fights that hit back, from the owner's play to round 12:
  * **Stealing:** a ring fills over a crop that is being taken (a slug needs 5 s, a crow 0.9 s); a hit throws the thief off and it starts over; a thief off the screen has a red arrow at the edge.
  * **Knockback and recoil:** every weapon shoves farther, the mortar scatters a pack, the blunderbuss throws its shooter back 1.5 m. The view shakes with the blunderbuss, a burst, a slam and a hit taken, with a switch in the settings.
  * **Weapons:** all four are seen and heard firing and reloading for exactly their wait. Levels 2 and 3 shoot quicker; level 2 lets its maker pick one of two specials, free.
  * **A stunned pest** tips over with stars, a ring as wide as the kick reaches and "E: Kick"; a boot stands over the nearest one that can still be reached in time.
  * **Danger:** all four moves of the plan are in. More slugs hunt the players from round 5 on; a lunge takes 55 health, so two put a fresh player down.
  * **A fault as old as the enemies, found by the critic and mended:** every pest was drawn facing right, so a beetle's red lane could point away from its charge. They now face, and warn, the way they go. Whoever goes down reads what got them.
  * **Checks on the released code:** types, lint, 2064 unit tests (and one line marked as failing on purpose: the band for health lost), 15 end-to-end tests locally and 15 on the live site, build (355 kB of script gzipped), play runs from days 1, 5 and 8, two real version 7 saves made by phase 5's code (opened before the last repair, which touches no save code), and a farm made on live phase 5 that opened with its day, money and seeds.
  * **How it was built:** the rules first, then what is seen, the hands and the levels side by side, then danger; three fresh readers and a repair; a critic who said no; a second repair in three parts; a second critic who passed two clauses of four and gave the other two a half.
  * **Not good yet** (`docs/PHASE21.md`, section 10, has all of it): health lost is about 83 a night for a pair that keeps moving, against the 100 to 200 of the plan, and most of it falls on pincer nights. Three more points of the critic were mended by the patch below.
  * **The patch of 2026-12-30** (79e2d2f): after the last fall the night waits 2 s, so both players read what got them; a slug hit at its crop flies 2.5 m and lies dazed for about a second; of stunned pests lying together only the nearest that can be kicked has the ring and the boot, and a new pest's card stands in the corner. One builder and a fresh reader; 2087 unit tests, 15 end-to-end tests locally and 15 on the live site, a farm made on the version before opened unchanged. The end-to-end tests failed twice while four builders loaded the Mac and passed once they were held back.
* **Phase 16 went live** on 2027-01-01 (`phase-16` at fbe9fb2, **save version 8**; pull request https://github.com/gussoJ/Farm-Game/pull/11). The farmer, skills and looks:
  * **Skills:** the farm's book pays points (one for each of the first 20 nights, one for a night with three stars, one for each new pest beaten), about 8 on round 5, 16 on round 10 and 29 on round 20. Each player spends them on a tree of their own, from the morning sign's line "Skills" and nowhere else. Four branches (agility, strength, aim, craft), four ranks and four knacks each; a build of many points in one branch gives something and costs something. A point can be taken back for money.
  * **The body shows it:** wider with health, taller with agility.
  * **Looks:** a man or a woman, eight heads each, tops, trousers, colors, and funny things that are free; chosen on the title screen and at a mirror on the notice board's post.
  * **Only from a kill:** the Pink Wobbler, swung as a sword (about one night in twenty), and a small crate with one of eleven silly things to wear (about one night in 33), which only its finder can wear. The morning after names the find and leads its finder to the mirror.
  * **Mended on the way, older than this phase:** the player's own screen corrected almost every dodge by a little; after the server stood still for a moment every later turn answered late.
  * **Checks on the released code:** types, lint, 3095 unit tests (and one line marked as failing on purpose), 15 end-to-end tests locally and 15 on the live site (14 in the first run, all 15 in the second), build (387 kB of script gzipped), a play run of days 8 and 9 with 8 points and no console error, two real version 7 saves made by phase 21's code and opened as version 8 with the old save kept, and a farm made on live phase 21 that opened with its day, money and seeds.
  * **How it was built:** two lines of builders side by side (skills; looks and drops), a join, three fresh readers, one repair, the checks, a critic (four clauses yes, five by half, none no), then a mend for the critic's three points and one for a movement fault the checks had named.
  * **Not good yet** (`docs/PHASE16.md`, section 11): a full morning still scrolls in windows smaller than 1280x720; a pair with the Wobbler goes down on almost half of the late nights; health from skills is small on purpose.
* **The roadmap is checked** (2026-12-26). Phases 5 to 21 are planned: the 24 problems of `docs/handoff/roadmap-review.json` are repaired, the owner's words of 2026-12-21 and 2026-12-26 are in (phases 16 to 21 and `docs/SKILLS.md`), four fresh readers went over all of it and what they found is mended. Nothing in the plans beyond phase 5 has been played or simulated.
* **Phases 5 to 15** were first planned on 2026-12-18. The earlier phase 5 plan was rewritten to blend the guide in: its farm book comes first, as the guide's journal (phase 5); its nights, pests, machines, elites and events are phases 6, 8, 10, 11 and 12; the guide's goals, buildings, decor, seasons and long nights are phases 7, 9, 13, 14 and 15.
* **Waiting for the owner:** the questions in `docs/ROADMAP.md`. Until they are answered, counting starts with phase 5 (save version 7), and phase 14 is not built.
* `CLAUDE.md` names `docs/HANDOFF.md`, `docs/LONGTERM.md` and `docs/ROADMAP.md` since 2026-12-18, added at a handoff the owner asked for. The owner may reword those lines.
* **Where documents are edited:** only on the branch `roadmap`, which the main folder has checked out. Code branches do not edit `docs/`; the documents are merged into a phase's branch when it goes live.
* **Phase 17 went live** on 2027-01-01 (`phase-17` at 5a57741, **save version 9**; pull request https://github.com/gussoJ/Farm-Game/pull/12). Defenses without a cap:
  * **No more "sold out":** scarecrow turrets, sprinklers and walls have no limit. The next one costs a little more each time (walls from the 61st on), so it grows with the farm.
  * **Three new turrets,** each with one job and one weakness: the **mortar turret** (round 11, 400 money) lobs at packs of three or more; the **bolt thrower** (round 14, 450) shoots only the beetles and spitters that stop turrets; the **crow rattle** (round 18, 325) turns crows away and hurts nothing. The first of each also costs 3 of a material.
  * **The farm begins to hold by itself around round 20:** with what an average pair can have bought and both players standing at the well, 2 of 40 ordinary nights hold at round 17 and 17 of 40 at round 21.
  * **Checks on the released code:** types, lint, 3382 unit tests (and three lines marked as failing on purpose), 15 end-to-end tests locally and 15 on the live site, build (392 kB of script gzipped, 4 more than phase 16), play runs of days 1 and 2, 11 to 13 and 19 to 21 with turrets and no console error, 40 turrets on a siege night inside the drawing budget, two real old saves (versions 8 and 7) opened as version 9 with the old save kept, and a farm made on live phase 16 that opened with its day, money and seeds.
  * **How it was built:** five builders, a join, three fresh readers, the tuning, one repair of 23 commits, the checks, and a critic who played it: buying without a cap a clear yes, the farm that holds by itself a half.
  * **Not good yet** (`docs/PHASE17.md`, section 10): a pair that fights among all its turrets around round 20 has an easy night (someone down on about 6% of nights); raids are never held; from the well the turrets are mostly off the screen, and no morning says yet that the farm held by itself (phase 18 brings that line).
* **Phase 8 is live** since 2027-01-01 (`phase-8` at 6697e56, **save version 10**; pull request https://github.com/gussoJ/Farm-Game/pull/13). Pests with a point:
  * **The mole** (from round 9) tunnels under the fence and bites crops and walls inside the farm. Stand on its mound and press E. From round 22 there are dig nights, half of them moles.
  * **The harvester pest** (from round 18) ignores the players, takes the best crop and runs. It comes by a way in that nothing else uses. From round 26 one sometimes carries a gold sack: stop it and it leaves two materials; turrets leave it to the players. One in ten leaves a golden seed, which grows a golden crop.
  * **The bloated slug** (from round 28) walks among the others and bursts: a wall breaks, and so does the pack around it if it is popped in time.
  * **Together:** two different weapons on one pest within a second stun it sooner. Mushrooms go into the pocket, two at most, and G throws one to the partner. One heals 10 health now; it was 25.
  * **Checks on the released code:** types, lint, 3634 unit tests (and one line marked as failing on purpose), 15 end-to-end tests locally and 15 on the live site, build (407 kB of script gzipped), 13 nights of play runs from rounds 1, 9, 18, 26 and 28 with no console error, two real old saves (versions 9 and 8) opened as version 10 with the old save kept, and a farm made on live phase 17 that opened with its day, money and seeds.
  * **How it was built:** `docs/PHASE8.md`, section 11, which also lists what is left.

## Decisions
* 2027-01-01, phase 16's release. The first live run failed one test of 15 (the soup), and the page showed why: the partner had been moved about half a meter after letting go of the keys. Measured: nobody moves after stopping on 28 live walks, on a page slowed six times or not; in a simulation a walk is cut short only when the server itself stands still for more than about 0.3 s, by the time it lost (0.2 m at 0.4 s, up to 1.6 m at 0.7 s), and the code before phase 16's last fix does exactly the same. So it is not new and did not stop the release; it stands under the weak spots in `docs/HANDOFF.md`.
* 2026-12-30, phase 16's repair after three fresh readers (`docs/PHASE16.md`, section 11, has all of it): Tumble load loads only in a perfect dodge; a client says `knows` in `join` and an older one is spared what it cannot name, which every later phase follows; twelve unused clips left the farmer's files; the pace of points is 29 on round 20 until phase 8's pests are in. Phase 17 was built the same day on top of it: the ceiling is 40 turrets (triangles), prices by `nextPrice`, save version 9.
* 2026-12-30, taken at the join of phase 16 (`b16-all`), for the owner to turn back: health from skills was cut so that nights stay dangerous. Grit gives 2 health a step (the plan said 5) and the Tank 2 more (10), so the most is 110 and two lunges still put anyone down; with the plan's numbers a pair with 30 points in agility and strength had someone down on 8% of nights around round 20 (34% without a point), with these on 26%. Last stand opens at 15 points and Shoulder at 11 (they changed places). The body is 3% wider for each point of health, so a Tank looks as wide as planned. `docs/SKILLS.md` has the new numbers; `docs/HANDOFF.md`, section 8, points 13 to 17, has what waits for the owner. The owner allowed the icon tool on 2026-12-30 ("Yes, draw them").

* 2026-12-27, from the owner's words of that day (`docs/handoff/playtest-2026-12-27.md`): **rare, silly things to wear that only drop** are step 6 of phase 16 (`docs/PHASE16.md`, section 10). A second roll beside the dropped weapon's, about one night in 33; **a find is its finder's alone** (the owner, the same day: "Finder only"), kept as a list in the seat's `Kit` inside version 8, and what a crate holds is chosen when it is opened from what its opener lacks, so each player can find all eleven; a crate nobody opened by dawn goes to the nearest player; suits are rows of the looks' lists and small things are one "extra", a ninth number of the look. The four things the owner named are in the list as given; seven more are first ideas to strike or swap. All of it is drawn as cartoon costume, nothing anatomical. Chosen without asking, the simpler way each time: every thing is equally rare; nobody finds a thing twice; a night brings one crate at most. Still for the owner: whether one night in 33 is too rare now that the pair's crates are shared out between two (one or two things each by round 100). A fresh reader checked the section against the plans and phase 5's code, and it was mended once (the crate's place in the save, the five seconds before dawn, two bodies, the peg leg, the book, colors, where an extra sits). From the same reading: the dropped weapon nobody picked up by dawn goes to the nearest player (section 9); the men's pack has no knight for section 4's "knight's armor" (the women's Medieval may serve); phase 18's space suit exists for the man only.
* 2026-12-27, taken while building phase 5 (the owner can turn any of them back; `docs/PHASE5.md` has them):
  * An empty field earns no Field star, so nobody earns it by planting nothing. Crops sown after dark are not in the night's count: a pair that sows at night cannot earn the star with them, and the line can read "5 of 3 crops lost". Counting them would be a rule change; left for the owner.
  * A best that is a run is announced on the morning only from a run of three. The book shows every best, and where a run stands now.
  * `weakHits` counts only the players' own kills. `built` counts a wall put down again; settle that before phase 7 reads it.
  * The tip stands among the shop's notices, not under the stars, so the morning fits a laptop. The order not taken is folded to its name, pay and gift only in a window up to 51em high.
  * A kept old save (`save-before-version-N`) is written only when the version rises. A later step that changes version 7 saves in a way that cannot be undone must raise the version.
  * A farm the release cut in the middle of a night counts what that night had already lost, and a swarm night stays a swarm.
  * The server is deployed first and the client only after it succeeded. No protocol number tells an old tab to reload: that would need a new message, and both players are told to reload instead.
* 2026-12-26, from the owner after playing to round 12: fifteen wishes, all planned and none built ahead (`docs/handoff/playtest-2026-12-26.md`). Phase 5 gets a tip each morning, no red lane for slugs, crows that pick at random, a real notice board and three walls from a pumpkin. Phase 16 gets the tree on the morning's screen only, a price for taking points back, a woman and funny things to wear, and one weapon that only drops. A new phase 21, built right after phase 5, makes fights hurt and read: danger, stealing, knockback, weapon animations, levels with a choice, the stunned pest.
* 2026-12-26, from the owner: the five defaults for the portal stand. The moon is the first other place; skills, looks, weapons and boots go with the player, and money, land, buildings and crops stay; the home base is safe and still while the pair is away; the pair goes back and forth freely in the morning; the portal opens when the defenses hold one night with neither player hurting an enemy, from round 15 on.
* 2026-12-26: all phases are built in one new order, 5, 21, 16, 17, 8, 18, 19, 11, 6, 7, 9, 10, 12, 13, 20, 15, with 14 only after a yes. The reasons are in `docs/ROADMAP.md`. Phase 9's second vice, left without a rule by the repairs, lets each player fit both blueprints to one weapon. Lanterns, barrels and decor lost their caps to a rising price.
* 2026-12-21, from the owner after playing to round 13: character customization, a skill tree with points for each player, more kinds of turret with no cap and a rising price, and a portal to other places (underwater, the moon) once the defenses can hold alone at about round 20, all coming back to one home base. Their words and what they reverse in the plans: `docs/handoff/playtest-2026-12-21.md`.
* 2026-12-21: phase 4 went live although its critic said "not yet", because the owner asked for it and the two points that could have stopped it (nothing bought in play, prices out of reach) were played and answered first. The critic's points on art and on the first nights are left for the owner's own play.
* 2026-12-20: the money cap the second phase 3 critic found is fixed in phase 4's first step, not as a separate phase 3 release, because phase 4's land, blueprint and gear prices must be weighed against the same rule. The live game keeps the cap until phase 4 goes live.

* 2026-12-15, name: "Farm Game" stays as the placeholder for now.
* 2026-12-15, where: all sessions run locally on the Mac.
* 2026-12-15, deploys: local `wrangler deploy`. The Cloudflare account exists.
* 2026-12-15, art: Quaternius confirmed as the main art family. No pack has a slug or a crow, so the user picked from renders: PinkBlob stretched and recolored for the slug, Pigeon recolored for the crow.
* 2026-12-15, hosting: a standard Cloudflare Pages project, as the brief says. Cloudflare now steers new projects to Workers, so this needed `--force` once, at creation. Serving the client from the game's own Worker would mean one deploy and one address; worth considering later.
* 2026-12-15, commits use the GitHub no-reply address, set in this repo's git config, because the repo is public. A fresh clone needs the same setting.
* 2026-12-15, idle cutoff: a player who does not move for 10 minutes is disconnected and comes back with a key press. The free plan covers about 28 hours of open farm a day across all farms (13,000 GB-s at 128 MB), so one forgotten tab would use most of it. From M1 on, count shop and kitchen actions as activity too.
* 2026-12-15, one root `package.json` instead of npm workspaces: simpler, and nothing is published separately.
* 2026-12-15, TypeScript pinned to 6.0 because typescript-eslint does not support 7 yet.
* 2026-12-15, packages the brief does not name but its tools need: typescript-eslint, @types/three, @cloudflare/workers-types, wrangler.

* 2026-12-15, M1 rules the brief left open:
  * The clock stops whenever only one player is connected. They can walk around, but not farm.
  * Slugs bite players they touch (12 health a second). With no crops left, they go for the nearest player.
  * Seeds, carrots and ammo are shared by the farm. Each player has their own watering can.
  * A carrot shows four stages in two days: planted, first watering, next day, ready.
  * Temporary until the M2 shop and M3 crafting: each morning tops seeds up to 12, and ammo up to 1.6 times the hits the coming night needs.
  * Anyone with the farm code can take a free seat. A returning player gets their old seat back if it is free.
* 2026-12-15, testing nights quickly: `npx wrangler dev --config server/wrangler.jsonc --var DEV_DAY_SPEED:25` makes day and dusk pass 25 times faster. `DEV_NIGHT_SPEED` does the same for the night. Local only.

* 2026-12-15, M2 rules the brief left open, checked by simulating pairs of players for 14 days:
  * Orders grow from one to three dishes, because the 24 tiles cannot grow enough for more. Sauce joins on day 5 and pie on day 7.
  * A new farm starts with 4 carrots, 30 money and a row of carrots one watering from ripe, so days 1 and 2 both have something to cook.
  * Each slug eats one crop and then leaves. A night brings at most two slugs for every three crops planted, and the day count sets the upper limit. Without this, a pair with poor aim lost everything every night and never recovered.
  * Both players going down costs up to 3 more crops, but never more than half of what is left.
  * 4 free carrot seeds each morning if the farm has fewer. Ammo is still topped up each morning until M3 crafting.
  * Whatever is still on a stove, in someone's hands or in the crate when the day ends is gone.
  * Extra dishes beyond the order are paid too, but do not count toward the tip.
* 2026-12-15, work on M2 is split between several agents, each in its own git worktree under `.claude/worktrees/` (ignored by git).

* 2026-12-16, M3 rules the brief left open:
  * Dawn comes 8 seconds after the last enemy is dead or gone, because nights had long empty stretches.
  * Slugs get tougher and faster with the days and come in waves. Crows come from day 3, eat one crop and leave, and never attack players.
  * Crafting the same weapon again improves it, up to level 3. Walls can be moved at any time except in the morning, so nobody can be locked in.
  * Clicking something already built, with something to build in hand, picks it up. A damaged wall falls apart.
  * Turrets and sprinklers can only be moved by day and at dusk. Walls also at night.
  * While no enemy is on the farm, the next ones come within 5 seconds. Simulated pairs lose no more crops than before.
  * Slugs go around turrets, unless there is no room.
  * A slug that has eaten goes home, and chews its way out if it has been walled in. Worth watching in a playtest.
* 2026-12-16, icons: drawn from the game's own models (`tools/models/icons.mjs`) instead of Kenney's, because kenney.nl refuses scripts and these match the world. Kenney's sounds are not used either, for the same reason: every sound is made by code.
* Taking a deployed version back: farms saved by the newer version cannot be read by the older one. The save from before the upgrade is kept on the server as `save-before-version-N`. Going back from M3 to M2 would mean copying `save-before-version-3` over `save` for each farm, and losing what was played since.

## Music

Picked by the user on 2026-12-16 and downloaded by hand, because OpenGameArt refuses scripts. Both are listed there as CC0, so they may be used for anything.

* Day: "Menu Music" by mrpoly (`awesomeness.wav`), https://opengameart.org/content/menu-music. The author made it from altered Apple loops. It has exactly 120 beats a minute, so `day.m4a` goes around every 48 seconds (`client/src/audio/music.ts`).
* Night: "Creepy Forest (F)" by Augmentality (`forest.ogg`), https://opengameart.org/content/creepy-forest-f. Cut after its fade-out at 206 seconds and made twice as loud, to match the day.
* Converted with `afconvert -f m4af -d aac`, which every Mac has.

## Known issues

* Walls fill their whole square, so nobody fits through the gaps between round pumpkins. A player who is boxed in has to know that key 4 picks walls up.
* The line with the number of slugs left can cover a partner who stands right behind it.
* With very large text, the warning about the order covers part of your own farmer at the workbench.
* Simulated pairs with any skill lose almost no crops at night. Whether nights are too easy is for the playtest to say.

* Seats are not reserved. If someone else has the farm code, they can take the seat of a player who is away, and it stays theirs while they are connected.
* A player who is downed and drops out stays downed on coming back, unless the server restarted in between.
* The two-browser test reads positions from the F3 overlay, so it would not notice a character that fails to draw.
* For a few seconds after a deploy, Cloudflare can still serve the old version.
* Checked 2026-12-15 on the Mac this was started on: Node 22 and git are installed. The GitHub CLI (`gh`) is in `~/.local/bin` and signed in. Wrangler is a project dependency and is signed in to Cloudflare.
* kenney.nl refuses scripted requests (HTTP 403), so the Kenney packs will have to be downloaded by hand.
