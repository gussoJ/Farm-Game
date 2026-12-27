# Phase 11: nests and kings

Built on phase 8, after phases 18 and 19 in the order (`docs/ROADMAP.md`) and before phase 6. Nothing here uses phase 10. The nest builder and the two elites come from the earlier phase 5 plan; the nesting night and the wandering elite come from `docs/LONGTERM.md`. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** on day 50 no two nights of a week read alike, and each elite asks for a plan the pair had to talk about.

## 1. Nest builder (from day 38)

It walks to the quietest spot at least 10 m from both players and builds a nest in 6 s, a stack that visibly grows. The nest has 80 health and lets out a small slug (20 health) every 8 s until it is broken, at most 4 in all. The builder has 30 health and backs away from players. The choice is between the builder and the nest.

* Worth 6: the builder, the nest and its four, so a night holds no more bodies than it was counted for. Small slugs count as eaters.
* New squad, *Brood:* a builder behind a battering ram. Worth 11.
* **Nesting night** (from day 42, opened by the first nest broken), a new kind of night: two builders come with the opening wave, on opposite sides. Its task (phase 6's rule, so the third star): no nest lets out more than three. The task line arrives when phase 6 is built; until then a nesting night has no task.
* No daily challenge about nests: the night is planned at dusk, after the morning's offer (phase 7). The nesting night's task covers it.

## 2. Two more elites

Every fifth night still ends with an elite, announced at dusk with its name. Four now take turns: Old Ironback, the Magpie Queen, and

* **the Mole King** (first on night 30): three mounds at once, only one of them real. The real one shows a crown when it surfaces.
* **the Nest Mother** (first on night 45): she builds two nests, which share 8 small slugs between them, and shields them while she stands near. Draw her away, or break her first.

Reward as in phase 2: a golden seed and 60 money. Losing to one costs what it destroys, nothing more. Once phase 7's lifetime goals are live, this phase adds one of its own, the Mole King and the Nest Mother both beaten, and does not reopen phase 7's goal for the first two.

## 3. Wandering elite (from day 50)

On one ordinary night in ten, an elite the farm has already beaten walks in with the heavy wave. The night is planned 10 slugs smaller to make room for it. It is named at dusk like any elite: "A pincer tonight, from the west gate. Old Ironback is about." Its reward is the usual one.

## 4. After day 30

* From day 30 two of the new kinds can share a night (phase 8 says the same day). From day 40 two night cards can (phase 6).
* Nights grow by combinations up to day 60, then stay. Health stops growing at day 20.
* After that the ways up are the other places (phases 18 to 20) and the long nights of phase 15, and a pair has to ask for those.

## 5. What the player sees

* First meetings: "Nest builder. The nest or the builder?" "The Mole King. Only one mound wears the crown." "The Nest Mother. She guards what she builds."
* A nest is a stack of twigs and slime that grows, and shakes before it lets a slug out.
* Each gets its page in the book. Each elite first beaten is a first (phase 5).

## 6. Over the network and in the save

* A nest is an enemy that does not move: it is sent once and then only when its health changes.
* Small slugs and nests get the blob shadow (`client/src/scene/blobShadows.ts`), not a cast one. Whatever does cast a shadow counts as two draws in the budget.
* Version 13. The new lists start empty.
* Four new bodies: the builder, the nest, and the two elites, which are a bigger mole and a bigger builder with one added piece each (a crown, a shield).

## 7. Order, each step can go live alone

1. **The nest builder and the nesting night.**
2. **The Mole King.**
3. **The Nest Mother.**
4. **The wandering elite.**

## 8. Not in phase 11

* Elites or any fight by day. No enemy exists by day, and cooking stays calm.
* Elites met outside the fence at home. Other places have an elite of their own, at night (phase 19).
* Stronger copies of old pests, or a night where every pest resists more.
* Giant bosses. An elite is a new pattern on a body the pair already knows.
