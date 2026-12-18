# Phase 5: the long run

How phase 5 of `docs/DIRECTION.md` is built, on top of phases 1 to 4. Same rules: numbers are starting values in `shared/tuning.ts`, every attack can be seen coming, health stays modest, and turrets and machines never win a night alone.

**The test for this phase:** on day 25 a pair still makes a choice every morning and every dusk that they did not make on day 10, and no night can be won by building alone.

## 1. Four new pests, each a new problem

At most one new kind on a night until day 15, then two. The squads of phase 2 take them in.

* **Mole** (from day 7). It does not care about the fence. It travels underground as a mound of earth that moves at 1.5 m/s and can always be seen. It comes up next to a crop or a structure inside the farm. For 1.2 s it sits there blinking, which is its weak point. Then it bites: a crop is gone, or a structure takes 30. It goes back under and picks the next target. 50 health. A mortar burst on the mound, or E while standing on it, pushes it up staggered. It teaches the pair to look inward.
* **Harvester pest** (from day 9). A fast beetle-mouse that ignores players. It goes for the best ripe crop (golden first), takes it in 2 s and runs for the nearest way out at 5 m/s. 35 health. Killed before it leaves, it drops the crop and, one time in three, a golden seed. It is the "drop everything" target.
* **Nest builder** (from day 12). It walks to the quietest spot at least 10 m from both players and builds a nest in 6 s, a stack that visibly grows. The nest has 80 health and lets out a small slug (20 health) every 8 s until it is broken. The builder has 30 health and backs away from players. The choice is between the builder and the nest.
* **Saboteur** (from day 14). A weasel that comes in on the side where neither player is. It goes for turrets, sprinklers, lanterns, carts and the farmhand. It does no damage: a touch stops the machine for 10 s, shown by sparks and a crooked hat. 25 health, quick, flees when shot. It keeps automation a thing to look after.

Elites now rotate every fifth night: Old Ironback, the Magpie Queen, **the Mole King** (day 20: three mounds at once, only one of them real, and the real one shows a crown when it surfaces) and **the Nest Mother** (day 25: builds two nests and shields them while she stands near).

## 2. Night modifiers

From day 6, one night in two has one modifier, named at dusk with the night's kind ("A swarm tonight, in fog, from the east gate"). After day 20 there can be two. Only three:

| Modifier | Rules | What it asks of the pair |
|---|---|---|
| **Rain** | The field counts as watered tomorrow. Mortar pulp and spitter puddles last twice as long. Everyone walks 10% slower off the paths. | Save the watering time; fight from the paths. |
| **Fog** | Beyond 10 m from a player or a lantern, enemies show only as shapes: no health bars, no kind. Telegraphs, lanes and rings always show in full. | Build lanterns, stay closer together, ping more. |
| **Wind** | It blows from one side, told at dusk. Lobbed things (mortar shells, globs, clods) drift 1 m with it. Crows come only from upwind. | Stand upwind of spitters; guard the upwind field. |

Fog changes only what is drawn, never what the server decides. Both players see the same.

## 3. Two things to build

Placed like walls, with key 4, during the day or at dusk.

* **Lantern** (20 money, or 1 slime at the bench). Lights 6 m: it clears fog there, and crows never mark a crop in its light. Reviving in its light takes 1 s instead of 2. A saboteur puts it out for 10 s. At most 6.
* **Explosive barrel** (3 pumpkin seeds and 1 shell at the bench). Only a player's shot sets it off, or a beetle that charges into it, which turns the beetle over. 3 m, 60 damage to enemies, 40 to walls, 20 to players. Placing it is the whole decision. At most 4.

## 4. Automation in three steps

Each step takes work off the day, costs something a person still has to do, and gives the saboteur something to go for.

1. **Sprinkler line** (tech, 150): a sprinkler waters its whole row of the plot instead of the tiles next to it.
2. **Harvest cart** (tech, 300, one per plot, at most 2): at dawn it picks every ripe crop of its plot by itself. Cart-picked crops lose one quality step, so good and golden ones are still worth picking by hand.
3. **Robot farmhand** (tech, 800, from day 15): by day it waters and replants one chosen plot with whatever seeds the farm has. It needs 2 tops, vines or seeds of any kind every morning (E). Unfed, it sits and sulks. After a saboteur it needs a 2 s repair with E. At night it stands in the barn.

## 5. Playing together

* **Crossfire:** an enemy hit by two *different* weapons within 1 s takes double poise from the second hit. That makes the shooter and mortar pair (or crossbow and blunderbuss) a real team instead of two people shooting at one thing.
* **Lantern revive:** see above.
* **Pass a mushroom:** a player can carry up to 2 of the phase 3 mushrooms. G throws one 4 m toward the aim, and the partner picks it up by walking over it and eats it with E. Ammo is already shared by the farm, so only healing needs passing.

## 6. Rare crops and events

* **Giant pumpkin:** a golden seed planted on a 2 by 2 block of tiles grows for 5 days and must be watered every day. At the van it is worth 300. Placed as a wall it is three times as strong as a pumpkin wall. Harvester pests want it most.
* **Events**, at most one every three days, told in the morning:
  * **Market day:** one dish pays half again as much.
  * **Trader:** one blueprint at half price, today only.
  * **Seed swap:** two crates of one rare seed lie at the far fence.

## 7. Daily challenges

Optional, one a morning, chosen or ignored on the morning screen, shown as one line in the HUD while it runs. The reward is 40 money or a rare seed. Eight to start, for example:
* Lose no crops tonight.
* Finish three enemies with the boot.
* Fill the order with two crop kinds only.
* Win the night without mending a wall.
* Break a nest before it lets anything out.

No challenge can be failed by the partner alone without the other being able to help.

## 8. After day 20

* Two modifiers can share a night, and the elites rotate through all four.
* Nights grow by combinations up to day 30, then stay. Health stops growing at day 20.
* **The farm book** (morning screen): firsts and bests. Each kind finished, each golden crop, the longest streak, nights with nothing lost. Every tenth page gives a cosmetic for the farm, such as a weathervane, flags or a painted barn.

## 9. Over the network

* A mole underground is a compact motion with a flag. Coming up is judged against what each player saw (`past.ts`), like every other hit.
* Wind drift lives in `shared/`, so a player's own mortar shot is predicted with it.
* Modifiers, events and the day's challenge are in the header. Fog is drawn by the client.
* Saves: version 7, and each step below adds only fields with empty defaults.

## 10. Order, each step can go live alone

1. **Nights that differ:** rain, fog, wind, the lantern, the explosive barrel.
2. **Pests with a point:** mole and harvester pest, crossfire, passing a mushroom.
3. **The farm that helps itself:** sprinkler line, harvest cart and farmhand, with the saboteur in the same step so machines never come without their counter.
4. **The long run:** nest builder, the two new elites, the giant pumpkin, events, challenges, the farm book.

## 11. Left out on purpose

* **Thorn fence:** the phase 3 thornbush already does it.
* **Slime trap:** the phase 4 glue trap already does it.
* **Seed cannon:** another turret, and the turret blueprints already give the choice.
* **Electric fence:** it needs a power system, which is a lot of rules for one wall.
* **Frenzy and migration nights:** these are wave mixes, not rules, and the squads can already do them.
* **Dropping ammo:** ammo belongs to the farm, so there is nothing to pass.
* **Structures two players switch on together:** a new interaction for little play.
* **Seasons, prestige and resets:** the farm book and the rotation give a long run without throwing the farm away.
