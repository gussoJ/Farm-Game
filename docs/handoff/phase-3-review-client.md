# Phase 3 review: the client

A read of the client side of phase 3 (scene, ui, audio, game wiring) on branch `phase-3` at commit 684cfa9. Findings are added as each is confirmed; most harmful first within what has been read so far.

## Problems

### 1. Soil level, and what a neighbor does, can only be read while sowing an empty tile in reach (medium)

* Where: `client/src/ui/hud.ts` lines 312 to 315, `client/src/game.ts` line 364, `client/src/controls.ts` lines 349 to 353.
* Case: the line with the four clods and the neighbor words is drawn only when the tool is seeds, and only for `pointing.highlight`, which is set only when a click on that tile would work. So with the watering can in hand, with no seeds left, on a tile out of reach, or on any tile that already has a plant, nothing on screen says the soil level or whether the crop there has the neighbor it likes. A player who gets a plain carrot cannot find out why. Nothing at all says what quality a growing crop is heading for.
* The HUD cannot do better today: `game.ts` passes it only `tile: pointing.highlight`. The tile under the pointer (`hovered` in `controls.ts`) never leaves the controls.
* Smallest fix: return `hovered` from the controls, pass it to the HUD, and draw the tile line (later the hover card) for any tile under the pointer whatever is in hand. For a tile with a crop, use that crop for the neighbor words.

### 2. Shade does not say soil level once tiles are watered, and the marks that do are a few pixels (medium, needs eyes)

* Where: `client/src/scene/soilLook.ts` lines 6, 7, 23 and 79 to 80.
* Case, from the colors in the code: dry plain soil is (169,113,63), dry good soil (141,93,57), dry rich soil (118,77,52). Watering multiplies by 0.62, so watered plain soil is (105,70,39): darker than dry rich soil. Watered tired soil (122,95,68) is as dark as dry rich soil. Tiles are watered every day, so darkness mostly says "watered". What is left to tell level 1 from level 2 is crumbs drawn at 43% strength (`smoothstep(1.5, 2.6, 2.0)`), each about 5 cm across on a 1.4 m tile, and they sit under the plant. Level 3 adds a worm 6 cm thick. At night all of it is darker still.
* Not checked: how it looks on a real screen. Checklist: water half of a plot that has all four soil levels, stand back at the normal camera, and name each tile's level, by day and at night.
* Smallest fix: draw crumbs at full strength from level 2 (`smoothstep(1.5, 2.0, level)`), make the specks about twice the size, and shade wet soil less (0.75) so the puddles say "wet" and the shade says "level". Problem 1's fix covers the rest.

### 3. Compost words show in a fight, and at night, in the middle of the farm (medium)

* Where: `client/src/prompts.ts` lines 159 to 161 and line 179.
* Case: the heap is not solid and stands on the way between plots. Within 1.6 m of it, with nothing to compost, `explain` shows "Compost takes 4 tops, vines or seeds of one kind. 0 baskets made" with no check for day or for a fight. With four or more tops it shows "Compost 4 tops. 2 baskets made" with an E key, because `isChore` only hides harvest and refill in a fight. Tops, vines and seeds are also ammunition, so that E sign in a fight invites spending ammunition.
* Also untrue: "baskets made" is the number in stock (`view.compost`), which goes down when a basket is used. "2 baskets ready" is what it means.
* Smallest fix: add `"compost"`, `"uproot"` and `"find"` (except mushrooms, which heal) to `isChore`, and give the hint `view.phase === "day" && !isInAFight(view, player)`.

### 4. Bites on a crop outlive the slug, the farm and the title screen (medium)

* Where: `client/src/scene/field.ts` lines 142, 160 and 165; `client/src/scene/scene.ts` `enterTitle` (line 431), which resets many parts but not the field.
* Case A, same farm: a slug eats 90% of a pumpkin and is shot. The meal belongs to the slug, so the crop is whole in the rules, but it is drawn 90% eaten until it is picked, through every growth stage (`startsWith(tile.crop)` keeps the bites). The next slug starts from zero while the picture stays at 90% and then the crop vanishes.
* Case B, title and next farm: bites are cleared only when the tile has no crop or another kind of crop. The title farm has a crop on every tile (pumpkins on tiles 0 to 3, tomatoes on 4 to 7, carrots on the rest), so a bitten carrot on tile 20 is still bitten on the title, and still bitten in the next farm opened if tile 20 has a carrot there.
* Smallest fix: let bites fade when no slug is eating that tile (a `bitten` that falls back to 0 over a second unless `bite` was called this frame), which fixes both cases in one place.

