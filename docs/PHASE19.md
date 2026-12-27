# Phase 19: the first other place: the moon

Built on phase 18 (the place rule, what travels, the save, the home base level) and phase 17 (the makes of turret, `nextPrice`, `heldNight`), and built seventh, right after phase 18 (the order is in `docs/ROADMAP.md`). Its parts come from the owner's words of 2026-12-21 (`docs/handoff/playtest-2026-12-21.md`): "farm in another place like underwater or the moon and the same kind of thing happens except you farm better crops and futuristic tech". It is the moon by the default of question 6, which the owner kept on 2026-12-26. This phase is two days of agent work. Numbers are starting values in `shared/tuning.ts`; what belongs to one place is in its definition in `shared/places.ts`.

**The test for this phase:** after three rounds on the moon each player can name one thing they do there that they never did at home; about its round 20 the moon's defenses hold a night alone; and by then something built from a moon crop stands on the home farm.

## 1. One rule: low gravity

Two numbers in the moon's definition, `far` 1.5 and `shove` 2. Home has 1 and 1. What leaves the ground by its own push goes `far` times as far at the speed it had, so it is in the air `far` times as long, rounded up to a whole tick. What is shoved goes `shove` times as far.

| What | Home | The moon |
|---|---|---|
| The dodge (`ROLL`) | 3.9 m in 10 ticks; safe in ticks 1 to 6; recovery from tick 8; costs 34; 0.8 m more in grippy boots | 5.85 m in 15 ticks; safe in ticks 1 to 6 and costs 34, as at home; recovery from tick 13. Boots, and any rank of phase 16 that lengthens a dodge, are added first and then multiplied: 7.05 m in grippy boots |
| A slug's lunge (`SLUG.lungeMeters`, `lungeSeconds`, `reach`) and a bold slug's leap (`LEAP`) | 3.5 m in 0.35 s, begun from 3.8 m; 5.5 m in 0.45 s | 5.25 m in 0.55 s, begun from 5.7 m; 8.25 m in 0.7 s |
| The mortar (`MORTAR.range`, `flightSeconds`), and phase 17's mortar turret | 10 m, 0.8 s in the air; the turret 3 to 10 m | 15 m, 1.2 s; the turret 4.5 to 15 m |
| A spitter's glob (`SPITTER.spitRange`, `flightSeconds`, `nearest`, `farthest`) | 10 m, 0.9 s; it keeps 6 to 8 m off | 15 m, 1.35 s; it keeps 9 to 12 m off |
| Shoves: on pests (`KNOCKBACK`, the grumpy turret's `push`); on players (`HIT.knock`, `BEETLE.chargeKnock`, `BLUNDERBUSS.kick`, the spring stock) | seed 0.08, bolt 0.35, burst 0.6, grumpy 1.2; 0.6, 2, 0.5, 2.5 m | 0.16, 0.7, 1.2, 2.4; 1.2, 4, 1, 5 m |

* The moon's dodge is home's curve stretched over 15 ticks: 0.6, 0.6, 0.59, 0.58, 0.55, 0.53, 0.48, 0.44, 0.41, 0.36, 0.26, 0.16, 0.12, 0.09, 0.08 m, which add up to 5.85. **The same as at home:** walking, sprinting, stamina, every windup, every straight shot, a beetle's charge along the ground. So every attack is read as it is at home, and only where things end is new.
* **What it asks that home never did: mind where things land.** Dodge early and choose the landing: only the first 0.3 s of 0.75 s are safe, 3.45 m, then 2.4 m in the open (home: 3.22 of 3.9), and a dodge into a second pest's lane is hit as it lands. A leap that misses carries the slug 4 m or more past its prey, where it lies flat for 0.9 s (`SLUG.recoverSeconds`) out of the boot's reach: one player is the bait, the other waits where it lands.
* A shell is 1.2 s in the air, and a slug at full speed crawls 1.9 m in that time while a level 1 burst reaches 1.8. So shells go where a pack will be, or on what is held still: eaters, a slug the partner shoves, glue, a wire (section 6). Shots move things: a held Seed Shooter pushes 0.53 m a second against a crawl of 1.4 to 1.6, and a burst throws the eaters 3 m off their tile (phase 21's throw of a thief, doubled); their meal starts over, as at home since phase 21, and they must crawl back. Spitters stand beyond the Seed Shooter's 9 m: close in with the long dodge, or carry the crossbow (12 m).
* **Where it lives.** `gravityOf(place)` in `shared/places.ts`, read by `shared/movement.ts` (the dodge, knockback, the kick), `shared/slugs.ts` (`strikeOf`), `shared/weapons.ts`, `shared/spitters.ts`, `shared/lobs.ts`, `shared/hits.ts` (`knockOf`), `shared/past.ts` (`hurtPlayers`, which sums the dodge's steps, and `hurt`, which throws), `shared/beetles.ts` (the charge's throw) and `shared/turrets.ts`. The client predicts its own dodge with the same function and the place its welcome named. The test: for each place, client and server run a dodge tick by tick to the same spot.
* Home's values in the table are phase 4's. Phase 21 raises home's shoves and recoil; the moon's follow the new ones by the same factors.
* Both numbers are first guesses. The play script's bands and the owner's list in section 7 settle them. If the long dodge feels unfair, `safe.to` rises before `far` falls.

## 2. The ground, and what the moon starts with

The world's size, the building grid, the tile and the plot of 4 by 3 are home's (phase 18, section 7). The moon's definition, x east and z south in meters:

| What | Where |
|---|---|
| The floor, open from the start | x -15.4 to 15.4, z -12.6 to 12.6: 22 by 18 squares (home has about 26 by 21) |
| Its plots | A (-7, -3.5), B (7, -3.5), C (0, 4.9): 36 tiles, with an open middle 8.4 m wide between A and B |
| The east shelf, 1,000, sign at (14.8, -8.4) | x 15.4 to 26.6: plot D (21, -3.5), with the luck of far plots (`FAR_GOLDEN_CHANCE`) |
| The north rim, 2,400, sign at (-2.8, -12) | z -23.8 to -12.6: plot E (0, -18.9); defensive plants grow a day faster there (`PADDOCK_FASTER_DAYS`) |
| Ways in, 3.2 m each | floor: west (z 5.6), south (x -7), east (z 4.2), north (x 7). Shelf: east (z -7), south (x 21). Rim: north (x -7), west (z -18.2) |
| The galley (the kitchen), the notice board | counter at (-9.8, -10.5): board (-11.6, -10.5), stoves (-9.8, -10.5) and (-8, -10.5); notice board (-4.9, -9.8) |
| The crate, and the lander's pad | crate (-13.3, -7); the lander stands outside the fence at (-19.6, -7), as the van stands in its gateway |
| The ice drill (the well and its bell), the workbench, the compost heap | (2.8, -9.1); (12.6, -2.1); (-7, 1.4) |
| The portal, open from the first morning | (11.9, 9.1), the middle of a square; the pair arrives at (10.4, 6.3) and (13.4, 6.3) |
| Cover | rocks at (0, -3.5) and (4.2, 10.5), an old probe (7, 3.5), a small crater that shots fly over like the pond (-12.6, 9.8) |

* The fence is a ring of rocks with gaps. Only ways in on the outer edge of what is owned are open, at most two a night and three on an elite night, as at home. **Land prices:** the paddock costs 600 and a saving pair pays it on day 7; the moon's 36 tiles at twice the worth earn about half again what home's 48 do, so 1,000. The rim costs what home's north does. First guesses, for `shared/pairs.test.ts` run on the moon.
* **Checked** with a small script, not with the real functions of `shared/world.ts`, which take a place only after phase 18's step 3: every edge and plot fits the grid, the smallest gap between two solid things is 1.7 m (slugs need 0.7), and nothing stands within 3 m of a way in. Step 1 runs phase 18's layout test on it.
* **Arriving** is phase 18's section 5 as it stands. The kits, skills, looks, the book and everything learned arrive; nothing from a store does. The moon starts at round 1 in the morning with 30 money and 12 glowbeet seeds, topped up to 4 each morning (`FREE_SEEDS`), nothing planted, built or owned and no materials. This plan adds soil 1, dust (`SOIL.start` is 2 at home), and `nightsFrom` 8.
* **`nightsFrom` 8:** a night is made as home makes one for day round + 8. Slugs have 92 health and crawl 1.38 m/s on round 1 and are at home's caps (140, 1.6) from round 11, or 102, 1.5 and round 9 once a seat carries a big can or the moon owns a turret (`NIGHT_DAYS_PER_TIER`); the night's size is still bound to the crops, so 12 crops bring 7 pests. A pair with level 3 weapons should not get home's first lesson again. A first guess. Kinds, squads and elite nights go by the moon's own round, not by that sum.
* **Ammunition is the squeeze.** Moon crops give none (section 3). The pair has what it carried in, 4 for each crafted weapon from a finishing blow (`FINISH`), and home crops grown here at twice the seed price (phase 18), which no lander buys. So a pair stocks up at home before it goes.

## 3. Crops, dishes and the lander

| Crop | Days | Seed | Worth in a dish | What it is for |
|---|---|---|---|---|
| **Glowbeet** | 2 | 5 | 20 | The earner. Soil rests under it as under nothing (`SOIL.rest`, 1 each dawn) and its harvest never tires a tile: dust is rich after two days of it |
| **Spark corn** | 3 | 10 | 35 | What the moon's tech is built from (section 6). The lander and the workbench want the same cobs |
| **Star melon** | 5 | 30 | 140 | The dearest crop anywhere. By the rule of the crop worth most (`mostValuable`: seed price times growth) it is what thieves go for: lifters drop on it here, and harvester pests take it at home. Crows choose at random since 2026-12-26. Where it is planted is where the night is fought |

* None gives tops, vines or seeds (`byproduct` 0). A tile-day earns 10, 12 and 28 against 5, 5 and 12 for carrot, tomato and pumpkin: "worth more" is about twice. A seed costs about a quarter of its crop, as at home. Glowbeet likes spark corn, spark corn likes star melon, star melon likes glowbeet; water, quality, rows and surprises are home's rules.
* **Four dishes:** glow broth (2 glowbeet) 40, from round 1; spark fritters (2 spark corn) 70, from round 4; melon ice (1 star melon, 1 glowbeet) 160, from round 13; moon platter (one of each) 270, from round 18. Home pays 20, 30, 60 and 130 for soup, sauce, pie and feast, and the platter pays 1.37 times its parts, as the feast does.
* **The lander** takes the van's place. It comes down on its pad at the van's time (`VAN_ARRIVES`), with the same falling pay, tip, streak, raises and special order, on these four dishes. So the answer to phase 18's question is yes: a van orders only its own place's dishes. The order holds up to 3 dishes and one more for each piece of land.
* **The shop** sells the three seeds (star melon from round 8), the home crops the pair has picked at twice their price, the three defensive plants at home's price, and the makes of turret. Morning finds are home's rule: the branch is a strut here, the mushrooms a ration tin.

## 4. Pests

| Kind | From round | What is new here | Numbers |
|---|---|---|---|
| Slug | 1 | the long lunge and leap of section 1 | home's; leaves slime |
| Spitter | 2 | globs from 15 m, 1.35 s in the air; it can stop a turret from 3 m beyond a bolt thrower's reach | home's |
| Beetle | 8 | its charge throws a player 4 m; a burst shoves it 1.2 m off its line | home's |
| **Lifter,** the moon's own. Its job: it carries another pest over the fence and the walls | 11 | flies in with a slug, hovers 0.9 s over the crop worth most with a ring on the ground (`CROW.markSeconds`), lets go; the slug falls 1.2 s, lands flat for 0.9 s and hurts under it like a lunge. Shot down first, its slug falls where it is and has to crawl in | 30 health (three crows), 4 m/s at 2.2 m up (`CROW.speed`, `markHeight`), so every shot reaches it; no poise; leaves feathers |
| **Puffer,** the moon's own. Its job: it moves the pair and the pests and hurts nobody | 14 | keeps 4 to 6 m off; breathes in for 0.9 s with its aim fixed after 0.5 (`BEETLE.scrapeSeconds`, `lockSeconds`) while a cone fills, 7 m long and 0.38 rad to each side; then all in the cone is shoved 4 m (`BEETLE.chargeKnock` times `shove`), players and pests alike; rests 4 s. The open mouth is its weak point, and a bolt or a burst breaks the breath off | 60 health, 1.2 m/s, poise 16; worth 2; at most 2 at once; leaves slime |
| **Old Longshot,** the elite: a spitter half again as big | 5, then every fifth | *Barrage:* its throat swells 0.8 s, then 5 globs (`IRONBACK.clods`) 0.3 s apart land in a line, 2 m apart, along the way its target walks; the throat stays open all 2.3 s. Walk sideways. *Leap away:* a player within 5.7 m makes it crouch 0.7 s and leap 8.25 m straight away, to lie flat 0.9 s. A leap into a wall, a rock, a wire or the fence leaves it on its back for 3 s (`BEETLE.flippedSeconds`). So one drives it and one waits. From round 15, two barrages before it rests | 240 health; it stands 12 to 15 m off, where no turret reaches; rests 7 s (`IRONBACK.digRest`); pays as home's elites do |

* **A lifter takes a crow's place in the night's plan** and its slug is one of the night's slugs, so nights do not grow: one from round 11, one more every 2 rounds (`DAYS_PER_EXTRA_CROW`), at most 3. No ground turret aims at it, and the crow rattle does not: it is no crow. **Left at home:** the crow (the moon's sky is the lifter's), the mole, the harvester pest, and everything of phases 10 and 11. The materials stay three.
* **Squads:** home's ram, bait, crossfire and screen, as their kinds arrive, and two of its own. *Airdrop* (from round 16): two lifters while everything else is on the far side; worth 2, like `heist`. *Tailwind* (from round 19): a puffer behind three bold slugs, which it blows 4 m at the pair; worth 5, like `crossfire`. **Nights:** home's five kinds; a raid is lifters and is not drawn before round 11. No weather: phase 6's cards are home's.
* **The moon's table** in `shared/unlocks.ts`, by its own rounds: 2 spitter, 4 spark fritters, 5 Old Longshot, 7 the fence post, 8 beetle, 10 the dome, 11 lifter, 13 melon ice, 14 puffer, 16 airdrop, 18 moon platter, 19 tailwind. Read from round 2, it never has more than two in three rounds and never two empty rounds in a row. After round 20 nothing is new.
* First meetings: "Lifter. Shoot it before the fence." "Puffer. It only pushes. Mind what is behind you." "Old Longshot. Walk sideways. Make it jump at a wall."

## 5. Defenses on the moon, and the night held there

* **All four makes of phase 17 can be built,** with the moon's money, at `nextPrice` counted on what the moon owns: the first scarecrow turret costs 375 again. The 3 materials for the first of a make were paid at home and are not asked twice (this plan's reading of phase 17). Three walls need a pumpkin grown here from a seed of 20 (phase 5).
* **What each is worth here.** The scarecrow turret's shots shove 0.16 m. The mortar turret reaches 15 m, but its shell is 1.2 s in the air and it aims where pests stand now, so it hits only what is held still. The bolt thrower's 12 m is 3 short of a spitter. The rattle finds no crow. **So three gaps are open when the pair arrives:** spitters that stop turrets from 15 m, leaps of 8 m at whoever stands still, and slugs dropped behind the walls. The dome closes the first and the wire the second (section 6). The third is closed on the ground: melons in one plot, scarecrow turrets set inward beside it, a dome above.
* **A full field** is 41 crops here (24 slugs and 3 lifters at `NIGHT_ENEMIES_PER_CROP`), by phase 18's rule. The floor has 36 tiles, so no night is held before a piece of land is bought.
* **The target:** `heldNight` with the moon's definition, both players by the ice drill, on a farm with both pieces of land, 48 crops and its melons in one plot. Phase 17's target read on moon rounds (held on none of ten seeds at round 17, on at least 4 at round 21) and phase 18's band. Not run for this plan. Rounds 15, 20 and 25 are elite nights, so "about round 20" is round 19, 21 or 22.
* **What may move to hit it, in this order:** the rounds the post and the dome may first be built, their prices in spark corn, the rounds of the lifter and the puffer, then `nightsFrom`. Never the two gravity numbers, the held rule or a pest's health.

## 6. What comes home

Three things from the guide that the roadmap had left out for want of power. Here nothing is fed, fuelled or mended: what is spent rests and comes back by itself.

| Thing | Opened by | Costs | Rule |
|---|---|---|---|
| **Fence post,** a structure `post` | the first spark corn picked; not before moon round 7 | 2 spark corn each while a place has fewer than 40, then 1 more for every further 20 (the wall's rule of phase 17, in shape) | Two posts in one row or column, at most 4 squares apart (5.6 m; a way in is 3.2) with nothing solid between, carry a wire. A pest on the ground that crosses a live wire loses 12 health (`THORN.damage`) and stops for 1.2 s (`BEETLE.openSeconds`); a lunge, a leap or a charge ends there. The wire is then dead for 4 s (`SPITTER.jamSeconds`). A glob on a post kills its wires for 4 s. Players, shots and fliers pass. It staggers nothing and blocks no path, so a farm still cannot be sealed |
| **Dome,** a structure `dome` | the first Old Longshot beaten; not before moon round 10 | `nextPrice` from 450 (the bolt thrower's base) and 4 spark corn each; the first also 3 slime | Covers 2.8 m around it. What is lobbed or dropped and would land inside bursts on it: a glob, a clod, a barrage, a lifter's slug (which slides to the edge and lies flat). No damage, no puddle and no stopped turret beneath. After 3 bursts it is down for 20 s. It stops nothing on the ground, no dive and none of the pair's own shells |
| **Drone,** a turret of make `drone` | home base level 3, the row phase 18 left for the moon | `nextPrice` from 500 (the mortar turret's base) and 6 spark corn each; the first also 3 feathers | It stands on a pad. At night it flies at 6 m/s to the nearest pest that is eating within 10 m, bumps it 1.5 m away (3 on the moon) and stops its meal as a player's hit does, flies back and waits 3 s. No damage. It is the first defense that keeps a pest from its meal; today `shared/hits.ts` leaves that to players |

* **Seeds.** No seed is carried (phase 18). From the morning after a moon crop is first picked, home's shop sells its seed at twice the price (10, 20, 60), 24 at a time. At home they grow as on the moon: the same days, soil and quality. No home dish takes them. Glowbeet rests a tired plot while the field stays full, which a held night needs; spark corn is for building; a star melon draws the thieves and is lost if they get it. Phase 9's sites take all three as crops.
* **Weighed with these prices,** phase 18's `AWAY_SEED_PRICE` of 2 makes a pumpkin on the moon cost about 60 (a seed of 20 and four tile-days of broth), so a wall about 20 while the moon has fewer than 60 of them (three from a pumpkin since phase 5, fewer after that by phase 17's rule), and four bolts about 24. That stands until the simulated pairs say otherwise.
* **Holding the moon.** Its first held night writes `held:moon`: the home base level rises by one, phase 16 pays its points, and the stones in both places show the next place, which phase 20 makes. The moon is never finished and never reset. Its rounds go on, with Old Longshot every fifth.

## 7. What the player sees

* Grey dust, a black sky with the Earth low in the north, hard shadows by day. At night the Earth's light is blue and every pest keeps home's light edge. Dust puffs where anything lands, and landing rings fill like every other warning on the ground. Farmers hang in a dodge for a moment. The lander comes down on a flame and leaves on one. The space suit is phase 18's look and is not needed to breathe.
* Hover cards on the post, the dome and the drone say what each is for and what it cannot do. The notice board has the moon's order, forecast and shop, and "New on the moon: the lifter." The forecast stays one line. The book gets pages for three crops, four dishes, the lifter, the puffer, Old Longshot and the three things built.
* **Art on this machine, and enough:** the crops (`Beet`, `Corn` and `Watermelon` of the Nature Crops Pack, with their growing models, recolored); the rocks of the fence and the cover (`Rock` of the Ultimate Nature Pack); two bodies from Ultimate Monsters, to pick from `Flying/Glub`, `Flying/Squidle` and `Flying/Hywirl` for the lifter and `Blob/PinkBlob`, `Blob/Alien` and `Flying/Goleling` for the puffer; slug, spitter, beetle and Old Longshot in the moon's colors; the portal's stones.
* **Not on this machine:** Quaternius' **Ultimate Space Kit** (the lander, the ice drill, the galley, the bench, the probe) and **Sci-Fi Essentials Kit** (the post, the dome's base, the drone and its pad). The names are from memory and are checked on the site by whoever downloads them, by hand: scripted downloads were refused before. The owner picks the lander, the two bodies and the three built things from renders, in one batch before step 1. Nothing is drawn from primitive shapes, so step 1 does not go live without the first kit.
* **Sounds** come from the synth, as all do: softer and lower steps, a thin hum for the place, the lander's burn, the wire's snap, the dome's hum and pop, the drone, the puffer's breath, the lifter's whistle as it lets go. **For the owner to try, because it cannot be checked here:** whether the long dodge feels like a jump or like being stuck; whether a shell that lands 15 m off can be aimed; whether rings read on grey ground at night; whether being blown 4 m is funny or annoying; how it sounds.

## 8. Over the network and in the save

* **No new kind of message.** The welcome names the place (phase 18). The gravity numbers are never sent: both sides read the definition. The unlock table's rows name their place, and each place's test reads its own rows.
* Two lists, `lifters` and `puffers`, beside `crows` and `beetles`, empty anywhere else. A falling slug is a `Lob` of a third kind, `drop`. A post and a dome use the `hp` and `cooldown` a `Structure` has. Since phase 17 a cooldown is not sent, so a wire that goes dead and a dome that goes down say so in one event each (`wireDead`, `domeDown`, with the structure's id), as a stopped turret says `jammed`. The client counts the 4 s and the 20 s itself, and a player who joins reads the cooldown from the welcome. A drone adds an optional `target`, and the client draws the flight, so no position is sent.
* **Version 12,** with step 1 (glowbeet and glow broth); steps 2 to 4 add their crops, dishes, lists and structures with defaults on opening, as phase 5's steps do. In all, three crops add a zero to every count by crop (stores, seeds, the fine ones, each kit's `byproducts`); four dishes to the order and the crate; `post` and `dome` to what is built and not yet placed; `drone` to `tech`. The two lists start empty and are sorted to "place" in phase 18's table. `EliteId` gains `longshot`; the book's maps gain keys, never fields. `place:moon` is first written when the pair arrives. Each key that is rewritten is first copied to `<key>-before-version-12`, as phase 18 says.
* **Hard to undo:** the two gravity numbers, once pairs have learned the dodge there, because every later number on the moon is tuned on top of them; that moon crops give no ammunition, because changing it hands some out or takes it away; the layout, once farms have planted and built on it; the names of the crops, dishes, kinds and firsts, which stay in every save. Prices in spark corn can fall at any time and rise only for what is not built yet.
* **Measured or simulated first. Before step 1:** the dodge test of section 1 under lag; the play script's average and clumsy pairs on moon rounds 1 to 10, inside the crops-lost band of `docs/PHASE1.md` section 5 and the health and someone-down band of `docs/PHASE21.md` section 1; draw calls and triangles of the moon by day and at night, against home's 173 and 1.10 million. **Before step 2:** the simulated pairs pay for the shelf by about round 7 and the rim by about round 12. **Before step 3:** the bands again with the lifter and the puffer. **Before step 4:** section 5's target, and home's target of phase 17 once more with drones on the farm, because a drone is the first defense that guards a meal.

## 9. Order, each step can go live alone

1. **The ground and the rule.** Version 12, the definition, gravity in `shared/`, glowbeet, glow broth, the lander, slugs, the sky and the ground. *After this step a pair that has held home can walk through the stones, feel the long dodge, the leaps, the slow shells and the shoves, grow and water glowbeet, sell broth to the lander, fight nights of leaping slugs with what it carried in, and come home in the morning.*
2. **The farm fills in.** Spark corn, star melon, three dishes, both pieces of land, spitter and beetle, Old Longshot, the moon's table and its test.
3. **The moon's own pests.** The lifter, the puffer, airdrop and tailwind.
4. **What comes home.** The post, the dome and the drone, `held:moon`, row 3, section 5's run. The drone is built last and is the piece to move to phase 20 if two days are not enough.

## 10. Not in phase 19

* **A second rule for the place** (no air, cold, leaps that clear walls): one rule, so that what is learned there stays readable. **Crows, moles, harvester pests, nests and weather on the moon:** each place gets a small set of its own and nothing more.
* **A moon crop in a home dish,** or a pouch of seeds through the portal: phase 18 says why. **A buggy, a second lander, more land:** two pieces and five plots are the small farm the owner asked for.
* **A weapon from the moon, or electric shots:** new guns are phase 20's, as rows of the home base level. **The helicopter** and **the second place:** phase 20.
* **A fifth branch of skills:** not planned (`docs/PHASE16.md`, section 8); the moon's firsts pay points for the four branches. **Levels or blueprints for the post, the dome and the drone,** and a wire that hurts players.
* **From other phases, one line each:** phase 18 gives travel into a place by its definition, `nightsFrom` and the level's row 3; phase 17 gives `nextPrice`, the `make` and a `heldNight` that takes a place; phase 16 takes whatever lengthens a dodge through `gravityOf`.

It costs about fifteen draw calls of its own, drawn in home's stead and without home's trees and buildings; not measured.
