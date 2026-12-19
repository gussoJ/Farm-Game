# Phase 4: the three parts still to finish

Each part has its own branch and worktree (`git worktree list | grep p4-`). Give each to one agent. The text under "Job" is the brief the first builder had; hand it over unchanged, with the state above it. `docs/PHASE4.md` is the plan they all follow.

**Changed on 2026-12-18 by the owner's play-test** (`docs/handoff/playtest-2026-12-18.md`; read it before finishing any part):

* Own things: a blueprint for a weapon, boots and a belt belong to the player who bought them. Blueprints for the turret, the kitchen and the field are the farm's and stay shared. Weapons and their levels are per player from the first release on, so the combat part writes every effect against the player who holds the weapon.
* The notice board: the interface part puts the words of orders, special orders and wishes on hover cards and on the notice board, and keeps icons on the screen. The morning's choices may still be made on the morning screen.
* Finish these parts only after step 3 of the plan has brought the first release into `phase-3`, and merge `phase-3` into `phase-4` and each part first, so they build on own things and the board and not on what those replaced.

All three start from the common base, branch `phase-4` at 56c6db5 (phase 4 rules joined with phase 3; 1216 unit tests pass there).

## combat (branch `p4-combat`, ports 8861 and 5261)

**State at the pause:** two commits on the base. 6544e46 is a finished first step: types, events and numbers. 10993d5 saves unfinished, unreviewed work: `shared/wounds.ts`, `shared/turrets.ts`, `shared/blueprints.test.ts` and edits in `shared/{combat,hits,shots,weapons}.ts`. The types do not pass: `client/src/audio/cues.ts` does not know the new events (`bleeding` and others) yet.

**Job:** the effects of blueprints and gear in the rules, exactly predicted on the client. You own `shared/{weapons,shots,hits,combat,movement,actions,past}.ts`, the turret's firing, `client/src/net/*`, `client/src/controls.ts` and the wiring in `client/src/game.ts`. `shared/tuning.ts` has `BLUEPRINT_EFFECTS` and `GEAR_EFFECTS` with starting numbers, and `shared/workshop.ts` has `fittedTo(farm, holder)` and `wears(farm, slot, id)`. Build: crossbow twin bolts and barbed (bleeding over time), mortar sticky (clings to a beetle and bursts inside its armor) and triple, blunderbuss slug shot (one heavy ball through armor) and spring stock (throws the shooter back 2.5 m, as safe as a dodge for its first ticks), Seed Shooter rapid and marker (the partner does 20% more to a marked enemy), turret watchman (marks crows, no damage) and grumpy (short range, pushes back); light, grippy and muddy boots and the medic belt. Movement changes must be predicted without correction at 80 ms ping with jitter (extend the tests next to `client/src/net/roll.test.ts`). Add the events the pictures need (bleeding, marked, stuck, thrown back) and send only what changed. No blueprint may be simply better than its sibling: report a table of time to kill a day-8 slug, a beetle and four bunched slugs for each. Check that nothing gives free health, stamina or ammunition and that a tampered client gains nothing.

**Also needed by the pictures (from the finished `p4-models` branch):**
* Enemies need real fields `marked`, `bleeding` and `sticky`. `client/src/scene/farm4.ts` on `p4-models` reads them as optional stand-ins until they exist.
* The `gained` event should carry the slot of the player who earned the material, so the drop flies to that player and not to the nearest one.

## interface (branch `p4-interface`, ports 8862 and 5262)

**State at the pause:** three commits on the base. 32917e5 brings the phase 4 icons over from `p4-models`. 4521667 adds the barn's board and stove to prompts and dials, counts mushrooms, and keeps only dishes on the menu at the board. 224383e saves unfinished, unreviewed work: `client/src/ui/{wares,tabs,orderChoice,reach,does}.ts` with tests, and edits in the shop, the stall, the morning screen, the HUD and `client/index.html`. The types pass. The tests were not run and nobody has looked at a screenshot.

