# Phase 20: later places, new guns and flying defenses

Built on phase 19 (a place as a definition, the hooks for its one rule, the drone), phase 18 (travel, the save by place, the home base level and its table), phase 17 (`nextPrice`, `heldNight`), phase 9 (the project rule) and phase 6 (the wind's drift). It is built fourteenth, after phase 13 (the order is in `docs/ROADMAP.md`). Its parts come from the owner's words of 2026-12-21 (`docs/handoff/playtest-2026-12-21.md`): "a portal to farm in another place like underwater or the moon", "new guns and things like helicopters for defense". This phase is two days of agent work: the guns and the hangar on the first, the place on the second. Numbers are starting values in `shared/tuning.ts`; what belongs to one place is in its definition in `shared/places.ts`.

**The test for this phase:** each new gun is taken in hand for a job the old four cannot do and put away again for the rest; a pair with a helicopter can say what it shoots and what it leaves to them; and after three rounds under water each player can say which side of a fight they want to stand on, and why.

## 1. Three new guns

Each is crafted at the workbench by a seat for itself, from the farm's shared crops, in three levels, as the crossbow is (`craft` in `shared/crafting.ts`). The level and the spores are that seat's own, in its `Kit`. A recipe opens with a home base level (phase 18's table) and is a grey shape in the book until then. None holds a blueprint.

| | **Mushroom Musket** | **Spark Coil** | **Kelp Harpoon** |
|---|---|---|---|
| Its job | one pest, far off, at the right moment | a crowd, and the one that hides at its back | putting one pest where the pair wants it |
| Opens at level; crafted from, levels 1, 2, 3 | 4; 4, 6, 8 mushrooms, so it needs the woodland, as the skillet does (`DISH_NEEDS_LAND`) | 8; 4, 6, 8 spark corn, the moon's crop (phase 19) | 10; 4, 6, 8 kelp (section 4) |
| Fed by | spores, one a shot: the mushroom's byproduct, which is counted today and feeds no weapon | nothing: a battery of 3 arcs, each back after 2.5 s | nothing: one line, back after 2.5 s, 2 s, 1.6 s |
| One shot | 18, 22, 28 damage, twice a bolt's (`CROSSBOW.levels`). It flies 16 m at 44 m/s (a bolt: 12 m at 22) and stops in the first pest. Armor does not count (`armored: 1`). On a weak point it does three times, not twice (`WEAK_DAMAGE`). Poise 9, a bolt's | an arc to the first pest within 6 m along the aim, then on to the nearest pest within 2.5 m that it has not hit: 3, 4, 5 pests in all. 4 damage to the first (`SHOOTER.damage`) and 2 more at each hop: 4, 6, 8, 10, 12. Armor does not count. Poise 2, a seed's | a hook that flies 9 m at 22 m/s, takes 6 (`TURRET.damage`) and pulls what it hits 4 m toward the shooter, twice a beetle's throw (`BEETLE.chargeKnock`). It is `Gun.push` with a minus sign, so a wall, a rock or the fence stops it as it stops any shove |
| Level 3 also | a hit on a weak point staggers at once | the fifth pest of an arc is staggered at once | a second pest within 1.2 m of the first comes along (`BLUEPRINT_EFFECTS.sticky.reach`) |
| What it costs in handling | **a windup.** From the pull of the trigger to the shot it is 0.7 s (0.6 s from level 2), as long as a slug rears up (`SLUG.windupSeconds`). Meanwhile the shooter walks at `SLOWED_SPEED` (0.45) and a thin line shows the aim to both players. A dodge breaks it off and spends nothing. Then 0.9 s until the next windup | **nearness and an empty battery.** 6 m is half a meter outside a bold slug's leap (`LEAP.meters` 5.5). Against one pest it does 4 every 2.5 s. Empty, the hand goes to the Seed Shooter, as with any empty weapon (`handOver`) | **it brings the trouble to you.** Whoever hooked a pest is first on its list for 6 s (`TARGET_SHOT_SECONDS`). Beetles and elites are too heavy: they take the 6 and stay. Nothing else can be fired for 0.4 s while the line is out |

* **Why these three.** The direction (section 16) names a precision weapon, the guide a rifle and an electric weapon. The old four ask a player to track, to line up, to lob and to get close. These ask to commit and time, to find the front of a crowd, and to pull. Phase 4's slug shot already goes through armor from 12 m; the musket's own are the 16 m, the windup and the weak point. A freeze gun would be a second stagger, and phase 12 has the frost bolt; so there is no fourth.
* **The musket.** A weak point is a moment: a slug lies flat for 0.9 s, a throat glows for 0.8 s. With 0.7 s of windup the shot is begun before the moment opens, so the attack is read first. The ball is not heavy: it breaks off no windup (`isHeavy` in `shared/hits.ts`), so nothing new cancels an attack. After a perfect dodge (`PERFECT`) a level 3 ball on a weak point does 28 × 3 × 2 = 168, more than any slug has (`SLUG.maxHp` 140); that is its best moment and is meant. **Spores:** the woodland's 12 beds give 24 every two days, and a finishing blow gives 4 for each crafted weapon (`FINISH.ammo`): about 12 shots a night and what the boot earns. The walk of a windup is in `shared/movement.ts`, like `HEAVY_WALK`, so the client predicts it.
* **The coil and the harpoon.** An arc is settled in the tick it fires; no shot flies. Squads put the dear one at the back (screen, crossfire, the ram's beetle): hit the front and the arc grows on its way there. A finishing blow fills the battery, which is on the player like stamina and never saved. A pull is a shove: it moves, it does not stun, and it stops a meal as any player's hit does. On the moon it pulls 8 m (`shove` 2). It fetches a spitter out from behind its screen, a harvester pest back from the fence, a slug into the partner's blunderbuss.
* **First guesses:** every number here but the crop costs, which are the crossbow's. To settle them: `shared/killTimes.test.ts` gets the three guns, and none may kill a slug, a spitter or a beetle faster than the best of the old four at the same level, but the musket on a weak point and the coil on five; the play script's two pairs carry each gun and stay inside the three bands of `docs/PHASE1.md` section 5; a weak-point kill leaves a material, so the musket's share of a night's materials is counted, and its factor of 3 falls first.

## 2. The hangar and the helicopter

A helicopter is a scarecrow turret's gun that flies. **Its one job: it goes where the posts are not,** the sky and the ground no turret reaches. It is the first defense that hurts a crow. **The hangar** is a project by phase 9's rule: paid at its sign in money, crops of any kind and days of work; each finished stage writes `stage:hangar:<n>` and raises the home base level by one, so the hangar lifts a pair from level 6, where its sign appears, to 9. The site is on the north grounds, between the barn and the windmill, so that land has to be bought first, as phase 10's shed needs the paddock: nine squares around (0.7, -20.3), the middle of building square 253 (columns 22 to 24, rows 4 to 6). Checked with the real functions of `shared/world.ts` on phase 4: all nine are buildable, 7.3 m from the windmill, 8 m from the barn, 11.6 m from the nearest way in. What stands there makes room by phase 18's rule for the portal's squares.

| Stage | Money | Crops | Days of work | Also | Gives |
|---|---|---|---|---|---|
| 1. The pad | 600 | 20 | 2 | | **A helicopter with a lamp and no gun.** The pest it hovers over is marked, as the watchman turret marks a crow: the pair's hits on it do 1.5 times (`watchmanShare`) |
| 2. The hangar | 1,200 | 30 | 3 | | **The gun.** It shoots what it lights |
| 3. The tower | 2,400 | 40 | 4 | 3 feathers | **The radio.** A ping on a pest (the ping rule already names it) sends the nearest helicopter after that pest until it is dead or gone. And more helicopters can be bought at the sign |

| | Rule |
|---|---|
| Flies | at 4.5 m (`CROW.height`) and 6 m/s (the drone's; a crow flies 4, a farmer sprints 7), over fence and walls. It takes off at nightfall and lands at dawn |
| Picks and shoots | once a second, or when its target is gone. First the nearest crow over the farm, at any height, the Magpie Queen too. Else the slug, spitter, risen mole or harvester pest inside the fence that is farther than 7 m (`TURRET.range`) from every turret, the one nearest a crop. Else it circles the middle at 6 m (`CROW.circleRadius`). From within 7 m, measured on the ground, it does 6 damage every 0.6 s, a tenth through armor (`TURRET`): two shots for a crow |
| Cannot | stagger (poise 0, as `TURRET.poise` says and why), so nothing it shoots can be finished, and its kills leave no material; get through armor; aim at a beetle, a mole under the ground, a nest or the saboteur; keep a pest from its meal; be in two places. It has one target and needs 5 s for 30 m |
| The saboteur | goes for the hangar as for any machine (phase 10). Once touched, every helicopter flies home and stands until a player mends the hangar (E, 2 s). In the air nothing reaches one: no glob, no charge, no dive. Phase 10's test stays true |
| More than one | at the sign, once the tower stands, with the farm's money: `nextPrice` (phase 17) from 1,500 with the lantern's factor of 1.5 (phase 6): 1,500, 2,250, 3,375, 5,065, 7,595. Never refused |

* **Why those prices.** A stage costs three times phase 9's money, 4,200 in all, what phase 9's three buildings cost together; the days are phase 9's. 1,500 is four scarecrow turrets' base price: a gun that is always where the gap is counts for several that stand still. The factor is 1.5 and not the turrets' 1.15, because ground and reach limit turrets and nothing limits these. The careful pair of phase 17 earns about 700 a round: the second is two rounds, the fifth eleven. All first guesses, for the simulated pairs.
* **Held, and where.** A helicopter is a defense, and one sent by a ping still is: its shots are never a player's. A raid may now be held, so home's target of phase 17 is run again with one on the farm. Only the home base has a hangar: it is what levelling the home base gives, and each place's nights are tuned without one. **What it costs.** The server: one moving body each, and once a second at most 35 pests against at most 80 turrets, 2,800 distances. Phase 17's script is run with three helicopters and must stay inside its budgets (tick 5 ms at the 95th, snapshot 16 kB/s). The wire: a helicopter travels like a crow, in a list `helicopters`, and fires `turretShot` events. The frame: body and rotor are one instanced model each, plus the lamp's ring: three draw calls for any number, and one merged model for the hangar.

## 3. A place is a row

Phases 18 and 19 made the moon. From here a place is one definition and no new system. It consists of:

| Part | Holds |
|---|---|
| `id`, `opensAfter`, `start` | its name in the save; the first that opens it (`held:moon` opens `water`); money, seeds and first crop, soil, `nightsFrom` |
| `ground` | phase 18's list: zones with prices and signs, plots, obstacles, ways in, the well, workbench, kitchen, crate and lane, notice board, compost heap, portal, spawn |
| `rule` | the numbers of the rules that exist: `far` and `shove` (phase 19), `flow` (section 4). Home has 1, 1 and none |
| `crops`, `dishes` | rows of `CROPS` and `DISHES` that name the place; at most three and four |
| `pests` | which known kinds come and from which round, who takes the crow's place in the night's plan and how many, its own kinds (at most two), its elite, its squads |
| `table`, `home` | its rows of `shared/unlocks.ts`, by its own rounds; what it sends home: rows of the home base level table, and what its firsts open |
| `look`, `words` | sky, ground, colors, models and sounds; its names for the well, the can and the van |

* **What is still code:** a rule no place has had (one function in `shared/places.ts`, read where gravity is read), the behaviour of an own kind, and the elite's patterns. Everything else is data. A place may not add a currency, a material, a screen, a kind of message, or anything in the save but its own `place:<id>` value and zeros for its crops and dishes. **Four tests loop over every place:** phase 18's layout test, the unlock table's two checks, the play script's three bands, and `heldNight`'s target on the place's rounds.
* **Rows opened by a level** (the guns, the hangar's sign, phase 19's drone) have a level and no round in `shared/unlocks.ts`. The two checks by round skip them, as they skip shop stock, and a third check allows a level one row.

## 4. The second place: under water

**Its one rule is the current.** One number and one direction in the definition: `flow` 3 m/s, running east. What is off its feet is carried. What walks, crawls, stands or is planted is not, and no straight shot is.

| What | Home | Under water |
|---|---|---|
| The dodge (`ROLL`), 3.9 m in 10 ticks | the same every way | 0.15 m more each tick along the current: 5.4 m with it, 2.4 m against it, and across it the farmer ends 1.5 m downstream. Safe ticks and cost as at home |
| A slug's lunge (0.35 s) and leap (0.45 s); a slug flat after one (0.9 s) | 3.5 m and 5.5 m; it lies where it landed | 1.05 m and 1.35 m more or less, by its way; flat, it drifts 2.7 m |
| A staggered pest (1.8 s) | stands | drifts 5.4 m, or to the first solid thing. A beetle is too heavy and stays |
| Lobbed things: shells, globs, clods | land where aimed | land 2.5 m downstream, by the wind's rule and function of phase 6; the ring shows the true spot |

* **What it asks that neither home nor the moon did: choose your side of the fight.** On the moon everything goes far, every way. Here every fight has a good side. Stand downstream of a slug and it drifts to the boot when it lies flat; stand upstream and it is carried out of reach (`FINISH.reach` 1.8). A stagger sweeps a pest 5 m off the crops, or onto them. A dodge with the current is the long way out, against it the short way in. One player knocks them loose, the other waits where the water brings them.
* **The tide,** from round 11: when the night has 96 s left the weed goes slack and a buoy bell rings; the flow falls evenly from 3 to nothing at 90 s (half of `NIGHT_SECONDS`) and rises to 3 the other way by 84 s. At dawn it runs east again. So the good side changes once, with 6 s of warning (`WAVE_WARNING_SECONDS`).
* **Where it lives.** `flowOf(farm, spot)` in `shared/places.ts` reads the place, the round and the clock, and is read where `gravityOf` is read. The client predicts its own dodge with it; the test runs a dodge on client and server to the same spot tick by tick, at the turn too. `flow` and the tide's round are first guesses. If drifting pests make nights too easy, the stagger's drift is halved before `flow` falls.

| What | Where and what |
|---|---|
| The valley, open from the start | x -19.6 to 19.6, z -9.8 to 9.8: 28 by 14 squares, long the way the current runs. Plots A (-11.2, 0.7), B (0, 0.7), C (11.2, 0.7) in one row: 36 tiles |
| Land | the shelf, 1,500, sign (-2.8, -9.2), z -21 to -9.8: plot D (-5.6, -14.7), with the luck of far plots (`FAR_GOLDEN_CHANCE`). The trench, 3,600, sign (2.8, 9.2), z 9.8 to 21: plot E (5.6, 14.7); the water stands still there and nothing is carried |
| Ways in, 3.2 m | valley: west (z 3.5), east (z -2.1), north (x 8.4), south (x -8.4). Shelf: north (x -8.4), east (z -15.4). Trench: south (x 8.4), west (z 15.4) |
| Stations | galley counter (-12.6, -7.7) with board and stoves 1.8 m apart; notice board (-7.7, -7.7); crate (-17.5, -4.9), the diving bell outside the fence at (-23.8, -4.9); the bubbler, which is the well (2.8, -6.3); workbench (12.6, -7); compost heap (-5.6, 5.6); portal (16.1, 7.7), the pair arrives at (14.6, 4.9) and (17.6, 4.9); rocks (7, -4.9) and (-16.1, 6.3); a wreck's ribs that shots fly over (5.6, 6.3) |

| Crop | Days | Seed | Worth | What it is for |
|---|---|---|---|---|
| **Sea lettuce** | 2 | 8 | 30 | the earner. It needs no airing: the chore it saves is time for the current |
| **Kelp** | 3 | 14 | 55 | what the harpoon is built from. Grown kelp is a net: what drifts along the floor stops at it, as at a wall |
| **Coral bloom** | 5 | 50 | 210 | the dearest crop anywhere, so the thieves' mark (`mostValuable`) |

* **Checked** with a small script, not with the real layout functions: everything fits the grid, the smallest gap between solid things is 1.8 m, and only the crate stands within 3 m of a way in, by the bell's gateway as at home. **The start** is phase 18's: round 1, 30 money, 12 sea lettuce seeds, soil 1, and `nightsFrom` 12, so slugs have 112 health on round 1 and home's caps from round 7. **Watering is airing:** the can holds bubbles from the bubbler; same rule, other words.
* **Worth.** A tile-day earns 15, 18 and 42 against the moon's 10, 12 and 28, and land costs half again the moon's. No byproduct, as on the moon: ammunition is carried in. **Four dishes** for the bell, which comes down at the van's time with the van's rules: sea salad (2 sea lettuce) 60, round 1; kelp rolls (2 kelp) 110, round 4; coral cup (1 coral bloom, 1 sea lettuce) 240, round 14; reef platter (one of each) 400, round 18.

| Kind | From round | What is new | Numbers |
|---|---|---|---|
| Slug, spitter, beetle | 1, 2, 8 | the drift above; a glob reaches 12.5 m downstream and 7.5 m upstream; a beetle marches facing into the current, so its soft back is the downstream side until the tide turns | home's |
| **Jelly,** its own. It comes with the current, over the fence and the walls | 7 | drifts in at the upstream end, 1.2 m up (`CROW.carryHeight`), sinks onto the dearest crop with a ring for 0.9 s (`CROW.markSeconds`) and eats it in 8 s. A jelly still afloat when the tide turns is carried out with nothing | 20 health, 1.6 m/s (`SLUG.maxSpeed`), no poise; every shot and the scarecrow turret reach it; leaves feathers |
| **Clinger,** its own. It cannot be shot off a crop, only knocked loose | 13 | clamps onto a crop and eats it in 16 s; clamped, every hit does a tenth, the musket's too, but takes its poise in full. Staggered it lets go and drifts belly up: the weak point. A drone's bump knocks it loose for 0.9 s | 60 health, 0.8 m/s, poise 16 (a spitter's); worth 2; at most 3 at once; leaves shell |
| **The Big Wobble,** the elite: a jelly two and a half times the size | 5, then every fifth | it only goes where the water takes it, at 1.2 m/s, along the row of plots, and the tide brings it back for a second pass. A crop under it for 2 s is gone. *Curtain:* stingers trail 4 m behind it: 20 damage and slow for 3 s (`SPITTER.globDamage`, `puddleSeconds`). *Pulse:* every 7 s its bell swells for 0.8 s, the weak point, then five blobs land in Old Ironback's ring (`IRONBACK.clods`), carried 2.5 m downstream. A burst or a hook moves it off its line: that saves the crops | 240 health (Old Longshot's); pays as home's elites do |

* **The plan and the table.** A jelly takes a crow's place: one from round 7, one more every 2 rounds, at most 4; a raid is jellies. Squads are home's, and *Bloom* (round 16): three jellies while the ground wave comes against the current, worth 3; *Shell line* (round 19): a beetle with two clingers behind it, worth 6, like `bait`. By its own rounds: 2 spitter, 4 kelp rolls, 5 the Big Wobble, 7 jelly, 8 beetle, 11 the tide, 13 clinger, 14 coral cup, 16 bloom, 18 reef platter, 19 shell line. Never more than two in three rounds, never three empty rounds in a row. Coral bloom seed is shop stock from round 8.
* **Held, and what comes home.** A full field is 43 crops (24 slugs and 4 jellies), so no night is held on the valley's 36 tiles. Phase 17's makes are built with this place's money. No turret can shift a clinger: the moon's drone is the answer, brought from another place. The target is phase 17's, read on these rounds; not run. Home gets the seeds, by phase 18's rule, at 16, 28 and 100, and with kelp the harpoon. `held:water` raises the home base level by one. Level 12's row waits for the place after this.

## 5. What the player sees

* The musket's line and its puff of spores; the coil's forked arc and three lights on its grip; the harpoon's rope. The hangar grows by stages with scaffolding. The helicopter's lamp is a ring on the ground, and its shadow shows what is under it. Under water: green light from above, weed that leans with the current and goes slack before the tide, bubbles from every dodge. Hover cards say what each gun and the helicopter are for and what they cannot do. The notice board says "New under water: the jelly." The book gets pages for all of it. Nothing new on the HUD; the forecast stays one line and never names the current.
* **Art on this machine:** `OpenBarn` and `Silo` (Farm Buildings) for the hangar and tower; `Flying/Squidle`, `Flying/Glub`, `Big/Fish` and `Blob/Fish` (Ultimate Monsters) to pick the jelly from, `Blob/GreenSpikyBlob` and `Blob/Cactoro` for the clinger; `Lettuce`, `Bamboo` and `Cactus` with their growing models (Nature Crops) for the crops; `Rock`, `Plant` and `Willow` (Ultimate Nature) for the floor. **Not on this machine:** any helicopter (the transport folder holds one model, the van), the diving bell and the wreck. A Quaternius vehicle pack has a helicopter and its ship or pirate kit the rest; the names are from memory and are checked on the site by whoever downloads them, by hand. The owner picks the helicopter, the jelly and the clinger from renders before steps 2 and 3. Nothing is drawn from primitive shapes.
* **For the owner to try, because it cannot be checked here:** whether a pest 16 m off is on the screen at all; whether 0.7 s of windup feels like aiming or like waiting; whether one key that cycles seven weapons is bearable; whether the helicopter hides what is under it; whether being carried by a dodge is fun; how any of it sounds.

## 6. Over the network and in the save

* **No new kind of message.** Crafting, buying and paying a stage use the messages they have, and travel is phase 18's `go`. A player gains `steady` and `charge`, sent with the players and never saved. An arc is one event with the ids it hit. **Version 20,** with step 1; later steps add fields with defaults on opening, as phase 5's steps do. Each kit's `weapons` gains `musket`, `coil` and `harpoon` at 0. `projects` gains the hangar at stage 0 and `tech` gains `helicopter` at 0. Three crops and four dishes add zeros to every count by crop and dish. The lists `helicopters`, `jellies` and `clingers` start empty and are sorted to "place" in phase 18's table. `EliteId` gains `wobble`. `place:water` is first written when the pair arrives. Each key that is rewritten is first copied to `<key>-before-version-20`.
* **Hard to undo:** the level a row opens at, once a pair has it; what is carried and what is not, once pairs have learned their side; that this place's crops give no ammunition; the hangar's squares, which are cleared once; the names of guns, crops, kinds and firsts. Prices can fall at any time and rise only for what is not bought yet.
* **Measured or simulated first. Step 1:** section 1's three checks, and that `flyShots` sweeps a ball's whole step of 2.2 m a tick. **Step 2:** home's `heldNight` with a helicopter, and phase 17's script with three. **Step 3:** the dodge test under lag; the bands on rounds 1 to 10; draw calls and triangles against home's 173 and 1.10 million. **Step 4:** the bands with the jelly and the clinger; the simulated pairs pay for the shelf by about round 7 and the trench by about round 12; section 4's target.

## 7. Order, each step can go live alone

1. **The guns.** The musket and the coil, with version 20, and the harpoon's rule behind its level, waiting for kelp.
2. **The hangar and the helicopter,** a stage at a time, then more of them.
3. **Under water, the ground and the rule.** The definition, the current without the tide, sea lettuce, sea salad, the bell, slugs. *After this step a pair that has held the moon can go down, feel a dodge carried, and learn its side of a fight.*
4. **Under water fills in.** Kelp and coral bloom, three dishes, both pieces of land, spitter and beetle, the jelly, the Big Wobble, the tide, the clinger, the table, `held:water`. The clinger and the tide are what wait for a later release if two days are not enough.

## 8. Not in phase 20

* **A third place,** or a second rule under water (air to breathe, swimming up, the dark). Section 3 says what a place is made of; one rule each, so that what is learned there can be read. Crows, moles, lifters and weather stay where they are.
* **A freeze or poison gun:** phase 12 has the frost bolt and the stink shell. **Blueprints, magazines or reloads for the new guns. A hook that pulls the shooter:** it would move a player by what a shot hits, which the client cannot predict. **A helicopter the player flies, one that carries a player or a crop, or one in another place.** A defense for the level 12 row: it waits for the place after this.
* **From other phases, one line each:** phase 18 gives the level table and travel; phase 19 gives `gravityOf`'s hooks, the drone and spark corn; phase 17 gives `nextPrice` with a factor and a `heldNight` that takes a place; phase 9 gives the project rule; phase 6 gives the wind's drift as a function; phase 10 lets its saboteur go for the hangar.

It costs about seven draw calls at home (the hangar, the helicopters, three held guns and the arc) and about fifteen under water, drawn in home's stead; not measured.
