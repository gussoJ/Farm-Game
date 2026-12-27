# Phase 9: built over days

Built on phases 5 and 7. The buildings come from `docs/LONGTERM.md`; the sprinkler line comes from the earlier phase 5 plan, where it was a row in the shop. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** from day 24 a pair always has a stage that is owed something, at least once gives up part of an order to feed a site, and every finished stage changes how the next day or night is played.

## 1. One rule: the project

* A **site** is a fixed spot with a sign. Every site in this phase stands at something each saved farm already has, on the home farm, so no land has to be bought and nothing has to be moved.
* A project has three **stages**. A stage is paid at the sign (walk up, see what is owed, hold E), on any day, a little at a time, in three parts:
  * **money**;
  * **crops** of any kind, from the farm's stock, plainest first. So a site competes with the van and the workbench for the harvest;
  * **days of work.** Once money and crops are paid, the building grows by one day each time the van leaves with a full order. A missed order delays a stage and costs nothing.
* Nothing is paid in dishes, so a site never adds cooking. Nothing is owed after a stage is done: no upkeep, ever.
* One stage is in work at a time on the whole farm, the first that was paid up.
* Each stage adds to the building, with scaffolding while it is in work, and each finished stage adds one rule. Each finished stage also raises the home base level by one (phase 18): it writes the first `stage:<site>:<n>` into the book (`stage:tower:1` and so on), which is all that the level and phase 16's points read. No site stands on the portal's nine squares (phase 18, section 3).

| Stage | Money | Crops | Days of work | Also |
|---|---|---|---|---|
| 1 | 200 | 10 | 2 | |
| 2 | 400 | 20 | 3 | |
| 3 | 800 | 30 | 4 | 3 of one material |

The three buildings cost 4,200 money. Phase 4's shop holds about 4,000, bought once. No income was simulated; the prices are a first guess.

## 2. Water tower, at the well (sign from day 24)

1. **The tank.** A sprinkler waters its whole plot, not only the tiles next to it.
2. **The valve.** At dusk either player can open it with E at the tower. Tonight every tile a sprinkler reaches is wet, and pests eat half as fast on wet tiles. Tomorrow the tank is empty and no sprinkler waters. The sign says it at dusk: "Open: slow eating tonight, dry field tomorrow." On a rain night it is free, because rain waters tomorrow's field anyway. Rain itself does not make tiles wet for this.
3. **The main.** One plot of the pair's choosing (E at its corner post) is watered at dawn by the tower. Not on a morning after the valve was open.

## 3. Workshop, at the workbench (sign from day 32, opened by the first elite beaten)

1. **The rack.** Blueprints can be changed at dusk as well as in the morning, once the forecast is known.
2. **The grindstone.** At dusk a golden crop can be ground into one weapon's ammo, with E at the bench and the weapon in hand: a carrot for the crossbow, a tomato for the mortar, a pumpkin for the blunderbuss. Until dawn that weapon works one level higher. A weapon at level 3 takes double poise with its shots instead. One weapon a night.
3. **The second vice.** Each player picks one weapon they carry to hold both of phase 4's blueprints for it at once: twin bolts that are barbed, three small sticky shells, a heavy ball with the spring stock's kick, or a rapid marker. The pick is changed like any blueprint (in the morning, or at dusk once the rack stands). Every other weapon, the turret, the kitchen and the field still hold one. (The stage's first rule, a blueprint each, came true earlier with the owner's decision on own things, so it was replaced on 2026-12-26.)

## 4. Kitchen, where it stands (sign from day 40, opened by the first contract kept)

1. **The order board.** From noon, tomorrow's regular order is on the notice board by the kitchen, which stands since phases 1 and 2. This stage adds a page to it, not a second board. Plant for it, and save crops for it. The order is rolled a day early for this (`orderFor` runs at dawn today, in `shared/phases.ts`).
2. **The ledger.** Two contracts can run at once (phase 7).
3. **The oven.** A seventh dish, the **golden roast**: one golden crop of any kind and one pumpkin. It pays like a feast, is never in the regular order, and the Vicar's contracts ask for it. Until the oven stands it is a grey shape in the book.

Leftovers still vanish at the end of the day. No stage keeps a dish overnight, and none adds a thing to watch while cooking.

## 5. What the player sees

* The sign shows the stage's three parts as three short bars. No menu.
* Scaffolding grows a little each morning after a full order. Nobody has to be drawn building it.
* An open valve: the tower drips, and wet tiles shine.
* A ground weapon glows gold until dawn.
* The morning's three (phase 7) names the stage nearest to done. The three buildings of this phase finished is one more lifetime goal: a fixed list, as phase 7 wants. A later building adds a goal of its own.

## 6. Over the network and in the save

* `projects`: for each site the stage reached and what has been paid. It is the `projects` part of the slow part (phase 5), sent alone when a payment or a day of work changes it. A building stage belongs to the farm, so both players have it.
* Version 16. Old farms have every site at stage 0, and keep their sprinklers as they are.
* Art: one merged model per building, so three draw calls in all. Each stage is one more kit piece on the stage before, nine pieces from the CC0 packs. That is the biggest art job since the kitchen, which is why each building is its own step and why the roadmap counts this phase as two days.

## 7. Order, each step can go live alone

1. **The project rule and the water tower.**
2. **The workshop.**
3. **The kitchen.**

## 8. Not in phase 9

* **Laboratory:** the book's firsts and phase 4's shop already turn finds into unlocks.
* **Storage building:** nothing on the farm is capped, so there is nothing to store.
* **Orchard:** new fruit, new dishes, tree art, and upkeep.
* **Reinforced perimeter and gates:** the farm must never be sealable, and phase 4 has the shell wall.
* A shelf that keeps dishes overnight, or stages paid in dishes: cooking stays calm.
* Sites on ground outside the four pieces of land of phase 4.