**Job:** the interface of phase 4. You own `client/src/ui/*`, `client/index.html` and `client/src/{prompts,names,recipe}.ts`, and may pass new values through `client/src/game.ts`. Keep the look (dark green enamel signs, cream and gold, Baloo 2 for words, Figtree for numbers, icons from `client/public/assets/icons`; where an icon is missing use the nearest one and list it under needs). Build: the sign at each piece of land for sale (price, one line of what it brings, hold E; quiet when it cannot be paid), one line in the morning about the next thing within reach ("120 more and the paddock is yours"), the shop with at most three tabs (seeds, farm, gear), the morning's choice between the regular order and the special order (the customer's name, the wish, what it pays and gives), the wish on the order line and card, the new dishes in the recipe picker, mushrooms in the counts, the three materials shown only where they are used, choosing one blueprint per weapon, turret, kitchen and field each morning, boots and belt per player, glue trap and shell wall behind key 4, prompts for clearing weeds and for the barn's board and stove with its dial, and one-line lessons for the new things, one at a time, each when it first matters. Nothing may cover the middle of the screen in a fight. Look at your own screenshots at 1440x900, 1280x720, 1024x768 and with 24 px text, and judge them as a strict art director.

**Known to be wrong on the base:** the shop lists Mushrooms at 0 coins with broken icons, and the purse shows a broken mushroom icon.

## land (branch `p4-land`, ports 8863 and 5263)

**State at the pause:** two commits on the base. bececb7 adds models: a for-sale sign, a barn whose doors slide, and a stone windmill with its sails apart. b123e7f saves unfinished, unreviewed work: `client/src/scene/layout.ts` and `client/src/scene/land.ts` are in the middle of a change. The types do not pass: `gates.ts`, `ground.ts`, `stage.ts`, `scenery.ts` and `layout.test.ts` still ask for names that moved (`LANTERNS`, `LAMPS`, `PATHS`, `WORN_AREAS`, `ZONE_AREAS`, `splitRustlers`).

**Job:** the look of the land as it is bought. You own `client/src/scene/{stage,ground,scenery,layout,dressing,gates,omens,seeThrough,view,road}.ts` and `client/src/art/*`, and may make the small edits in `client/src/scene/field.ts` and `scene.ts` that drawing only owned tiles needs. The rules are in `shared/land.ts` and `shared/world.ts` (16 combinations of land, fence and ways in moving out, 120 tiles in all, the overgrown east field cleared tile by tile, the woodland's mushroom beds, the barn's board and stove, the windmill's compost). Build: land not bought stays wild and closed but shows a for-sale sign post at its fence; buying it is an event one sees (the fence between comes down or opens, the outer fence and its lanterns and ways in appear, paths join up, plots show); only tiles of owned land are drawn; overgrown tiles look overgrown until cleared; the barn opens with a kitchen corner where the rules put it; the windmill turns and has a place where compost appears; the camera's limits, the see-through effect and the signs of a coming wave follow the new fence. Everything solid stands where the rules have it for every combination: extend the layout test to all 16. Stay within 200 draw calls and 1.3 million triangles with all land bought (the helper folder's `view` and `world` folders have the bench). Models: `client/public/assets/models` and the unpacked CC0 packs in the helper folder's `packs` through `tools/models`; add yours in your own file under `tools/models`. Look at your own pictures of each piece of land before and after buying, by day and at night, and judge them as a strict art director.

**Known to disagree:** the barn and windmill drawn by the scene stand at (-12.6, -22.8) and (-22.5, -21.5). The rules place them at `BARN` (-7.3, -20) and `WINDMILL` (8, -20), and the counter and compost bin on `p4-models` follow the rules. The scene must follow the rules.

## Joining them (on branch `phase-4`, ports 8864 and 5264)

Merge, one by one with `git merge --no-ff`: `p4-combat`, `p4-interface`, `p4-land`, `p4-models`. Keep both sides' behavior in conflicts. Then do this wiring, which the pictures' builder listed:

* `client/src/game.ts` passes `land`, `fitted`, `worn` and `clearing` into `scene.render`, plus `thorns`, `finds` and `compost` from phase 3.
* `crateBonus` goes into the snapshot.
* Every stand-in a part listed under "needs" is replaced by the real thing.

Pictures that were called weak by their own builder, to look at after the join: blueprints on small icons, glue traps at night, drops at game distance.
