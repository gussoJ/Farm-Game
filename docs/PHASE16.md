# Phase 16: the farmer, skills and looks

Built on phase 5 (its counters and firsts, the pages of the notice board, the slow part of the snapshot) and on phase 4's boots and belts. It is built third, after phases 5 and 21 (the order is in `docs/ROADMAP.md`). Its parts come from the owner's words of 2026-12-21 (`docs/handoff/playtest-2026-12-21.md`): character customization, and a bigger skill tree with skill points, "like actual person skills and upgrades like agility and other stuff you would see in a soulslike". That reverses the older rule "no skill tree". The direction's warning against upgrades that are only percentages still shapes it: three fifths of the tree are plain ranks, because the owner asked for them by name, and two fifths are knacks that change what a player can do. Numbers are starting values in `shared/tuning.ts`. Nothing here was played or simulated; section 3 says what must be before it goes live.

**The test for this phase:** by round 10 the two players of a pair have spent their points differently and each can say why; at least once a player pays to take points back after a night that went badly and spends them elsewhere, and has thought about the price; nobody has stopped dodging; and each knows their own farmer at a glance.

## 1. Where points come from

Points belong to the farm, and each seat spends them on its own tree. They are never stored: `pointsOf(book)` in `shared/skills.ts` counts them from phase 5's book. Both seats call it, so both always have the same number.

| In the book | Points |
|---|---|
| `nights` | 1 each for the first 20, then 1 for every second night |
| `threeStarNights` | 1 each |
| a first of four kinds: a pest kind beaten, an elite beaten, a place held (`held:`), a building stage finished (`stage:`) | 1 each |

