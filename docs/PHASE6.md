# Phase 6: nights that differ

Built on phase 5. The night cards, the lantern and the barrel come from the earlier phase 5 plan; guard nights and the easing after a bad night come from `docs/LONGTERM.md`. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** one dusk in two, the forecast changes where the pair stands or what they build, and the forecast is still one line.

## 1. Night cards

From day 6, one night in two has one card, named at dusk with the night's kind. After day 20 two can share a night. Only three:

| Card | Rules | What it asks of the pair |
|---|---|---|
| **Rain** | The field counts as watered tomorrow. Mortar pulp and spitter puddles last twice as long. Everyone walks 10% slower off the paths. | Save the watering time; fight from the paths. |
| **Fog** | Beyond 10 m from a player or a lantern, enemies show only as shapes: no health bars, no kind. Telegraphs, lanes and rings always show in full. | Build lanterns, stay closer together, ping more. |
| **Wind** | It blows from one side, told at dusk. Lobbed things (mortar shells, globs, clods) drift 1 m with it. Crows come only from upwind. | Stand upwind of spitters; guard the upwind field. |

* Fog changes only what is drawn, never what the server decides. Both players see the same.
* Paths are boxes in `shared/world.ts`, laid over the lanes the ground already shows. Phase 13 lets players lay more.

## 2. Two things to build

Placed like walls, with key 4, during the day or at dusk.

* **Lantern** (20 money, or 1 slime at the bench). In the shop from the farm's first night card. Lights 6 m: it clears fog there, and crows never mark a crop in its light. Reviving in its light takes 1 s instead of 2. At most 6.
* **Explosive barrel** (3 pumpkin seeds and 1 shell at the bench). Its recipe appears with the farm's first shell. Only a player's shot sets it off, or a beetle that charges into it, which turns the beetle over. 3 m, 60 damage to enemies, 40 to walls, 20 to players. Placing it is the whole decision. At most 4.

## 3. A task for the night

From day 8, one night in four has a task, named at dusk. Phase 6 has one task; later phases add more. There is never more than one a night, and it is always paid the same way: a kept task is the night's third star, in place of Craft (phase 5).

* **Guard.** At dusk a ribbon goes up on the plot with the most worth ripening in it. That night crows mark there first and greedy slugs count its crops double. The task is kept if no crop of that plot is lost.
* Not on an elite night, and not when no plot holds at least 4 crops.

## 4. After a bad night

After a night of one star or none, the next night is planned with 15% fewer enemies. It never adds up over several nights, and it is not announced. A bad night stays something a farm recovers from.

## 5. What the player sees

* The forecast stays one line: kind, cards, first way in, then the task. "A swarm tonight, in fog, from the east gate. Guard plot C." With two cards: "in rain and wind". Nothing else is ever added to it.
* Rain: drops, darker ground, shining puddles. Fog: shapes. Wind: grass and smoke lean, and a small flag on the clock shows the side.
* A lantern's pool of light on the ground shows its 6 m.

## 6. Over the network

* Tonight's cards and task are made at dusk with the night and saved with it: two fields on the saved night. They travel in the slow part (phase 5), because they change once a day. The night view in the header does not grow.
* Wind drift lives in `shared/`, so a player's own mortar shot is predicted with it.
* Fog is drawn by the client.
* Lanterns and barrels are structures and travel like walls.

## 7. Saves

Version 8. Old nights have no cards and no task. One more counter in the book: `tasksKept`.

## 8. Order, each step can go live alone

1. **Rain and wind.**
2. **Fog and the lantern.**
3. **The explosive barrel.**
4. **Guard nights, and the easing after a bad night.**

## 9. Not in phase 6

* Nights where every pest is faster or tougher. Those are numbers, not rules.
* Poison ground (it comes as a twist in phase 15).
* **Thorn fence and slime trap:** phase 3's thornbush and phase 4's glue trap already do them.
* **Electric fence:** it needs a power system, which is a lot of rules for one wall.
* **A mortar turret, a seed cannon, drones:** structures that fight alone.
* **Healing or repair stations:** the lantern's quick revive, phase 3's mushrooms and phase 4's builder belt already do it, and a station would do it without a player.

It costs about 3 draw calls: lanterns and barrels as one batch each, rain as one.
