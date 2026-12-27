# Phase 10: machines with a catch

Built on phases 8 and 9. The saboteur, the harvest cart and the robot farmhand come from the earlier phase 5 plan, where the machines were rows in the shop; the lean that stood here is cut (section 3). Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** machines take a chore off every morning, a night with a saboteur is never won by building alone, and no morning is only chores.

## 1. The saboteur (from day 34)

A weasel that comes in on the side where neither player is. It goes for turrets, sprinklers, lanterns, carts and the farmhand, and for the water tower's valve when it is open. It does no damage and takes nothing away: a touched thing stays stopped until a player mends it (E, 2 s), shown by sparks and a crooked hat. A cart or a sprinkler still stopped at dawn does not work that morning, so leaving the fight to mend is a choice. That is the one rule; the earlier "stopped for 10 s" is gone. 25 health, quick, flees when shot. Worth 2. It keeps automation a thing to look after.

* It comes in this phase's first step, before any machine, because turrets and sprinklers are already worth stopping.
* The target table of phase 2 gets weights for sprinklers, lanterns and machines, for the saboteur only. The code has none yet.

## 2. The machine shed, at the broken cart in the south paddock

A project (phase 9's rule). The paddock has to be bought first.

| Stage | Money | Crops | Days of work | Also | Gives |
|---|---|---|---|---|---|
| 1. The cart mended | 300 | 10 | 2 | | a **harvest cart** |
| 2. The lean-to | 300 | 10 | 2 | | a second cart |
| 3. The farmhand | 800 | 30 | 4 | 3 shell | the **robot farmhand** |

* **Harvest cart:** parked beside a plot and moved by day like a turret. At dawn it picks every ripe crop of that plot. Cart-picked crops lose one quality step, so good and golden ones are still worth picking by hand.
* **Robot farmhand:** by day it waters and replants one chosen plot with what stood on each tile, from plain seeds only: never a golden seed, a sport or a defensive plant's seed. At night it stands in the shed.
* **More carts.** Once the lean-to stands, more carts are bought at the shed's sign with the farm's money: `nextPrice` (phase 17) from 300 with the factor 1.5, as phase 20's helicopters are. Never refused (the owner, 2026-12-21: nothing built is refused for its number). The first two still come with their stages. The farmhand stays one: it is a helper, not a thing built in numbers.
* **Nothing is fed.** The farmhand of the earlier plan ate 2 byproducts every morning. That was upkeep on something already earned, and it is gone. What stays is the saboteur: a machine it touched stays stopped until it is mended (section 1).
* With the sprinkler line at the water tower (phase 9), no automation is a row in the shop. No farm will ever need a refund for one.

## 3. The lean (cut)

Cut. The earlier plan let the director lean 20% toward what a farm relies on. On a share of a few bodies that mostly rounds to nothing, and it was never announced, so it could not be a decision. The worths of phase 8 and the easing after a bad night (phase 6) already cover the guide's adapting director.

What a saboteur night does get is a task, by phase 6's rule: no machine stays stopped longer than 10 s.

## 4. What the player sees

* First meeting: "Saboteur. Chase it off your machines."
* A stopped machine slumps and sparks, and a line shows around it for whoever can mend it with E.
* The cart rolls along its plot at dawn. The farmhand is a small robot from the CC0 packs.

## 5. Over the network and in the save

* Carts and the farmhand are structures with a plot. The farmhand is one more moving body, by day only, when no enemies are about.
* Version 17. The shed is in `projects`, at stage 0 on old farms. Each finished stage writes the first `stage:shed:<n>` and so raises the home base level by one (phase 18).
* Three new bodies to model: the weasel, the cart, the farmhand. The shed's lean-to is the only new building piece.

## 6. Order, each step can go live alone

1. **The saboteur and its targets.**
2. **The shed's first two stages: the carts.**
3. **The farmhand.**

## 7. Not in phase 10

* Feeding, fuel, ammo or materials to keep anything running.
* Pests that carry off what was built. The saboteur stops things; it does not steal them.
* **Drones, artillery, anti-air, a mortar turret:** not here. Phase 17 has the kinds of turret, phase 20 the helicopter.
* Damage upgrades for the scarecrow turret. Its poise stays 0 on purpose; phase 4's blueprints give it its choice, and phase 17 adds other kinds beside it.
* Fertilizer dispensers, planters apart from the farmhand, processing machines.
* A lean of any kind (section 3).
