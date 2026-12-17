# Phase 3: farming with decisions

How phase 3 of `docs/DIRECTION.md` is built. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** where and what to plant is a choice two players talk about, and a glance at the field tells how it is doing. No menus of statistics, no minigames.

## 1. Soil

* Every tile remembers its **soil**: 0 (tired) to 3 (rich), shown by its color and by small things on it (pale and cracked, plain, dark, dark with crumbs). New farms start at 2.
* Harvesting a crop from a tile takes 1, if the same crop grew there before. Another crop keeps it. Leaving it empty overnight gives 1 back.
* Soil decides **quality** (below) and nothing else. A tired tile still grows everything.

## 2. Compost

* A compost heap stands beside the plots. E puts 4 tops, vines or seeds of any kind in it. Every 4 make one compost, shown as a full basket.
* Compost is behind key 1 with the seeds. On a tile: soil +2, and whatever grows there gains half a day. One per tile and day.

## 3. Quality

* A ripe crop is **normal**, **good** or **golden**. It can be seen on the plant (good: bigger with a shine; golden: golden, with sparks).
* Points: soil 3 gives 2, soil 2 gives 1, watered every day of its life gives 1, a good neighbor gives 1. From 3 points: good. From 4: golden on one in four, else good.
* Harvested the day it ripens, it keeps its quality. Each later day costs one step. So a field is picked, not stored.
* Crops are counted by quality. Dishes use the best first when the order asks for it, else the plainest. A good crop adds 25% to the dish's price, a golden one 100%. Weapons and walls always take the plainest first.

## 4. Neighbors

Simple and few, the same for everyone, taught by a small spark between two plants that like each other:
* Carrots like tomatoes, tomatoes like marigolds, pumpkins like carrots. A liked neighbor on any of the four sides gives the quality point.
* Three of the same crop in a row get the **row** bonus: harvesting one harvests all three.

## 5. Defensive plants

They stand on tiles and cost the space. They grow like crops, stay until used up, and need no water once grown. Seeds come from the shop.
* **Marigold** (2 days): slugs dislike it. They never eat crops right next to it while they can reach others. Crows do not care.
* **Thornbush** (2 days, also on open ground): slugs that crawl through lose 12 health and half their speed. 5 pricks, then it is gone.
* **Puffball** (3 days): bursts when an enemy comes near or it is shot: 2 m, 25 damage to enemies, slows for 3 s.

## 6. Harvest that feels good

* Picking several ripe crops within 1.5 s of each other climbs a scale of notes and gives one extra top, vine or seed for every third.
* One crop in forty ripens as a **surprise**: a twin (two crops), a giant (four tops) or a golden seed.
* Picking needs no aim: ripe crops in reach come one after another while E is held.

## 7. By day, besides farming

* Each morning two or three things lie somewhere on the farm: a fallen branch (mends a wall without seeds), mushrooms by the woods' fence (heal 25 when eaten with E), a lost crate (seeds). They are gone by dusk.

## 8. Saves

Version 5. Old tiles get soil 2, old crops count as normal.
