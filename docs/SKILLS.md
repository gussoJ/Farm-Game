# The skill tree, in full

Written on 2026-12-26 at the owner's wish, so that phase 16 can be built from it without designing anything again: "plan out the full skill tree on paper now so it is faster to implement later and remember to think of synergies and builds etc that then get buffs. for example a high agility build would get bonus damage with some weapons but experience more knockback and a tank build does more damage with mortar etc. ... i want the character models to change with the build but a good shortcut for this is just to make the character model wider as its health increases and taller as the agility increases."

It is the whole of section 2 of `docs/PHASE16.md` and replaces that section's tables: the tree here is bigger (80 points, not 60), and it adds builds and a body that changes. Where the two differ, this file wins. Everything else in `docs/PHASE16.md` stands: where points come from, that the tree is opened only on the morning's summary screen, what taking a point back costs, the save, the network. Numbers are starting values in `shared/tuning.ts`, scaled from the ones named; where phase 21 changes a number first (knockback, recoil, a lunge's damage), the phase 21 value is the one used. None of it has been played.

## 1. The shape

* **Four branches:** agility, strength, aim, craft. A branch holds **20 points:** three **ranks** of four steps (1 point a step) and four **knacks** (2 points each). The tree holds 80.
* A **rank** is a plain number that grows, the soulslike part the owner asked for by name. A **knack** changes what a player can do. A knack opens when the seat has already spent 3, 7, 11 or 15 points in its branch.
* **A build** is what the points add up to. 8 points in a branch make the farmer **lean** that way; 14 make them **devoted** to it (section 4). 8 points in each of two branches make a **hybrid** (section 5). Leaning and devotion give a buff and take something; a hybrid only gives.
* **Pace** (`docs/PHASE16.md`, section 1): about 8 points on round 5, 17 on round 10, 24 on round 15, 31 on round 20, 61 on round 50. So a first lean comes at about round 5, a first devotion at about round 9, a hybrid at about round 10, two devotions at about round 18, and nobody ever fills the tree at home. Each other place adds a branch of its own.

## 2. Ranks

| Branch | Rank | Each step | At step 4 | Scaled from |
|---|---|---|---|---|
| Agility | **Wind** | 5 more stamina | 120 | `STAMINA.max` 100 |
| Agility | **Spring** | the dodge goes 0.15 m farther | 4.5 m | the 3.9 m of `ROLL.steps` |
| Agility | **Stride** | sprinting at night costs 1.5 less a second | 10 a second | `STAMINA.sprint` 16 |
| Strength | **Grit** | 5 more health | 120 | `PLAYER_MAX_HP` 100 |
| Strength | **Heavy hand** | this player's shots take 8% more poise | a bolt 11.9, a burst 18.5 | `CROSSBOW.poise` 9, `MORTAR.poise` 14 |
| Strength | **Second wind** | a finishing blow gives 3 more stamina | 37, more than one dodge | `FINISH.stamina` 25, `ROLL.cost` 34 |
| Aim | **Quick hands** | crafted weapons wait 3% less between shots | 12% less | each weapon's wait after phase 21 |
| Aim | **Steady** | the doubled shot after a perfect dodge keeps 0.5 s longer | 4 s | `PERFECT.seconds` 2 |
| Aim | **Keen eye** | a weak-point hit does 0.1 more of its damage | 2.4 times | `WEAK_DAMAGE` 2 |
| Craft | **Sharp knife** | chopping takes 0.25 s less | 2 s | `CHOP_SECONDS` 3 |
| Craft | **Long arm** | planting, watering and picking reach 0.15 m farther | 3 m | `TILE_REACH` 2.4, up to `BUILD_REACH` 3 |
| Craft | **Mender** | one mend gives a wall 2 more health | 18 | `WALL.repairHp` 10 |

## 3. Knacks

| Branch | Opens at | Knack | What the player can now do | The rule it bends |
|---|---|---|---|---|
| Agility | 3 | **Run and gun** | fire the Seed Shooter while sprinting | a shot ends a sprint |
| Agility | 7 | **Vault** | dodge over the farm's own pumpkin and shell walls, and over nothing else | walls are solid to a dodge |
| Agility | 11 | **Flow** | spend the doubled shot of a perfect dodge on a dodge instead: that dodge costs no stamina | `ROLL.cost` 34, `empowered` |
| Agility | 15 | **Sweep** | a dodge that passes within reach of a stunned pest kicks it on the way, with no key | a finishing blow needs E and standing still (`FINISH`) |
| Strength | 3 | **Lend a hand** | get a partner up in 1.4 s, and for 1 s nothing can hurt them | `REVIVE_SECONDS` 2 |
| Strength | 7 | **Strong back** | walk at full speed with the mortar or the blunderbuss | `HEAVY_WALK` 0.9 |
| Strength | 11 | **Last stand** | once a night, the hit that would put this player down leaves 1 health | going down at 0 |
| Strength | 15 | **Shoulder** | sprint into a slug or a spitter and shove it 1.5 m, taking 6 of its poise; once a second | pests are solid and a player's body does nothing to them |
| Aim | 3 | **Tumble load** | come out of a dodge with the weapon in hand ready | the wait between shots runs on through a dodge |
| Aim | 7 | **Spotter** | mark a pest for the partner by hitting its weak point: 4 s, a fifth more from the partner | the marker blueprint's rule |
| Aim | 11 | **Sharp shot** | the doubled shot after a perfect dodge goes through armor | armor takes a tenth |
| Aim | 15 | **Follow through** | a shot that kills flies on to the nearest pest within 3 m at half its damage | a shot ends in what it kills |
| Craft | 3 | **Short rows** | pick two ripe crops of a kind side by side at once | a row needs three (`ROW_LENGTH`) |
| Craft | 7 | **Long pour** | water three tiles in a line with one pour | a pour wets two |
| Craft | 11 | **Trapper** | lay glue traps at night | only walls can be placed at night |
| Craft | 15 | **Green thumb** | once a morning, one tile this player waters grows a whole day at once | a crop grows a day each night |

## 4. Builds: leaning and devotion

Counted from the points a seat has in a branch, ranks and knacks together. Devotion takes the place of leaning in the same branch. Each gives something and costs something, so a build is a way to play and not just more.

**Weapons by weight.** Light: the Seed Shooter, the Carrot Crossbow, and phase 16's dropped weapon. Heavy: the Tomato Mortar and the Blunderbuss. Every later weapon says which it is where it is planned (phase 20: the Spark Coil and the Kelp Harpoon light, the Mushroom Musket heavy).

| Branch | Points | Name | Gives | Costs |
|---|---|---|---|---|
| Agility | 8 | **Light-footed** | light weapons do 10% more damage | hits and recoil throw this player 25% farther |
| Agility | 14 | **Dancer** | light weapons do 20% more damage, and a kick gives its stamina twice | hits and recoil throw this player 50% farther (a lunge 1.5 m, the blunderbuss 2.25 m) |
| Strength | 8 | **Sturdy** | heavy weapons do 10% more damage; hits and recoil throw this player 25% less | the dodge is 0.3 m shorter |
| Strength | 14 | **Tank** | heavy weapons do 20% more damage; thrown 50% less; 10 more health (130 with Grit) | the dodge is 0.6 m shorter, and stamina comes back 15% slower (`STAMINA.regain` 34 to 29) |
| Aim | 8 | **Sharp** | shots do 10% more damage to what is farther than 6 m | 10% less to what is nearer than 3 m |
| Aim | 14 | **Marksman** | 20% more beyond 6 m, and a stunned pest takes 1.75 times, not 1.5 (`POISE.staggeredDamage`) | 20% less nearer than 3 m |
| Craft | 8 | **Handy** | walls this player places stand with 15% more health; this player's harvest gives a quarter more ammunition | this player's weapons do 5% less damage |
| Craft | 14 | **Homesteader** | walls 30% more health; half again as much ammunition from the harvest; this player's pots cook 15% faster | weapons do 10% less damage |

* The two the owner named are the first and third rows: agility pays in damage with some weapons and is thrown farther; the tank does more with the mortar.
* Opposite costs meet: a seat that is Light-footed and Sturdy is thrown as far as anyone (1.25 times 0.75), and its dodge is 0.3 m shorter.
* A buff to damage never touches poise, so a build alone never staggers what it could not stagger before.
* The name of a seat's build shows on the tree's page and on the partner's hover card: its devotions first, then what it leans to ("Dancer, Sharp").

## 5. Hybrids

Eight points in each of two branches. One thing each, with no cost: the cost is the devotion those points did not buy.

| Branches | Name | Gives |
|---|---|---|
| Agility and strength | **Brawler** | a kicked pest is thrown 2 m, and every pest it lands on loses 6 poise |
| Agility and aim | **Skirmisher** | the first shot within 1 s after a dodge does 25% more damage |
| Agility and craft | **Runner** | sprint while carrying a dish, a crop or a wall; a mend takes 0.35 s, not 0.5 (`WALL.repairSeconds`) |
| Strength and aim | **Gunner** | heavy weapons wait 10% less between shots |
| Strength and craft | **Mason** | walls this player places stand with 25 more health, and a damaged wall can be picked up and set down again without falling apart |
| Aim and craft | **Snare** | glue traps this player lays hold 2 more uses (8), and a slowed pest takes 15% more from this player's shots |

## 6. What a build looks like at about round 20 (31 points)

| Build | Points | What it is |
|---|---|---|
| The dancer | agility 20, aim 8, 3 spare | Dancer, Sharp, Skirmisher: long dodges, a crossbow that hits hard from far, thrown across the yard by anything that lands |
| The tank | strength 20, craft 8, 3 spare | Tank, Handy, Mason: 130 health, a mortar that does a fifth more, walls that hold, a short dodge |
| The gunner | strength 14, aim 14, 3 spare | Tank, Marksman, Gunner: heavy weapons that reload fast and punish a stunned pest, no good up close |
| The homesteader | craft 20, strength 8, 3 spare | Homesteader, Sturdy, Mason: the farm's builder and cook, and the pair's ammunition |
| The all-rounder | 8, 8, 8 and 7 | three leanings and three hybrids, no devotion: a little of everything |

Two players who build differently cover each other: a dancer baits and kicks while a tank's mortar scatters the pack; a homesteader keeps both fed with ammunition.

## 7. Ceilings, whatever the build

One test builds every legal tree with every pair of boots and belt and fails if one of these breaks.

* **Health is at most 130.** After phase 21 a lunge does 55 and a dive 30: three lunges still put anyone down, and so do two lunges and a dive. No skill lowers damage taken or heals over time.
* **A full bar is three dodges, never four.** The most stamina is 120; a fourth dodge needs 133 (`ROLL.cost` 34, `ROLL.leniency` 3).
* **A dodge is at most 5.3 m** (3.9, Spring's 0.6, grippy boots' 0.8) and at least 3.3 m (a Tank without Spring). Its safe time, its length in time, its cost and the perfect dodge's 0.18 s are never touched.
* **No skill adds speed on foot.** That is the light boots' job.
* **One bolt never staggers a healthy slug** (11.9 against 12).
* **Damage from builds adds, it does not multiply with itself:** a seat's bonuses and costs on one shot are summed (Dancer 20% and Sharp 10% beyond 6 m is 30%), then weapon level, weak point and the stunned pest's factor apply as today. The most any build adds to one shot is 45% (Dancer, Marksman far off, Skirmisher is its own 25% on one shot after a dodge and is not added to these).
* `shared/killTimes.test.ts` runs with the dancer, the tank and the gunner: none may kill a slug, a spitter or a beetle more than a third faster than a seat with no points and the same weapon.

## 8. The body changes with the build

The owner's shortcut, as the rule: **wider with health, taller with agility.**

* **Width** follows the seat's most health: 1% wider for each point of health over 100. So 1.2 times as wide with Grit full, 1.3 as a Tank. Width is across the shoulders and front to back; height is not changed by it.
* **Height** follows the points in agility: 0.75% taller for each. So 1.15 times as tall with the branch full.
* Both scale the whole farmer with what it holds and wears, about the feet, and ease over half a second on the morning the tree changes. The mirror and the title screen show it.
* **Only the picture changes.** The space a player takes up (`PLAYER_RADIUS`), what a pest can hit, how far a hand reaches and what the camera does stay as they are, so no rule, no prediction and no pest's aim depends on it. The ring at a player's feet keeps its size.
* The partner sees it at once and without a new message: the client works the two numbers out from the tree, which it has (`skills`, `docs/PHASE16.md` section 6).
* For the owner to look at, because it is a matter of taste: the smallest, widest, tallest and widest-and-tallest farmer side by side, by day and at night, and one holding the mortar.

## 9. For whoever builds it

```ts
type Branch = "agility" | "strength" | "aim" | "craft";
type RankId = "wind" | "spring" | "stride" | "grit" | "heavyHand" | "secondWind" | "quickHands" | "steady" | "keenEye" | "sharpKnife" | "longArm" | "mender";
type KnackId = "runAndGun" | "vault" | "flow" | "sweep" | "lendAHand" | "strongBack" | "lastStand" | "shoulder" | "tumbleLoad" | "spotter" | "sharpShot" | "followThrough" | "shortRows" | "longPour" | "trapper" | "greenThumb";
/** What a seat has bought. Saved for each seat (version 8). */
interface Tree { readonly ranks: Readonly<Record<RankId, number>>; readonly knacks: readonly KnackId[] }
// spentIn(tree, branch): ranks' steps plus 2 for each knack of that branch.
// buildOf(tree): { devoted: Branch[]; leaning: Branch[]; hybrids: HybridId[] }, from spentIn alone.
// bodyOf(outfit, tree): every number movement and the trigger need (PHASE16, section 6), builds included.
// shapeOf(tree): { wide, tall }, for the picture only.
// legalTree(tree, points): steps 0 to 4, each knack's branch holding its 3, 7, 11 or 15 without that knack and the later ones, cost within the points.
```

* Every row of sections 2 to 5 is one entry of a table in `shared/tuning.ts` (`SKILLS`), and each name here is its key, so a number is changed in one place.
* **Order of work,** each able to go live alone: (1) the ranks, `legalTree`, the page; (2) the knacks of agility and strength; (3) the knacks of aim and craft; (4) builds and hybrids, with the ceilings test and the kill times; (5) the body. Steps 4 and 5 are new against `docs/PHASE16.md`, which so counts as two and a half days.
* **The page** on the morning's screen: four columns; a rank is four pips; a knack is a tile that says "3 more points here" until it opens; above the columns the build's name and one line for what it gives and costs, shown before the points are spent so a player sees a devotion coming ("2 more in strength: Tank"); the farmer's picture beside it, growing as the draft changes.
* **Tests first:** the ceilings of section 7; `buildOf` at 7, 8, 13 and 14 points; costs that meet (Light-footed with Sturdy); a build's damage on each weapon by weight; the price of taking back a knack that a later knack stands on (not allowed until the later one is taken back); `shapeOf` at the four corners; client and server ending every dodge on the same spot for every devotion.
* **Hard to undo:** the names (they stay in saves; one that is dropped gives its points back). Lowering a buff takes something from somebody, so buffs start low and rise.
* **Not in the tree:** a fifth branch at home, damage taken lowered, healing over time, speed on foot, a wider perfect dodge, bonuses for what the partner's build is, and looks that change with craft or aim (only health and agility change the body).
