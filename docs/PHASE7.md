# Phase 7: something to aim for

Built on phase 5's counters. Daily challenges come from the earlier phase 5 plan; contracts, regulars and lifetime goals come from `docs/LONGTERM.md`. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** every morning shows three open goals of different lengths, and at least once a week a pair plants or fights differently for one of them.

## 1. One rule: the goal

A goal is a counter from the book, a target, a last farm day or none, and a reward. It counts from the morning it was taken. Daily challenges, contracts and lifetime goals are this one rule at three lengths, and the night's task of phase 6 is the same idea at the shortest.

```ts
interface Goal {
  readonly id: GoalId;
  /** The counter's value when the goal was taken. */
  readonly from: number;
  readonly target: number;
  /** Last farm day, or null for none. */
  readonly ends: number | null;
}
// Farm.goals: { today: Goal | null; week: readonly Goal[]; offered: readonly GoalId[] }
// Lifetime goals need no entry: they read the counters.
```

Goals count farm days, never the real date. A farm nobody opens loses nothing.

## 2. Today: daily challenges

One a morning from day 3, taken or ignored on the morning screen, and one slim line in the HUD while it runs. The reward is 40 money or a crate of rare seeds. Ten to start:

* Lose no crops tonight.
* Finish three enemies with the boot.
* Fill the order with two crop kinds only.
* Win the night without mending a wall.
* Nobody goes down tonight.
* Pick six good or golden crops today.
* Shoot down a crow while it carries.
* Turn a beetle over.
* Dodge five attacks perfectly between you.
* Have the full order waiting when the van comes.

No challenge can be failed by one player alone without the other being able to help.

## 3. This week: contracts

From day 8. On a morning without a contract, three are offered, each from a different regular. The pair takes one or none. One runs at a time (two once the kitchen has its ledger, phase 9).

* A contract lasts 3 to 5 farm days and is sized to the farm: about a third of what its tiles can grow in that time, or of the pests its nights bring. The guide's own sizes (100 tomatoes) are more than the field can grow.
* Nothing is handed over. A contract watches a counter: crops picked, dishes the van took, pests beaten. What it costs is the planting and cooking done for it.
* A contract that runs out costs nothing. Three new ones are offered the next morning.

Four of phase 4's named customers become regulars:

| Regular | Wants | Example on 48 tiles | Pays |
|---|---|---|---|
| The Miller | many plain dishes | 12 soups in 4 days | 150 to 200 money |
| The Vicar | only the best | 5 golden crops picked in 5 days | 250 to 300 money, or a golden seed |
| Granny Oak | crops | 20 tomatoes picked in 4 days | rare seeds (sports from phase 12) |
| Old Tom | pests gone | 25 slugs in 3 nights; 15 boot finishes; 3 nights nobody goes down | a blueprint the farm lacks, or 3 of one material |

## 4. Someday: lifetime goals

Twelve to start, listed in the book's Farm tab from day 1, each with what it pays. Each pays something that plays.

| Goal | Pays |
|---|---|
| 25 nights | a golden seed |
| 60 nights | two golden seeds |
| Every elite beaten | a blueprint the farm lacks |
| 100 pests beaten with skill | the **hunter belt** |
| 10 golden crops picked | the **botanist belt** |
| 25 full orders | a pay raise |
| Every dish served | a golden seed |
| Every pest page finished | a blueprint the farm lacks |
| 10 three-star nights | 3 of each material |
| 5 tasks kept | a blueprint the farm lacks |
| A contract kept for each regular | a golden seed |
| Every piece of land owned | a golden seed |

Two new belts, worn in phase 4's belt slot. There are still two slots.

* **Hunter belt:** a finishing blow also staggers every other enemy within 2 m.
* **Botanist belt:** a tile this player harvests does not tire (phase 3's soil rule skips it).

## 5. The morning's three

* The morning screen shows three open goals together, of three lengths: today's challenge, the contract with its days left, and the nearest "someday" (the lifetime goal closest to done, phase 4's next purchase, or from phase 9 a building stage). It replaces phase 4's single line.
* By day the HUD holds one slim line: the challenge, or the contract on its last day. At night there is only the task.
* The book's Farm tab lists all open goals. That is the quest journal; there is no other screen.

## 6. Over the network and in the save

Goals are in the slow part (phase 5). Version 9; `goals` starts empty. One more counter in the book: `contracts`, by regular.

## 7. Order, each step can go live alone

1. **The goal rule and daily challenges.**
2. **Contracts and the four regulars.**
3. **Lifetime goals and the two belts.**
4. **The morning's three.**

## 8. Not in phase 7

* Contracts that take crops away, or that punish a pair for missing them.
* Titles, ranks and prestige.
* A third gear slot, the jacket and goggles of the guide, equipment sets and pair bonuses: plain number bonuses, and two slots are the owner's limit.
* A separate quest screen or a farm overview map. The book and the signs do it.
