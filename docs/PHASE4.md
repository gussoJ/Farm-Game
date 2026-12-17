# Phase 4: the farm that grows, and what you carry

How phase 4 of `docs/DIRECTION.md` is built. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** every morning there is something worth saving for, and every purchase changes how the next day or night is played, not only a number.

## 1. Land

Four pieces of land, bought at their own sign at the fence (walk up, see price and promise, hold E). The fence between opens, the ways in move out to the new edge, and the land still has to be developed.

| Land | Price | What lies there | What it changes |
|---|---|---|---|
| South paddock | 250 | two plots, a broken cart | 24 tiles more; puffballs and thornbushes grow a day faster there |
| East field | 400 | two big plots of 18 tiles, an old plough, overgrown | must be cleared tile by tile (hold E 1 s, sometimes seeds turn up); a second way in from the road |
| West woodland | 350 | trees, mushrooms that come back every two days, wild herbs | a new crop's home (mushroom), wood from stumps mends walls; one more way in between trees |
| North grounds | 600 | barn, windmill, yard | the barn holds a second kitchen corner (one more stove and board); the windmill makes compost by itself; two ways in |

* More land means more ways in to choose from, but still at most two a night (three on an elite night).
* Plots farther out earn 10% more quality luck and are harder to defend. That is the trade.

## 2. Orders and recipes

* Six dishes: soup (carrot), sauce (tomato), pie (pumpkin and carrot), **stew** (carrot, tomato, from day 4), **mushroom skillet** (2 mushrooms, after the woodland), **harvest feast** (one each of carrot, tomato, pumpkin, mushroom, from day 12).
* Orders mix dishes and grow to five. Two choices every morning: the **regular order** or the **special order** (a named customer with a wish: "all good or better", "two of a kind you have not cooked this week", "by noon", a feast). The special pays half again as much and gives a gift (a golden seed, a blueprint, rare seeds), and missing it costs only the day's streak.
* Streak rewards, every third full order: pay raise, then a recipe, then a blueprint, in turn.

## 3. Blueprints: upgrades that change how you play

Bought or given; each weapon, the turret, the kitchen and the field can hold **one**, changed each morning for free. Two players argue about them.
* Crossbow: *twin bolts* (two, narrow fan) or *barbed* (hit enemies bleed, 4 a second for 3 s).
* Mortar: *sticky* (clings to a beetle, bursts from inside its armor) or *triple* (three small ones in a row).
* Blunderbuss: *slug shot* (one heavy ball that goes through armor) or *spring stock* (pushes you back 2.5 m, a dodge for free).
* Seed Shooter: *rapid* (double speed, half the aim) or *marker* (the enemy you hit takes 20% more from your partner).
* Turret: *watchman* (marks crows, no damage) or *grumpy* (short range, pushes enemies back).
* Kitchen: *big pot* (two dishes of one kind at once) or *slow cooker* (nothing ever burns, 40% slower).
* Field: *rain barrel* (cans refill at the plots) or *beehives* (every tile counts as having one good neighbor).

## 4. What a farmer wears

Two slots each, chosen by each player for themselves: **boots** and **belt**.
* Boots: *light* (walk 8% faster), *grippy* (dodges 0.8 m farther), *muddy* (no slowing by puddles or pulp).
* Belt: *medic* (reviving takes 0.8 s and gives 30 health more), *ammo* (crafted weapons carry half again as much from each harvest), *chef* (chopping twice as fast), *builder* (walls cost nothing to mend).
* Bought once with money and an enemy material. Seen on the farmer.

## 5. What enemies leave

Three materials, no more: **slime** (slugs, spitters), **feathers** (crows, the Queen), **shell** (beetles, Ironback). Only from enemies finished with the boot or hit at a weak point, so skill pays. Used for blueprints, boots and belts, and for two things to build: the **glue trap** (slime: slows to a crawl, 6 uses) and the **shell wall** (shell: twice as strong as a pumpkin wall).

## 6. Saves

Version 6.

## 7. The screen

* One shop with three tabs at most: seeds, farm, gear. Prices that cannot be paid are quiet, the next thing within reach is marked.
* The morning shows one line of what could be bought tomorrow: "120 more and the paddock is yours."
