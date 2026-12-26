# Phase 16: the farmer, skills and looks

Built on phase 5 (its counters and firsts, the pages of the notice board, the slow part of the snapshot) and on phase 4's boots and belts. It is built second, right after phase 5 (the order is in `docs/ROADMAP.md`). Its parts come from the owner's words of 2026-12-21 (`docs/handoff/playtest-2026-12-21.md`): character customization, and a bigger skill tree with skill points, "like actual person skills and upgrades like agility and other stuff you would see in a soulslike". That reverses the older rule "no skill tree". The direction's warning against upgrades that are only percentages still shapes it: three fifths of the tree are plain ranks, because the owner asked for them by name, and two fifths are knacks that change what a player can do. Numbers are starting values in `shared/tuning.ts`. Nothing here was played or simulated; section 3 says what must be before it goes live.

**The test for this phase:** by round 10 the two players of a pair have spent their points differently and each can say why; at least once a player takes points back after a night that went badly and spends them elsewhere; nobody has stopped dodging; and each knows their own farmer at a glance.

## 1. Where points come from

Points belong to the farm, and each seat spends them on its own tree. They are never stored: `pointsOf(book)` in `shared/skills.ts` counts them from phase 5's book. Both seats call it, so both always have the same number.

| In the book | Points |
|---|---|
| `nights` | 1 each for the first 20, then 1 for every second night |
| `threeStarNights` | 1 each |
| a first of four kinds: a pest kind beaten, an elite beaten, a place held (`held:`), a building stage finished (`stage:`) | 1 each |