* Other firsts (dishes, qualities, land, blueprints, things built, goals) pay nothing here: they are bought or cooked, and a goal has its own pay (phase 7). **Pace,** for a pair that earns three stars one night in four (phase 5's target) and beats each pest on its first round: 8 points on the morning of round 5, 17 on round 10, 24 on 15, **31 on round 20** (19 nights, 4 three-star nights, 8 firsts: slug, crow, spitter, beetle, mole, harvester pest, Old Ironback, the Magpie Queen), then about 41 on 30, 52 on 40 and 61 on 50, with the firsts of phases 9, 11 and 18 as they are dated. A pair with no three-star night has 27 on round 20. Until phase 8 is live its two pests are missing from the count.
* The tree holds 80 (`docs/SKILLS.md`). So at about round 20 a seat owns 31 of the 80, and a pair that never leaves home has 61 at round 50. Nights pay half after the 20th so that the tree is not full before about round 75. The 20 is a first guess. No place adds a branch of its own: none is planned, and the points other places pay are spent in the four.
* **An old farm** gets what its book proves, no more. A farm on round 13 that never ran phase 5 has `nights` 12 by phase 5's rule, so 12 points on its first morning. Slug, crow, spitter and beetle are firsts again within a night or two, 4 points more, Old Ironback on round 15, the Queen on round 20. The stars of rounds nobody counted are gone: it stays about 3 points behind a farm counted from round 1.

## 2. The tree, and how points are spent

**The full tree is in `docs/SKILLS.md`,** written on 2026-12-26 at the owner's wish. It is bigger than the tables below (four steps a rank, four knacks a branch, 80 points and not 60) and adds builds that give and cost something, hybrids, and a body that grows wider with health and taller with agility. Where that file and the tables and ceilings of sections 2 and 3 here differ, that file wins. What this section says of spending, of the morning's screen and of the price of taking points back stands.

Four branches. Each has three plain **ranks** of three steps, 1 point a step, and three **knacks,** 2 points each. A knack opens when the seat has already spent 3, 7 or 11 points in its branch. A branch holds 15 points, the tree 60. Three steps of a rank always give less than the gear or the weapon levels that do the same kind of thing. Every step size, the costs, and the 3, 7 and 11 are first guesses; the play script and the first evenings of play settle them (section 3). Skills change nothing a turret or a plant does. Handy, Homesteader, Mason and Snare (`docs/SKILLS.md`, sections 4 and 5) make the walls and glue traps a player places stronger, so phase 17's `heldNight` is run twice, with plain walls and with a Homesteader Mason's (155 health: 100, 30% more, and 25), and both runs must stay inside its target.

| Branch | Rank | Each step | At step 3 | Scaled from |
|---|---|---|---|---|
| Agility | **Wind** | 6 more stamina | 118 | `STAMINA.max` 100 |
| Agility | **Spring** | the dodge goes 0.2 m farther | 4.5 m | the 3.9 m of `ROLL.steps`; `GEAR_EFFECTS.grippyDodge` is 0.8 |
| Agility | **Stride** | sprinting at night costs 2 less a second | 10 a second | `STAMINA.sprint` 16 |
| Strength | **Grit** | 5 more health | 115 | `PLAYER_MAX_HP` 100 |
| Strength | **Heavy hand** | this player's shots take 10% more poise | a bolt 11.7, a burst 18.2 | `CROSSBOW.poise` 9, `MORTAR.poise` 14, `POISE.most` |
| Strength | **Second wind** | a finishing blow gives 3 more stamina | 34, one dodge | `FINISH.stamina` 25, `ROLL.cost` 34 |
| Aim | **Quick hands** | crafted weapons wait whole ticks less between shots, weapon by weapon (`docs/SKILLS.md`, section 2) | a level 1 crossbow 0.6 s | its 0.65 s; a wait is always a whole number of ticks |
| Aim | **Steady** | the doubled shot after a perfect dodge keeps 0.5 s longer | 3.5 s | `PERFECT.seconds` 2 |
| Aim | **Keen eye** | a weak-point hit does 0.1 more of its damage | 2.3 times | `WEAK_DAMAGE` 2 |
| Craft | **Sharp knife** | chopping takes 0.3 s less | 2.1 s | `CHOP_SECONDS` 3; the chef belt halves it |
| Craft | **Long arm** | planting, watering and picking reach 0.2 m farther | 3.0 m | `TILE_REACH` 2.4, up to `BUILD_REACH` 3 |
| Craft | **Mender** | one mend gives a wall 2 more health | 16 | `WALL.repairHp` 10 |

| Branch | Opens at | Knack | What the player can now do | The rule it bends |
|---|---|---|---|---|
| Agility | 3 | **Run and gun** | fire the Seed Shooter while sprinting | `isSprinting` in `shared/movement.ts` ends at any shot |
| Agility | 7 | **Vault** | dodge over the farm's own pumpkin and shell walls, and over nothing else | walls are solid to a dodge |
| Agility | 11 | **Flow** | spend the doubled shot of a perfect dodge on a dodge instead: one dodge costs no stamina and uses the shot up | `ROLL.cost` 34, `empowered` |
| Strength | 3 | **Lend a hand** | get a partner up in 1.4 s, and for 1 s nothing can hurt them | `REVIVE_SECONDS` 2 times 0.7; twice `HIT.safeTicks` |
| Strength | 7 | **Strong back** | walk at full speed with the mortar or the blunderbuss | `HEAVY_WALK` 0.9 |
| Strength | 11 | **Last stand** | once a night, the hit that would put this player down leaves 1 health | `hurt` in `shared/past.ts` |
| Aim | 3 | **Tumble load** | come out of a dodge with the weapon in hand ready | the wait between shots runs on through a dodge |
| Aim | 7 | **Spotter** | mark an enemy for the partner by hitting its weak point: 4 s, a fifth more from the partner | the marker's rule, `markerSeconds` 4, `markerShare` 1.2 |
| Aim | 11 | **Sharp shot** | the doubled shot after a perfect dodge goes through armor | `armored` 1, as phase 4's slug shot |
| Craft | 3 | **Short rows** | pick two ripe crops of a kind side by side at once | `ROW_LENGTH` 3 |
| Craft | 7 | **Long pour** | water three tiles in a line with one pour, from the same can | `water` in `shared/actions.ts` wets two |
| Craft | 11 | **Trapper** | lay glue traps at night | `canBuildDuring` in `shared/structures.ts` allows only walls |

**Spending and taking back.**

* **Only on the morning's summary screen** (the owner, 2026-12-26): there the tree is read, points are spent and points are taken back. It cannot be opened by day, at dusk or at night, and it is no page of the notice board. The page works on a draft, and closing it sends one message, `skills`, with the seat's whole tree as two short lists of numbers (section 6).
* **Taking a point back costs money** (the owner, 2026-12-26), so a rich farm cannot rebuild a farmer every morning for nothing, and a full reset stays within reach. Each step taken back costs `RESPEC.base + RESPEC.perRound × round` money, at most `RESPEC.most`: 5 + the round, at most 30 (it stops growing at round 25 on purpose, so that a full reset stays within reach). So one point costs 15 on round 10 and 25 on round 20, and a whole tree taken back costs 255 on round 10 (17 points), 775 on round 20 (31 points) and 1,830 on round 50 (61 points). The average pair of `shared/pairs.test.ts` earns about 470 a round from round 11, so a full reset is half a round of earning on round 10 and just under four on round 50, and a single point is small change. It is paid from the farm's money, which both players share, so the draft shows the price before the page is closed and the partner sees the line "Ann rebuilt her skills: 75." Spending points is always free. These three numbers are first guesses, to be weighed with the simulated pairs: the test is that a full reset never costs more than four rounds of the average pair's earning up to round 50 (61 points), and never less than half of one from round 10 on.
* The server takes a tree whole or not at all (`legalTree`): known names, steps within their most, a cost within the farm's points, and each knack's branch holding its 3, 7 or 11 without that knack and the later ones.
* A tree belongs to its seat, as `Kit` does: whoever sits there next has it. Health and stamina follow the new most at once, and dawn fills health as ever. If a later change of numbers leaves a seat with more spent than the farm has, its tree is emptied at dawn, free of charge, and the morning says so in one line.

## 3. Ceilings, boots and belts, and what is checked first

**Hard ceilings.** One test in `shared/skills.test.ts` builds every full tree with every pair of boots and belt and fails if one of these breaks.

* **Health is at most 115.** Three lunges (`SLUG.lungeDamage` 45) still put anyone down, and so do two lunges and a crow's dive (25). No skill lowers damage taken, heals over time or raises `REVIVED_HP`. Last stand works once a night; a night it saved still earns phase 5's Standing star, which step 2 weighs.
* **A full bar is three dodges, never four.** Today 100 gives three, because the third is let through at 32 (`ROLL.leniency`). A fourth needs 133; the most is 118. What Wind buys is the next dodge 0.5 s sooner and a longer sprint.
* **No skill touches** the dodge's safe time (`ROLL.safe`, 0.3 s), its length in time, its cost, or the perfect dodge's 0.18 s (`PERFECT.before`). Flow frees a dodge only after a perfect one. **No skill adds speed on foot.** That is the light boots' job. The fastest farmer stays at 7.56 m/s (`SPRINT_SPEED` times `lightSpeed`).
* **One bolt never staggers a healthy slug** (11.7 against 12): a stagger still takes two hits or a perfect dodge. A dodge is at most 5.3 m (`ROLL_MOST`), and chopping takes at least 1.05 s.

| Skill | Boots, belt or blueprint | Together |
|---|---|---|
| Spring | grippy boots | they add: 3.9 + 0.6 + 0.8 = 5.3 m, in the same 0.5 s |
| Strong back | light boots | they multiply: 5.18 m/s with a mortar in hand |
| Lend a hand | medic belt | the shorter time counts, 0.8 s. The belt's 30 health and the knack's safe second both apply |
| Sharp knife | chef belt | the belt halves what the rank leaves: 1.05 s |
| Mender | builder belt | the belt makes a mend free, the rank makes it bigger. Both apply |
| Heavy hand | hunter belt (phase 7) | the belt takes half an enemy's own poise, which no rank raises |
| Spotter | marker blueprint | one mark. A second starts it again and never adds a share |
| Sharp shot | slug shot blueprint | both ignore armor. Nothing doubles |
| Spring, Vault, Flow | spring stock blueprint | a throw is not a dodge (`thrown`): no skill changes it |
| none | ammo belt, muddy boots, botanist belt (phase 7) | they meet no skill |

**Before it goes live.** (1) The ceilings test. (2) Prediction: the movement tests and `shared/fuzz.test.ts` run with every legal build, client and server end each move on the same spot, and no dodge over a wall leaves anyone outside open land or shut in. (3) The play script (`npm run play`), whose pairs are taught to spend points from a fixed list: with 30 points in agility and strength at round 20, and with none, both pairs stay inside the crops-lost band of `docs/PHASE1.md` section 5 and the health and someone-down band of `docs/PHASE21.md` section 1, and three stars stay at about one night in four. If a build makes nights too easy, steps shrink. Nights never grow for it.

## 4. Looks

Looks belong to the person, not the seat. The parts come from the CC0 pack the farmer is already from. It holds eleven characters on one skeleton (62 bones, the same names in the same order, 24 clips; checked for this plan), each cut into head, body, legs and feet. **It has no loose hats and no loose hair: every head has its own.** So hat and hair are one choice, the head. The "cosmetic hats" that stood in `docs/IDEAS.md` are these heads.

| Choice | How many | From |
|---|---|---|
| Head | 8: the straw hat of today, a hard hat with a moustache, a mohawk, five heads of hair | Farmer, Worker, Punk, Adventurer, Beach, Casual, Hoodie, Suit |
| Top | 8 | the same eight bodies |
| Trousers | 8, each with its own shoes | the same eight legs and feet |
| Skin; hair with brows and moustache | 6 tones, five of them new colors; 6 hair colors, from the palette and the ink | `Skin`; `Hair`, `Eyebrows`, `Moustache` |
| Top color, trousers color | 10 each: the palette's twelve without grass and soil | the part's largest material; its other materials keep fixed partners |

* **A woman** (the owner, 2026-12-26). The pack on the build machine is the men's. Its sister pack, the women's modular characters from the same CC0 maker, is said to share the skeleton; it is downloaded by hand (scripted downloads were refused before) and checked bone for bone before anything is promised. Then a first choice, **body: man or woman**, picks which eight heads, tops and trousers the rows above offer, and every color row works on both. If the skeleton differs, the women's clips are converted too and the farmer's file grows; step 4 measures it.
* **Hair and clothes each change on their own.** With the women's pack in, a head is still one piece with its hair, so "hair" is the choice of head and its hair color; tops and trousers are their own rows, as above.
* **Funny things to wear** (the owner, 2026-12-26), free like every look, each made from models the game already has, so they read at once: a pumpkin worn as a head, a cooking pot as a helmet, a slug sitting on the hat, a crow perched on the shoulder, the scarecrow's sack as a mask, the beach shorts and the suit and tie of the pack on a farm at night, and the king's crown and robe and the knight's armor, which stop being kept back. About ten to start, as rows of the head and top lists. None changes a number or hides the belt, and the ring at the feet still tells two farmers apart.
* **Kept back:** the space suit (phase 18 opens it at home base level 2), and the Adventurer's backpack, which hides the belt. An earned part names the first that opens it, and that is the whole rule for earned looks. Boots that are worn (phase 4) are drawn over the shoes, as now.
* **Where.** On the title screen under the name, on the two farmers that already stand there. And at a **mirror** on the notice board's post: E opens the board, the page "Mirror" shows the same choices. It takes no ground, so no old farm has anything in its way. Not at night. No pack on the build machine has a mirror: it is put together from kit pieces, as the scarecrow was, and the owner picks from renders.
* **Sent and checked.** The look is eight small whole numbers, and the partner sees it. The browser keeps it beside the name and sends it in `join`; the mirror sends a `look` message when its page closes. `cleanLook` on the server takes each number only if it is in its list and, for an earned part, if the book has its first. Anything else, or no look at all from an older client, becomes the seat's own default: the carrot farmer on seat one, the blueberry farmer on seat two, exactly today's two. Nobody is refused for a look.
* **Told apart.** The defaults differ by seat. Pings and the partner arrow keep their seat colors. The ring at a player's own feet (`client/src/scene/ownMark.ts`) shows today when the partner is within 2.2 m; when the two looks have the same head, top and top color, which is what shows from above, it stays on all the time. Nobody's choice is changed.

## 5. What the player sees

* The morning screen always has one line, "Skills", which reads "2 skill points to spend" while points are unspent. It opens the tree, to spend points or to take them back, and nothing else does: not the notice board, and not by day or at night (the owner, 2026-12-26). Nothing is added to the HUD. The page has four columns. A rank is four pips, a knack a tile that says "3 more points here" until it opens. A hover card gives the plain number: "Dodge 4.1 m, not 3.9." A second tab shows the partner's tree, read only. The stamina line and the health bar grow with Wind and Grit. Skills put nothing else on the farmer. Each knack has one cue from what is there: dust on the wall a dodge clears, the marker's mark, the perfect dodge's ring in red for Last stand.
* One row in the unlock table: the tree, round 2, when the first point comes. Knacks are bought, like shop stock, and are not rows. Phase 5's test has room for it there: its check for too much at once does not count what phases 1 to 4 already bring (`docs/PHASE5.md`, section 3).
* **For the owner to try, because it cannot be checked here:** how a 5.3 m dodge feels and whether it clears a beetle's lane too easily; whether the eight heads read from above at night; worn boots on the other shoes; the tree page on a small screen; the sound of Last stand.

## 6. Over the network and in the save

* **Prediction.** `bodyOf(outfit, skills)` in `shared/` gives what movement and the trigger need: speed, dodge meters, most stamina, sprint cost, wading, heavy walk, the wait between shots, and Run and gun, Vault, Flow and Tumble load. It takes the place of the `boots` argument of `stepTick`, `advance` and `stepPlayer` and of `boots()` in `client/src/net/prediction.ts` and `walker.ts`. The same body is read in `shared/past.ts` (`hurtPlayers` sums the dodge's steps, `hurt` throws, `dodged` caps stamina), `shared/actions.ts` (the kick's health and stamina), `shared/combat.ts` (revive), `shared/farming.ts` (a find's healing) and `endNight` (dawn's fill). Every wait it gives is a whole number of ticks (`docs/SKILLS.md`, section 2), because the server's trigger fires on whole ticks and the client's keeps exact time. The client builds it from its own seat in the view before it moves. Trees change only in the morning, when nothing hunts anyone. Flow reads `empowered`, which the server sets: a dodge pressed before the client has heard of it is predicted as paid and then corrected, as the perfect dodge's 34 stamina is today.
* **`skills`** is a new named part of the slow part: both seats' trees, about 600 bytes as JSON (an estimate), sent alone when one changes and in the welcome view. Points are not sent: the client counts them from `book`, which goes out at dawn. **Looks** ride on `Player`, like the name: sent whole to whoever joins, then only when changed, and never saved. **Two new messages,** `skills` and `look`, each go out when a page closes: one or two a day. The `skills` message carries the tree as two lists of numbers, `{"type":"skills","r":[twelve step counts in the order of RankId],"k":[places in KnackId]}`, 91 characters with everything bought: the server drops a connection that sends more than 256 (`MAX_MESSAGE_LENGTH`), and the fullest tree by name is 372. `parseClientMessage` checks each number; the saved tree keeps its names. A test sends the fullest legal tree and it is under `MAX_MESSAGE_LENGTH`.
* **Version 8.** It adds `skills`, one tree for each seat, empty. It is a field of its own beside `second` and not inside `Kit`, because `second` rides in the header; `seatFarm` turns it with the kit, so a rule run as a seat reads its own tree as it reads its own `outfit`. The old save is kept as `save-before-version-8`. Phase 18 moves it to what the pair owns everywhere.
* **Hard to undo:** the names of the ranks and knacks stay in saves, and a name that is gone is dropped on opening with its points given back. Lowering what the book pays, or the ceilings, takes something from somebody. Part numbers live in browsers; one that is gone falls back to the default.

## 7. Order, each step can go live alone

1. **Points and ranks:** version 8, `pointsOf`, the `skills` part and message, `bodyOf`, the twelve ranks, the ceilings test, the page and the morning's line.
2. **The knacks of agility and strength,** with the prediction checks of section 3.
3. **The knacks of aim and craft,** and the play script's run.
4. **Looks:** the parts converted by `tools/models`, the woman's body, the funny things to wear, the title's panel, the mirror, `cleanLook`, the ring. It needs none of steps 1 to 3 and can be built beside them.
5. **The weapon that only drops** (section 9). It needs none of steps 1 to 4.
6. **Rare things to wear that only drop** (section 10). It needs step 4's lists of parts and step 5's roll.

The phase is about three and a half days, with a day for the rare things to wear on two bodies (the owner, 2026-12-27); without them two and a half: the tree a day and a half with the builds and the body of `docs/SKILLS.md` (its section 9 has the tree's own order of work), the looks and the dropped weapon half a day each.

## 8. Not in phase 16

* **A fifth branch:** not planned; an idea for after phase 20. **Experience for a kill, or more points for one seat than the other.** Points are the farm's, so no one plays for their own count.
* **More damage on every shot, armor, healing over time, speed on foot, a longer safe time or a wider perfect dodge.** Health stays modest and the dodge stays the answer.
* **A kick as an attack of its own:** a new verb with its own pictures and sounds, an idea for later. **A wait for taking points back, or a price for spending them:** only taking back costs (section 2). **Saved builds to switch between:** a tree is few enough clicks.
* **Looks that are sold, or earned beyond the one row phase 18 names and the rare things of section 10:** a look is the person's and money is the farm's.
* **Names over heads and emotes:** two players know each other, and pings already talk. **A new look for the scarecrow turret:** it keeps the farmer's old shirt. **A third piece of gear to wear:** that is question 5 of `docs/ROADMAP.md`.

It costs one draw call, the mirror. A farmer stays one merged mesh: at most 8,660 triangles (the heaviest head 3,620, top 3,528, trousers with shoes 1,512) where today's has 5,476, so 6,368 more for two, against 1.10 million measured. The farmer's file holds eight characters' parts where it held one, about 49,900 triangles for 5,476; it is 1.15 MB today, and its new size is measured in step 4 against a budget of 2.5 MB, a guess.

## 9. A weapon that only drops

Added on 2026-12-26 from the owner's words (`docs/handoff/playtest-2026-12-26.md`): "one weapon that has a small % chance of dropping from every kill that percent chance should change based on how many enemies there are in the round so that it stays about the same consistently. it should be about 5% each round overall. the weapon should be a pink dildo that you swing as a sword."

**The test for this step:** most pairs have never seen it by round 10, the pair that finds it talks about nothing else that night, and it is a real choice against the four weapons, not a better one.

* **The chance.** A night's plan names how many pests it brings, `N`: what `startNight` in `shared/phases.ts` counts at nightfall from the plan's waves with `countOf` (`slugsToCome + crowsToCome`, squads and the elite included). It is kept on the night for the roll, and crows the Queen calls roll at the same chance. `enemiesTonight` is not that number: it is counted before the night's kind, its squads and its elite are in. Each pest that dies that night, whoever or whatever killed it, rolls the farm's random number against `1 − (1 − RARE_DROP.perNight)^(1/N)` with `RARE_DROP.perNight` 0.05. So a night of 6 pests and a night of 38 both give one chance in twenty if every pest dies, and a little less when some eat and leave. On average it is found once in about twenty nights. A test runs ten thousand nights of 3, 12 and 38 pests, and of a swarm night's 40, and finds a drop on 4.5% to 5.5% of them.
* **The drop** lies where the pest died, pink and wobbling, with a ping of its own that both players hear, until dawn. One that nobody picked up by dawn goes to the player nearest to it then, because dawn comes five seconds after the last pest is gone (`DAWN_AFTER_LAST`). Whoever walks over it has it: it is a thing to carry, so it belongs to that player (own things) and goes with them through the portal. A second one found by the same player raises it a level, to 3, as crafting a weapon again does. When both players own one at level 3 it drops no more.
* **The weapon.** A pink dildo, swung as a sword: the game's first weapon without a shot. It is drawn as a toy, cartoon-shaped and rubbery, in the palette's pink, and it wobbles and squeaks; nothing about it is anatomical. It needs no ammunition and is chosen with key 3 like every weapon a player owns.

| | Level 1 | Level 2 | Level 3 | Scaled from |
|---|---|---|---|---|
| Damage to everything in the swing | 10 | 13 | 16 | a bolt does 9 to one pest (`CROSSBOW.levels`) |
| Reach and arc | 2 m, a quarter turn | the same | the same | `FINISH.reach` 1.8 |
| Between swings | 0.45 s | 0.45 s | 0.4 s | the Seed Shooter's 0.3 s |
| Poise | 6 | 6 | 6 | half a slug's 12 (`POISE.most`): the second swing staggers |
| Shove | 0.6 m | 0.6 m | 0.6 m | a burst's at its edge (`KNOCKBACK.edge` since phase 21); a thief at its crop is thrown as by every weapon (`STEALING.knock`) |

* **What it costs in handling:** it only reaches what is close enough to lunge at the player (a slug strikes from 3.8 m), so every swing is taken inside the danger. It hits no crow that is not diving and gets through no armor. Poise 6 keeps phase 16's ceiling: one hit never staggers a healthy slug.
* **In the rules** it is a `Gun` with no shot and a new act, `swing`: the hit is judged on the server against what the player saw (`shared/past.ts`), as the boot's finishing blow is, and the client shows its own swing at once (`client/src/net/early.ts`). One new event, `swung`. The level lives in the seat's `Kit` beside the crafted weapons, so the save gains one zero for each seat in this phase's version 8 and no new version.
* **In the book** (phase 5) it is a grey shape under gear from the first day, with the line "Something rare. Pests drop it, now and then." It is no row of the unlock table: nothing dates it.
* **The model** is made by `tools/models` from a turned shape, as the slug's body was shaped, not taken from a pack; the owner picks from three renders. **The sounds** come from the synth: a rubbery whoosh, a squeak on a hit, a fanfare when it drops.
* **First guesses:** every number in the table. `shared/killTimes.test.ts` gets the weapon: at each level it may not kill a lone slug faster than the blunderbuss of that level does up close. The play script's pairs carry it for ten nights and stay inside the crops-lost band of `docs/PHASE1.md` section 5 and the health and someone-down band of `docs/PHASE21.md` section 1.
* **Not in this step:** other weapons that drop, a second melee weapon, blueprints for it, a way to buy or craft it, and a setting that swaps its model. With it the game is no longer one for young children; that is the owner's choice.

## 10. Rare things to wear that only drop

Added on 2026-12-27 from the owner's words (`docs/handoff/playtest-2026-12-27.md`): "some very unique things that are very silly that can be very rare to drop from killing enemies that can then be worn. examples include a chicken suit, a unicorn horn and anything else you can think of. ideally have a few be inappropriate to get some laughs such as a gimp suit and fake pink penis for a peg leg". A fresh reader checked this section against the other plans and the code of phase 5 the same day, and it was mended once from what the reader found.

**The test for this step:** the pair that finds one puts it on the same morning and laughs; about half the pairs have found their first by round 25 and nobody has them all by round 100; and nobody takes one for a thing that helps in a fight.

Sections 4 and 6 speak of a look of eight numbers and of every look being free. With this step a look is nine numbers, and these eleven things are found, not free.

**The roll and the crate.**

* **The chance** is the dropped weapon's rule with a number of its own (section 9): each pest that dies rolls against `1 − (1 − RARE_WEAR.perNight)^(1/N)`, with `RARE_WEAR.perNight` 0.03, so a night gives about one chance in 33 whatever its size. It is a second roll, made after the weapon's, so a night can bring both. It is not made while a crate already lies on the farm, or once both seats have all eleven: a night brings one crate at most. If the rules can give the two rare rolls a random stream of their own, they get one, so that no other roll of a night moves.
* **How rare that is.** A pair has found its first by round 20 on 44 farms in 100, by round 25 on 52 and by round 50 on 78; one pair in twenty has none by round 100. By round 100 a pair has opened three crates on average, so each player has one or two of the eleven; one player who opened every crate would need about 370 nights for all eleven, and both players about 730. A test runs ten thousand nights of each of 3, 12, 38 and 40 pests, each on a farm that has found nothing, and finds a crate on 2.4% to 3.6% of them.
* **The crate** is small, tied with a pink ribbon, and hops where the pest died, with a sound of its own (a rubber chicken's squawk, from the synth), so that nobody takes it for the weapon. Whoever walks over it opens it. **What is in it is chosen when it is opened:** one thing its opener does not have yet, picked evenly by the farm's random number. So nobody finds a thing twice, and each player can in time find all eleven. A player who has them all opens a crate for the partner.
* **A crate nobody opened by dawn goes to the player nearest to it then,** as the dropped weapon does. Dawn comes five seconds after the last pest is gone (`DAWN_AFTER_LAST`), and that pest may have died to a turret across the yard or over the well. The morning then says "A crate was left in the field. Ann got it: the chicken suit."
* **A find is its finder's alone** (the owner, 2026-12-27: "Finder only"), as the dropped weapon is and as the rule for own things has it. It is kept with the seat, like the weapon's level: a short list of ids in the seat's `Kit`, so whoever sits there next has it, and the partner sees it worn but cannot wear it. This is the one earned look that is not opened by a first (section 4): `cleanLook` takes a rare part only if the seat's kit holds it. Both players read the line "Ann found the chicken suit. Only Ann can wear it." The book still gets a first, `found.<id>` (its firsts are written `kind.name`; the ids are in the table), the first time anyone on the farm finds that thing, for its page; it pays no skill point, as section 1's four kinds stand.
* **In the rules and the save.** Each seat's `Kit` gains its list of found things, empty, inside this phase's version 8 (as the dropped weapon's level is), never a later version. The crate lying on the farm is saved with the farm, as everything between two ticks is: as a new kind of the finds the farm already holds if that fits, else as one more field inside version 8. New on the server are the roll, opening by walking over it (a find of today needs E), the crate going to the nearest player at dawn, and two events, `rareDropped` (where) and `rareFound` (who, what), from which the book's counting writes the first.

**Wearing them.**

* **In two ways.** A **suit** is rows in the lists of heads, tops and trousers (section 4), found whole and worn piece by piece, so a chicken's head goes with the suit and tie. An **extra** is one small thing worn over any outfit, one at a time: the look's ninth number. An older client that sends eight wears no extra and still plays.
* **Both bodies.** A woman is a skeleton of her own (`docs/PROGRESS.md`, "Art sources"), so every suit part is made and bound once for each body, and every extra is placed once for each. If the woman's body is not built, they are made for the man only.
* **Where an extra sits.** Each row of the list of heads carries one point, its top, and each row of the list of tops one for the back and one for the seat; an extra is put there, so a horn stands on a pumpkin as on bare hair. A suit is shaped so that the belt at the hips still shows.
* **Colors.** A rare part keeps its own colors: the rows for the top's and the trousers' color do nothing on it. For the ring at the feet (section 4), two looks with the same head and the same rare top count as the same whatever their color numbers say.
* **The pink peg leg** is the one extra that takes something away: when the farmer's parts are merged, the triangles bound to the left lower leg, foot and toes are left out, and the toy's base closes the knee. The left boot is not drawn, and the fallen trousers bunch round the right ankle only.
* **On another farm,** or on another seat, a rare part that seat has not found becomes the first row of that body's own list, and an extra becomes none. The browser keeps what the player chose, not what the server made of it, so an evening on a friend's farm takes nothing away at home.
* **At the mirror** a found thing is a row like any other, and the extras have a row of their own. What is not found yet is not shown; one line under the rows says "3 of 11 rare things found. Pests drop them, now and then.", counting the player's own. The browser keeps, for each farm code, what its own seat had found when it was last there, and the title screen offers those for the code that is typed.
* **In the book** they are no rows of the unlock table (eleven on one day would break phase 5's check for too much at once). Its Field and kitchen tab gets one heading, "Rare things": what either player has found, by name and picture, then one grey question mark with the line "Something rare. Pests drop it, now and then." A thing found on the farm for the first time lights the Book button's gold dot.
* **Only looks.** None changes a number, the space a player takes up, what a pest can hit or how a farmer walks. The farmer's changing body (`docs/SKILLS.md`, section 8) scales them like everything worn.

**How they are drawn:** as the dropped weapon is. Each is a cartoon costume or a toy, made by `tools/models` from models the game has and from shapes it turns or cuts itself; nothing anatomical is modeled anywhere. The farmer is one material with colors on its corners and no picture on it, so shine, hearts, buckles, a zip and a horn's spiral are shapes and colored faces. With them, as with the weapon, the game is no longer one for young children; that is the owner's choice.

| Thing | Its id | Worn as | What it is | Made from |
|---|---|---|---|---|
| **Chicken suit** (the owner) | `chickenSuit` | suit: head, top, trousers | a round feathered body, a hood with a comb and a beak, yellow feet | shaped as the slug's body was |
| **Gimp suit** (the owner) | `gimpSuit` | suit: head, top, trousers | black from head to toe, buckles, a zip for a mouth | a body of the pack painted black, a smooth hood, buckles and zip as shapes |
| **Fig leaf** | `figLeaf` | suit: top, trousers | nothing but one big leaf, front and back | a part of the pack painted in the skin tone, a leaf cut as a shape |
| **Fallen trousers** | `fallenTrousers` | trousers | trousers round the ankles and boxer shorts with hearts | a pair of the pack's trousers, cut; the hearts as colored faces |
| **Tomato bikini** | `tomatoBikini` | top | two tomato halves and a vine | the tomato crop's fruit, a vine as a turned shape, on a top painted in the skin tone |
| **Unicorn horn** (the owner) | `unicornHorn` | extra, on the head | a spiral horn in cream and pink, through any hat | a turned shape |
| **Pink peg leg** (the owner) | `pegLeg` | extra, the left leg | the left leg from the knee down is the pink toy of section 9; it squeaks now and then as it walks | the dropped weapon's own model |
| **Plunger** | `plunger` | extra, on the head | a plunger stuck on top of the head | a turned shape |
| **Halo and wings** | `haloWings` | extra, on the head and the back | a gold ring over the head and two small white wings | a turned ring; the crow's wings, cut off by their bones and painted white |
| **Underpants hat** | `underpantsHat` | extra, on the head | a pair of white underpants worn on the head | a turned shape, cut |
| **Whoopee cushion** | `whoopee` | extra, on the seat | tied to the seat of the trousers; a dodge sets it off, quietly, and not more than once in five seconds | a turned shape; the sound from the synth |

* **A bare body does not exist in the packs:** the clothes are the surface. The nearest is a clothed part painted in the skin tone (the men's Beach body is nearly all skin already; the women's pack has none like it). So the fig leaf and the tomato bikini are built only if that painted part reads as a doll and not as a painted shirt, on both bodies; if not, they are left out and the owner is told.
* **Budget.** The rare parts live in a file of their own, loaded only when a look on the farm needs one, at most 400 KB (a guess, to be measured). A suit part is no heavier than the heaviest pack part of its kind, and an extra is at most 600 triangles, merged into the farmer's one mesh: so the most a farmer can be grows by 600 over section 8's count. No draw call is added: the crate is one more kind in the batch the game's small things are drawn with.
* **First guesses:** the 0.03, and the seven things the owner did not name. They can be struck or swapped until this step goes live; after that, rows are only added, because a first stays in saves and a row's number stays in browsers. **Not in this step:** a rare thing that is sold, traded between farms or crafted; one that changes a number; more than one extra at a time; a setting that hides them.
* **For the owner to decide or look at:** whether one night in 33 is rare enough or too rare (three crates for the pair by round 100, so one or two things each, now that a find is the finder's alone; one pair in five has seen none at round 50; raising `RARE_WEAR.perNight` to 0.06 makes it six crates by round 100); all the things on both bodies in one picture, by day and at night; and whether the whoopee cushion is funny for a whole night or only once. In a play-test a crate will seldom be seen (28 pairs in 100 by round 12), so the builder leaves pictures of every thing.

## 11. Decided while building

Phase 16 was built on 2026-12-29 and 30 by two lines of builders side by side, joined, read by three fresh readers and repaired once. `docs/SKILLS.md` carries the tree's numbers as they stand; this is what else changed against the sections above.

* **Health from skills is small** (the join): Grit 2 a step and the Tank 2 more, 110 at most, so two lunges still put anyone down; Last stand opens at 15 points and Shoulder at 11. With the plan's numbers a pair with 30 points had someone down on 8% of nights around round 20 (34% without a point); with these, 26%.
* **Tumble load** loads only in a perfect dodge (the repair): of any dodge it made a dodge a reload.
* **Last stand and the Pink Wobbler are as planned and wait for the owner:** Last stand in both seats reads 17 to 19% of nights with someone down around round 20; the Wobbler at level 3 in both hands 44 to 48%, and from 1.5 m it kills a lone slug quicker than the blunderbuss.
* **Points:** 8, 16, 23 and 29 on rounds 5, 10, 15 and 20 with the six pests the game has; the plan's 31 comes with phase 8's two.
* **Older clients:** a client says `knows: 16` in `join`; one that does not (the live phase 21 client, or a tab left open) is sent none of this phase's new events and neither the toy nor a crate (`shared/older.ts`). Every later phase raises the number.
* **Looks:** eight men and eight women (her heads: Casual, Worker, Punk, Adventurer, Formal, Soldier, Medieval, Witch, and the straw hat), all ten funny things on both bodies, the mirror a sun of carrots on the board's post. The two farmer files are 2.38 MB together after twelve clips nothing plays were left out (budget 2.5 MB). The look may be sent at any hour, because the mirror hands it over as nightfall closes it.
* **The dropped weapon** is the "Pink Wobbler", id `wobbler`; a swing uses the trigger's message. **Rare things:** all eleven on both bodies, each with an icon of its own drawn by the icon tool (the owner allowed it on 2026-12-30); the crate goes to the nearest player at dawn.
* **Saved inside version 8:** the trees, the Wobbler's level and the found things for each seat, a wall's or trap's own most (`most`), a pot's speed, damaged walls in stock (`chipped`).
* **Dodges** were corrected on the player's own screen in almost every dodge since phase 21 or before (the server dated a move from rest one tick early); mended in the client's prediction.
* **After the critic** (2026-12-31, `b16-fix` and `b16-polish`; the rules did not change):
  * The checks had named a player who was pulled back to where a key was pressed. It was mostly a false alarm of the play script, which took turning round for it; points have nothing to do with it. One real fault, older than this phase, was behind the rest: after the server stood still for a moment, the client went on dating its moves by the old clock and every later turn waited. It sets its clock anew now.
  * The morning after a find has a line for it. Its finder's opens the mirror, which the morning's book carries as a second page; the partner reads who found it. Two finds by one player in one night: the line names the first, and both are in the mirror.
  * Health is said in hits too: "Two lunges in a row still put you down."
  * After a night somebody went down, the Skills line ends with what a point taken back costs.
  * The partner's tree is said of them, not of you; the colors of a piece that has its own are hidden; whoever rebuilt reads it as well.
