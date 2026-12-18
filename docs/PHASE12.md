# Phase 12: visitors and rare things

Built on phases 5 and 7. Market day, the seed swap, the trader and the giant pumpkin come from the earlier phase 5 plan; the fertile plot, the old chest, the trader's own stock and the sports come from `docs/LONGTERM.md`. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** twice a week a morning brings something nobody planned for, and once an evening one player says "come and look".

## 1. Day cards

From day 12, at most one every three days, told on the morning screen in one line. Never two on a day, and none on the trader's day.

| Card | Rule |
|---|---|
| **Market day** | One dish pays half again as much today. |
| **Seed swap** | Two crates of one rare seed lie at the fence farthest from the kitchen. |
| **Fertile plot** | One plot's tiles count as soil +1 for two days. They look dark and crumbly. |
| **Old chest** | From day 15, on bought land only: a mound to dig up (hold E for 2 s). Inside is a blueprint the farm lacks, or sport seeds. Gone at dusk. |

* All four are gifts. Nothing breaks, and nothing has to be treated or repaired.
* **Finds are better farther out.** A crate found on bought land holds 8 seeds, not 4. Walking out for it costs kitchen time, and that is the trade.

## 2. The trader

Every sixth day from day 24. The van, repainted, comes back after its round and stands in the van's lane until dusk. E opens his own small shop there; the morning shop keeps its three tabs.

He takes money only. Three things each visit:

* **One thing sold nowhere else**, in this order, then again from the top for whatever the farm still lacks:

| Day | Thing | Price |
|---|---|---|
| 24 | *Frost bolt*, a crossbow blueprint: an enemy it hits walks 40% slower for 3 s | 200 |
| 30 | quick carrot seeds (below) | 40 for 4 |
| 36 | *Stink shell*, a mortar blueprint: the burst leaves a cloud for 3 s that does 6 a second to pests | 200 |
| 42 | bursting tomato seeds | 60 for 4 |
| 48 | *Burst shot*, a blunderbuss blueprint: each seed pops where it hits, 0.6 m | 200 |
| 54 | hard pumpkin seeds | 80 for 4 |
| 60 | *Bouncing pips*, a Seed Shooter blueprint: a seed bounces once off a wall, a rock or the fence | 150 |

* **2 of one material** for 60 money. With three stars and the loaded harvester it is the third way to get materials, and the dearest.
* **A crate of rare seeds** (from phase 13, in turn with a piece of decor only he sells).

A weapon still holds one blueprint at a time. A visit every sixth day also means that no six days up to day 60 pass without something new (the unlock table of phase 5).

## 3. Sports

Three odd seeds that change what a crop does. They are planted like their crop and are used up in the field, so the farm counts nothing new: a sport is one flag on a tile.

* **Quick carrot:** ripe the next morning. Never better than normal.
* **Bursting tomato:** ripe on the plant, it bursts when a pest starts to eat it: 1.5 m, 15 damage, slowed for 2 s. Picked, it is a tomato.
* **Hard pumpkin:** takes 5 days. Picked, it is a pumpkin and one wall twice as strong, the same as phase 4's shell wall.

They come from the trader, the old chest and Granny Oak's contracts. Once the trader has shown a kind, one of phase 3's surprises in four is a seed of it.

## 4. Giant pumpkin

A golden seed planted on a 2 by 2 block of tiles grows for 5 days and must be watered every day. At the van it is worth 300. Placed as a wall it is three times as strong as a pumpkin wall. Harvester pests want it most, so it also draws them away from everything else.

## 5. What the player sees

* The morning line: "Market day: pies pay half again as much." "The trader comes this afternoon."
* A sport looks different on the plant: the quick carrot's leaves are pale, the bursting tomato is swollen and striped, the hard pumpkin is grey-green.
* Each card, sport and blueprint is an entry in the book.

## 6. Over the network and in the save

* Today's card and the trader's stock are in the slow part (phase 5). A sport is one flag on a tile.
* Version 14. Old tiles have no flag.
* Art: the van's second paint, three plant variants, the chest. About 2 draw calls.

## 7. Order, each step can go live alone

1. **Day cards and the better finds.**
2. **The trader and his four blueprints.**
3. **The sports.**
4. **The giant pumpkin.**

## 8. Not in phase 12

* **Day troubles:** a broken pump, crop disease, an infestation to treat. They are chores, and upkeep on what was earned.
* A wandering animal, livestock.
* A currency of the trader's own. Money stays the main currency.
* Five quality levels, soil types, industrial crops, more crops that behave like the ones there are.
* Electric weapons: there is no power on the farm.
* Land beyond the fence, caves, minerals. The world stays 64 by 56 m, and there are three materials.