* Other firsts (dishes, qualities, land, blueprints, things built, goals) pay nothing here: they are bought or cooked, and a goal has its own pay (phase 7). **Pace,** for a pair that earns three stars one night in four (phase 5's target) and beats each pest on its first round: 8 points on the morning of round 5, 17 on round 10, 24 on 15, **31 on round 20** (19 nights, 4 three-star nights, 8 firsts: slug, crow, spitter, beetle, mole, harvester pest, Old Ironback, the Magpie Queen), then about 41 on 30, 52 on 40 and 61 on 50, with the firsts of phases 9, 11 and 18 as they are dated. A pair with no three-star night has 27 on round 20. Until phase 8 is live its two pests are missing from the count.
* The tree holds 60 (section 2). So at about round 20 a seat owns half of it, and a pair that never leaves home fills it at about round 50. Nights pay half after the 20th so that this is not round 38. The 20 is a first guess. Each later place adds a branch of its own as rows of the same tables (phase 19, for the moon).
* **An old farm** gets what its book proves, no more. A farm on round 13 that never ran phase 5 has `nights` 12 by phase 5's rule, so 12 points on its first morning. Slug, crow, spitter and beetle are firsts again within a night or two, 4 points more, Old Ironback on round 15, the Queen on round 20. The stars of rounds nobody counted are gone: it stays about 3 points behind a farm counted from round 1.

## 2. The tree, and how points are spent

Four branches. Each has three plain **ranks** of three steps, 1 point a step, and three **knacks,** 2 points each. A knack opens when the seat has already spent 3, 7 or 11 points in its branch. A branch holds 15 points, the tree 60. Three steps of a rank always give less than the gear or the weapon levels that do the same kind of thing. Every step size, the costs, and the 3, 7 and 11 are first guesses; the play script and the first evenings of play settle them (section 3). Skills change nothing a turret, a plant or a wall does, so phase 17's night with no player acting is not touched by them.

| Branch | Rank | Each step | At step 3 | Scaled from |
|---|---|---|---|---|
| Agility | **Wind** | 6 more stamina | 118 | `STAMINA.max` 100 |
| Agility | **Spring** | the dodge goes 0.2 m farther | 4.5 m | the 3.9 m of `ROLL.steps`; `GEAR_EFFECTS.grippyDodge` is 0.8 |
| Agility | **Stride** | sprinting at night costs 2 less a second | 10 a second | `STAMINA.sprint` 16 |
| Strength | **Grit** | 5 more health | 115 | `PLAYER_MAX_HP` 100 |
| Strength | **Heavy hand** | this player's shots take 10% more poise | a bolt 11.7, a burst 18.2 | `CROSSBOW.poise` 9, `MORTAR.poise` 14, `POISE.most` |
| Strength | **Second wind** | a finishing blow gives 3 more stamina | 34, one dodge | `FINISH.stamina` 25, `ROLL.cost` 34 |
| Aim | **Quick hands** | crafted weapons wait 4% less between shots | a level 1 crossbow 0.57 s | its 0.65 s; the two weapon levels take off 0.10 s |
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

* Only in the morning, as a blueprint is fitted; the tree can be read at any time. The page works on a draft, and closing it sends one message, `skills`, with the seat's whole tree. Taking points back is the same message with fewer steps: free, any morning, any number.
* The server takes a tree whole or not at all (`legalTree`): known names, steps within their most, a cost within the farm's points, and each knack's branch holding its 3, 7 or 11 without that knack and the later ones.
* A tree belongs to its seat, as `Kit` does: whoever sits there next has it. Health and stamina follow the new most at once, and dawn fills health as ever. If a later change of numbers leaves a seat with more spent than the farm has, its tree is emptied at dawn and the morning says so in one line.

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

**Before it goes live.** (1) The ceilings test. (2) Prediction: the movement tests and `shared/fuzz.test.ts` run with every legal build, client and server end each move on the same spot, and no dodge over a wall leaves anyone outside open land or shut in. (3) The play script (`npm run play`), whose pairs are taught to spend points from a fixed list: with 30 points in agility and strength at round 20, and with none, both pairs stay inside the three bands of `docs/PHASE1.md` section 5, and three stars stay at about one night in four. If a build makes nights too easy, steps shrink. Nights never grow for it.

## 4. Looks

Looks belong to the person, not the seat. The parts come from the CC0 pack the farmer is already from. It holds eleven characters on one skeleton (62 bones, the same names in the same order, 24 clips; checked for this plan), each cut into head, body, legs and feet. **It has no loose hats and no loose hair: every head has its own.** So hat and hair are one choice, the head. The "cosmetic hats" that stood in `docs/IDEAS.md` are these heads.

| Choice | How many | From |
|---|---|---|
| Head | 8: the straw hat of today, a hard hat with a moustache, a mohawk, five heads of hair | Farmer, Worker, Punk, Adventurer, Beach, Casual, Hoodie, Suit |
| Top | 8 | the same eight bodies |
| Trousers | 8, each with its own shoes | the same eight legs and feet |
| Skin; hair with brows and moustache | 6 tones, five of them new colors; 6 hair colors, from the palette and the ink | `Skin`; `Hair`, `Eyebrows`, `Moustache` |
| Top color, trousers color | 10 each: the palette's twelve without grass and soil | the part's largest material; its other materials keep fixed partners |

* **Kept back:** the space suit (phase 18 opens it at home base level 2), the king and the armored set (not free; a later phase may pay them), and the Adventurer's backpack, which hides the belt. An earned part names the first that opens it, and that is the whole rule for earned looks. Boots that are worn (phase 4) are drawn over the shoes, as now.
* **Where.** On the title screen under the name, on the two farmers that already stand there. And at a **mirror** on the notice board's post: E opens the board, the page "Mirror" shows the same choices. It takes no ground, so no old farm has anything in its way. Not at night. No pack on the build machine has a mirror: it is put together from kit pieces, as the scarecrow was, and the owner picks from renders.
* **Sent and checked.** The look is seven small whole numbers, and the partner sees it. The browser keeps it beside the name and sends it in `join`; the mirror sends a `look` message when its page closes. `cleanLook` on the server takes each number only if it is in its list and, for an earned part, if the book has its first. Anything else, or no look at all from an older client, becomes the seat's own default: the carrot farmer on seat one, the blueberry farmer on seat two, exactly today's two. Nobody is refused for a look.
* **Told apart.** The defaults differ by seat. Pings and the partner arrow keep their seat colors. The ring at a player's own feet (`client/src/scene/ownMark.ts`) shows today when the partner is within 2.2 m; when the two looks have the same head, top and top color, which is what shows from above, it stays on all the time. Nobody's choice is changed.

## 5. What the player sees

* The morning screen gets one line while points are unspent: "2 skill points to spend." It opens the tree. So does the page "Skills" of the notice board. Nothing is added to the HUD. The page has four columns. A rank is three pips, a knack a tile that says "3 more points here" until it opens. A hover card gives the plain number: "Dodge 4.1 m, not 3.9." A second tab shows the partner's tree, read only. The stamina line and the health bar grow with Wind and Grit. Skills put nothing else on the farmer. Each knack has one cue from what is there: dust on the wall a dodge clears, the marker's mark, the perfect dodge's ring in red for Last stand.
* One row in the unlock table: the tree, round 2, when the first point comes. Knacks are bought, like shop stock, and are not rows. If phase 5's test has no room on round 2, the row takes the next round that has; points count from the first night all the same.
* **For the owner to try, because it cannot be checked here:** how a 5.3 m dodge feels and whether it clears a beetle's lane too easily; whether the eight heads read from above at night; worn boots on the other shoes; the tree page on a small screen; the sound of Last stand.

## 6. Over the network and in the save

* **Prediction.** `bodyOf(outfit, skills)` in `shared/` gives what movement and the trigger need: speed, dodge meters, most stamina, sprint cost, wading, heavy walk, the wait between shots, and Run and gun, Vault, Flow and Tumble load. It takes the place of the `boots` argument of `stepTick`, `advance` and `stepPlayer` and of `boots()` in `client/src/net/prediction.ts` and `walker.ts`. The client builds it from its own seat in the view before it moves. Trees change only in the morning, when nothing hunts anyone. Flow reads `empowered`, which the server sets: a dodge pressed before the client has heard of it is predicted as paid and then corrected, as the perfect dodge's 34 stamina is today.
* **`skills`** is a new named part of the slow part: both seats' trees, about 600 bytes as JSON (an estimate), sent alone when one changes and in the welcome view. Points are not sent: the client counts them from `book`, which goes out at dawn. **Looks** ride on `Player`, like the name: sent whole to whoever joins, then only when changed, and never saved. **Two new messages,** `skills` and `look`, each go out when a page closes: one or two a day.
* **Version 8.** It adds `skills`, one tree for each seat, empty. It is a field of its own beside `second` and not inside `Kit`, because `second` rides in the header; `seatFarm` turns it with the kit, so a rule run as a seat reads its own tree as it reads its own `outfit`. The old save is kept as `save-before-version-8`. Phase 18 moves it to what the pair owns everywhere.
* **Hard to undo:** the names of the ranks and knacks stay in saves, and a name that is gone is dropped on opening with its points given back. Lowering what the book pays, or the ceilings, takes something from somebody. Part numbers live in browsers; one that is gone falls back to the default.

## 7. Order, each step can go live alone

1. **Points and ranks:** version 8, `pointsOf`, the `skills` part and message, `bodyOf`, the twelve ranks, the ceilings test, the page and the morning's line.
2. **The knacks of agility and strength,** with the prediction checks of section 3.
3. **The knacks of aim and craft,** and the play script's run.
4. **Looks:** the parts converted by `tools/models`, the title's panel, the mirror, `cleanLook`, the ring. It needs none of steps 1 to 3 and can be built beside them. The phase is about a day and a half: the tree a day, the looks half a day more.

## 8. Not in phase 16

* **A fifth branch:** each later place brings one (phase 19). **Experience for a kill, or more points for one seat than the other.** Points are the farm's, so no one plays for their own count.
* **More damage on every shot, armor, healing over time, speed on foot, a longer safe time or a wider perfect dodge.** Health stays modest and the dodge stays the answer.
* **A kick as an attack of its own:** a new verb with its own pictures and sounds, an idea for later. **A price or a wait for taking points back:** trying a build must cost nothing. **Saved builds to switch between:** a tree is few enough clicks.
* **Looks that are sold, or earned beyond the one row phase 18 names:** a look is the person's and money is the farm's. **Women's bodies:** no such pack is on the build machine. If a CC0 one on the same skeleton is found, it is more rows of section 4 and nothing else.
* **Names over heads and emotes:** two players know each other, and pings already talk. **A new look for the scarecrow turret:** it keeps the farmer's old shirt. **A third thing to wear:** that is question 5 of `docs/ROADMAP.md`.

It costs one draw call, the mirror. A farmer stays one merged mesh: at most 8,660 triangles (the heaviest head 3,620, top 3,528, trousers with shoes 1,512) where today's has 5,476, so 6,368 more for two, against 1.10 million measured. The farmer's file holds eight characters' parts where it held one, about 49,900 triangles for 5,476; it is 1.15 MB today, and its new size is measured in step 4 against a budget of 2.5 MB, a guess.
