# Phase 4 rules review

A review of the phase 4 rules (shared/ and server/src) on branch `phase-4` at commit 56c6db5, read by someone other than their builder. Findings are appended as each is confirmed, so the file may stop mid-way if the reviewer was cut off. Every problem below was traced by reading the code; none was run.

## Problems (most harmful first)

### 1. Mushroom seeds can be bought for nothing and sown on any plot — high

* Where: `shared/protocol.ts` line 87 (`isSeed` is built from `NO_SEEDS`, which now has `mushroom`), `shared/economy.ts` lines 139-149 (`buySeeds`), `shared/farming.ts` line 36 (`sow`), `shared/tuning.ts` (`CROPS.mushroom.seedPrice: 0`).
* Case: a farm on day 1 with no land bought and 0 money. A client sends `{ type: "buy", crop: "mushroom", count: 10 }`. The message passes the check, the price is `0 * 10 = 0`, and `seeds.mushroom` becomes 10. Then `{ type: "use", tool: "seeds", tile: 0, crop: "mushroom" }` plants a mushroom on a home tile, because `sow` only asks that the tile is free, owned and not a woodland bed.
* Wrong result: mushrooms without the 350 woodland, from seeds that cost nothing. Two of them make a skillet worth 40 (a soup from two bought carrots is worth 20), and any dish handed to the van is paid whether or not it is in the order. The normal game screen may never offer this, but a changed client can, and so can any seed list that is built from the seed table.
* Smallest fix: in `buySeeds` refuse a seed whose price is 0 (or `crop === "mushroom"`), and in `sow` refuse `mushroom`. One test for each.

### 2. Land bought at dusk puts the night's enemies inside the new land — medium

* Where: `shared/land.ts` line 12 (`canBuyLand` uses `isShopOpen`, true at dusk), `shared/phases.ts` line 137 (the night is planned when dusk begins, from the land owned then), `shared/nights.ts` `slugSpot` (uses the planned way in's fixed start point).
* Case: only the home farm is owned. Dusk begins and the plan says the slugs come by the home farm's west way in (start point x -25.7, z 2). During dusk a player stands at the woodland sign and buys it. That way in no longer exists (the fence there is gone), but the plan still names it.
* Wrong result: at night the slugs appear at x -25.7, z 2, which is inside the bought woodland and on top of mushroom bed 116, inside the new fence. The same happens with the east way in (start point on plot I of the east field) and the two south ones (inside the paddock, a meter from plot F). The warning shown at dusk names a way in that is no longer there.
* Smallest fix: `canBuyLand` refuses at dusk (morning and day only). Or: buying land at dusk plans the night again.

### 3. A big pot gives its second dish the first dish's quality for nothing — medium

* Where: `shared/kitchen.ts`, the `cook` case (about lines 107-114) and the `take` case.
* Case: the big pot is fitted. In store: 2 golden carrots and 2 plain ones; the order wants soup. A player chops a soup (takes the 2 golden ones, bonus 1) and puts it on a stove. The pot takes the 2 plain carrots for a second serving, but the bonus that `spendCrops` returns for them is thrown away: the pot keeps only `carrying.bonus`.
* Wrong result: both soups come out with bonus 1 and both pay double. With a feast that is 130 more from plain crops. It also gets past a "fine" wish: plain crops go in the crate without `noteDelivery` seeing them. The other way round (plain first, golden second) silently wastes the golden crops.
* Smallest fix: the pot's bonus is the average of the two: `(carrying.bonus + second.bonus) / 2`.

### 4. A glue trap is made new again by picking it up and putting it down — medium

* Where: `shared/structures.ts` line 137 (`pickUp`: a trap with any uses left goes back in stock) and line 104 (`place`: a placed trap always starts with all 6 uses).
* Case: a trap is placed, five slugs cross it in the night, it has 1 use left. Next day a player picks it up (stock +1) and places it again: 6 uses.
* Wrong result: 3 slime buys a trap that never runs out, as long as it is moved once a day before its last use. The same file says a damaged wall falls apart when moved "or moving it would be a free repair"; the trap breaks that rule. No test covers a trap being picked up.
* Smallest fix: only a trap with all its uses goes back in stock (drop `|| back === "glueTrap"`), as with the shell wall.

### 5. Making a glue trap or shell wall skips the checks all other work has — low

* Where: `shared/actions.ts` line 258: `makeKit` is called straight from `applyAction`, while `craft` goes through `work`.
* Case: a player who is down (0 health) lies next to the workbench and sends `makeKit`; or one player alone in the morning sends it; or a player with a dish in their hands does.
* Wrong result: the kit is made in all three cases. `work` refuses all three for crafting a weapon or a wall ("no solo progress", nobody works while down or with hands full).
* Smallest fix: add `makeKit` to the `Work` type and its switch, and remove the direct case.

### 6. Shots fly through the barn, the windmill and the cart — low

* Where: `shared/shots.ts` line 9: `SHOT_STOPPERS` is built from `OBSTACLES` (home farm only). `shared/tuning.ts` marks the barn, windmill and cart `stopsShots: true` in `LAND_OBSTACLES`, which nothing reads for shots.
* Case: a player on the north grounds shoots at a slug on the other side of the windmill. The bolt goes through it.
* Smallest fix: build `SHOT_STOPPERS` from `WORLD_OBSTACLES` in `shared/world.ts`.

## Progress

Read so far: land.ts, orders.ts, workshop.ts, world.ts, actions.ts, migrate.ts, structures.ts, economy.ts, route.ts, and what phase 4 changed in state, tuning, protocol, kitchen, phases, hits, harvest, farming, nights, movement, enemies, slugs, beetles, spitters, soil, plants, snapshot. More findings and the "Read and fine" lines follow below as they are confirmed.
