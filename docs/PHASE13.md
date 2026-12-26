# Phase 13: a farm of your own

Built on phases 5, 7, 9, 10 and 12. All of it comes from `docs/LONGTERM.md`, except the weathervane, flags and barn paint, which the earlier phase 5 plan gave for every tenth page of the farm book. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** two farms on day 60 can be told apart in one screenshot, at 60 frames a second on integrated graphics.

## 1. Decor to place

Placed and picked up like walls, with key 4, by day. A square holds one thing, decor or a structure. Decor stops nobody and no shot, so it can never seal the farm or change a pest's route.

| Kind | Price | Sold | Rule |
|---|---|---|---|
| Path stone | 10 | farm tab, from day 40, opened by the first building stage finished | None. It is decor. |
| Edging | 10 | farm tab | Ankle high. |
| Flower bed | 25 | farm tab | |
| Bench | 40 | farm tab | |
| Lamp post | 60 | the trader | A pool of light at night. A picture only; it is not a lantern. |
| Bird bath | 80 | the trader | |

* No cap (the owner, 2026-12-21). The first 40 pieces cost the price in the table; after that each next piece costs 5 more than the one before.
* No piece has a rule. A path stone that lifted rain's slowing on one 1.4 m square decided nothing, so it is decor like the rest, and this phase does not need phase 6.
* Decor is the place for money once the shop and the buildings are bought.

## 2. Earned, never sold

| Piece | Earned by |
|---|---|
| A small statue of each elite | beating it three times |
| Weathervane on the barn | 25 clean nights |
| Flags along the fence | 10 contracts kept |
| Barn paint, three colors to choose from | the buildings of phases 9 and 10 finished. Not the greenhouse, which the owner may still refuse |

Statues are placed like decor and cost nothing. The other three sit on fixed spots; the barn stands in the north grounds and is seen over the fence before that land is bought.

## 3. Trophies on the board

The notice board by the kitchen gets a shelf. One small trophy for each elite first beaten, each lifetime goal reached (phase 7) and each best that stood for ten days. The shelf is one merged model, rebuilt when a trophy is added.

## 4. What it costs to draw

* One batch per kind of decor: at most 7 draw calls for everything placed, 1 for the trophies, 3 for the fixed earned pieces.
* Decor gets the blob shadow (`client/src/scene/blobShadows.ts`), not a cast one. Whatever does cast a shadow (buildings, carts, the farmhand) is counted at two draws in the budget.
* The blob shadow pool is fixed at 58 today (`CAPACITY` in `client/src/scene/blobShadows.ts`) and `put` returns without drawing when it is full. In step 1 it grows by doubling, as the garden's batch does, and decor's shadows are put in last, after everything that moves, so a crow's or a shell's shadow is never the one dropped. A test places 120 pieces on a raid night and counts every shadow.
* About 170 draw calls are in use today. With every phase in, the game should stay under 220 on its busiest night. No figure in this roadmap was measured, so this step ends with a count on integrated graphics, with 40 and with 120 pieces placed.

## 5. Over the network and in the save

* Decor is the `decor` part of the slow part (phase 5): each piece is a kind and a square, about 250 bytes for 40 pieces, sent when one is placed or picked up.
* Version 19. Old farms have none.

## 6. Order, each step can go live alone

1. **Placing decor:** the four kinds of the farm tab.
2. **Trophies on the board.**
3. **Earned pieces, and the trader's two kinds.**

## 7. Not in phase 13

* Looks by tech tier for every building, as the first brief had them. Only project buildings grow (phase 9).
* Free text on signs.
* The farmer's own looks: phase 16.
* Fences and gates that close.
* Decor that needs upkeep, or that gives a bonus by number.
* Moving the plots, the kitchen, the well or the workbench. They are fixed, and the sites of phase 9 stand on them.
