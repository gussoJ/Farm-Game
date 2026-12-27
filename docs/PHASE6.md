# Phase 6: nights that differ

Built on phase 5, after phases 8 and 11 (the order is in `docs/ROADMAP.md`). The night cards, the lantern and the barrel come from the earlier phase 5 plan; guard nights and the easing after a bad night come from `docs/LONGTERM.md`. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** one dusk in two, the forecast changes where the pair stands or what they build, and the forecast is still one line.

## 1. Night cards

From day 12, one night in two has one card, named at dusk with the night's kind. After day 40 two can share a night. Only three:

| Card | Rules | What it asks of the pair |
|---|---|---|
| **Rain** | The field counts as watered tomorrow. Mortar pulp and spitter puddles last twice as long. Players walk 20% slower off the paths; pests do not. | Save the watering time; fight from the paths. |
| **Fog** | Beyond 10 m from a player or a lantern, enemies show only as shapes: no health bars, no kind. Telegraphs, lanes and rings always show in full. | Build lanterns, stay closer together, ping more. |
| **Wind** | It blows from one side, told at dusk. Lobbed things (mortar shells, globs, clods) drift 2.5 m with it; the ring still shows the true landing spot. Crows come only from upwind. | Stand upwind of spitters; guard the upwind field. |

* Fog changes only what is drawn, never what the server decides. Both players see the same.
* Paths are boxes in `shared/world.ts`, laid over the lanes the ground already shows.

## 2. Two things to build

Placed like walls, with key 4, during the day or at dusk.

* **Lantern** (20 money, or 1 slime at the bench). In the shop from the farm's first night card. Lights 6 m: it clears fog there, and reviving in its light takes 1 s instead of 2. Nothing else. Light does not touch crows: four lanterns would light every home tile and take the thief out of the game. No cap (the owner, 2026-12-21): each next lantern costs half again as much as the last (20, 30, 45, ...).
* **Explosive barrel** (3 pumpkin seeds and 1 shell at the bench). Its recipe appears with the farm's first shell. Only a player's shot sets it off, or a beetle that charges into it, which turns the beetle over. 3 m, 60 damage to enemies, 40 to walls, 20 to players. Placing it is the whole decision. No cap; each one costs its shell.

## 3. A task for the night

From day 20, one night in four has a task, named at dusk. Phase 6 has four tasks; phases 10 and 11 add one each. There is never more than one a night, and it is always paid the same way: a kept task is the night's third star, in place of Craft (phase 5). A task kept on a night in which neither player damaged an enemy gives no star, so a held night (phase 18) keeps its two.

* **Guard.** At dusk a ribbon goes up on the plot with the most worth ripening in it. That night crows pick at random among that plot's crops while it has any (since 2026-12-26 crows choose at random, no longer by worth) and greedy slugs count its crops double. The task is kept if no crop of that plot is lost.
* **Two ribbons** (from day 54). Ribbons go up on two opposite plots. Kept if neither loses a crop.
* **Turn a beetle over,** only on a night whose plan holds a beetle, and **shoot a crow down while it carries,** only on a night with crows. Both were daily challenges in phase 7; the night is planned at dusk, so only a dusk task can know they can be met.
* From phase 10, on a night with a saboteur: no machine stays stopped longer than 10 s. From phase 11, on a nesting night: no nest lets out more than three. Phase 11 is built before this phase, so the nesting night's task line arrives with this step.
* Not on an elite night. Guard and the ribbons not when no plot holds at least 4 crops.

## 4. After a bad night

After a night of one star or none, the next night is planned with 15% fewer enemies. It never adds up over several nights, and it is not announced. A bad night stays something a farm recovers from.

## 5. Infestation night

From day 53, one more ordinary kind of night, made from built parts: heavy in spitters (the Crossfire and Screen squads), and its puddles last as long as on a rain night. No new body and no damage over time. It is the guide's infestation night for a pair that never asks for a long night.

## 6. What the player sees

* The forecast stays one line: kind, cards, first way in, then the task. "A swarm tonight, in fog, from the east gate. Guard plot C." With two cards: "in rain and wind". Nothing else is ever added to it.
* Rain: drops, darker ground, shining puddles. Fog: shapes. Wind: grass and smoke lean, and a small flag on the clock shows the side.
* A lantern's pool of light on the ground shows its 6 m.

## 7. Over the network

* Tonight's cards and task are made at dusk with the night and saved with it: two fields on the saved night. They travel in the `cards` part of the slow part (phase 5), because they change once a day. The night view in the header does not grow.
* Wind drift lives in `shared/`, so a player's own mortar shot is predicted with it.
* Fog is drawn by the client.
* Lanterns and barrels are structures and travel like walls.

## 8. Saves

Version 14. Old nights have no cards and no task. One more counter in the book: `tasksKept`.

## 9. Order, each step can go live alone

1. **Rain and wind.**
2. **Fog and the lantern.**
3. **The explosive barrel.**
4. **The tasks, and the easing after a bad night.**
5. **The infestation night.**

## 10. Not in phase 6

* Nights where every pest is faster or tougher. Those are numbers, not rules.
* Poison ground that hurts (it comes as a twist in phase 15). The infestation night only makes puddles last.
* **Thorn fence and slime trap:** phase 3's thornbush and phase 4's glue trap already do them.
* **Electric fence, a mortar turret, a seed cannon, drones:** not here. More kinds of turret are phase 17, and what the other places bring home is phases 19 and 20.
* **Healing or repair stations:** the lantern's quick revive, phase 3's mushrooms and phase 4's builder belt already do it, and a station would do it without a player.

It costs about 3 draw calls: lanterns and barrels as one batch each, rain as one.
