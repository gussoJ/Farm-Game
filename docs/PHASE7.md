# Phase 7: something to aim for

Built on phase 5's counters and phase 6's tasks. Daily challenges come from the earlier phase 5 plan; contracts, regulars and lifetime goals come from `docs/LONGTERM.md`. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** every morning shows three open goals of different lengths, and at least once a week a pair plants or fights differently for one of them.

## 1. One rule: the goal

A goal is a counter from the book, a target, a last farm day or none, and a reward. It counts from the morning it was taken. A goal marked `atMost` is kept by staying at or under its target ("lose no crops"). Daily challenges, contracts and lifetime goals are this one rule at three lengths, and the night's task of phase 6 is the same idea at the shortest.

```ts
interface Goal {
  readonly id: GoalId;
  /** The counter's value when the goal was taken. */
  readonly from: number;
  readonly target: number;
  /** True for "at most" goals: kept while the counter stays at or under the target. */
  readonly atMost: boolean;
  /** Last farm day, or null for none. */
  readonly ends: number | null;
}
// Farm.goals: { today: Goal | null; week: readonly Goal[]; offered: readonly GoalId[] }
// A lifetime goal reached is a name in the book's firsts (name to day). It is paid when the name is written, so it pays once.
```

Goals count farm days, never the real date. A farm nobody opens loses nothing.

## 2. Today: daily challenges

One a morning from day 6, taken or ignored on the morning screen, and one slim line in the HUD while it runs. The reward is 40 money or a crate of rare seeds (the seeds of phase 3's defensive plants until phase 12's sports exist). Eight to start:

* Lose no crops tonight.
* Finish three enemies with the boot.
* Fill the order with two crop kinds only.
* Win the night without mending a wall.
* Nobody goes down tonight.
* Pick six good or golden crops today.
* Dodge five attacks perfectly between you.
* Have the full order waiting when the van comes.

No challenge can be failed by one player alone without the other being able to help.

* Each challenge has a check that runs in the morning, and one that cannot be met today is not offered: no "six good crops" on day 6, no "two crop kinds" when the order holds soup, sauce and pie.
* "Shoot down a crow while it carries" and "turn a beetle over" are not here. The night is planned at dusk, after the morning's offer, so they are dusk tasks of phase 6.
* Boot finishes read `finished`, the waiting order reads `tipped`. Mending no wall and the order's crop kinds read no counter: they are judged from the night's report and from the order itself, as the stars are.
* A challenge or a contract is one pick for the farm. Either player can change it on the morning screen until both are ready, as phase 4's special order does.

## 3. This week: contracts

From day 15. On a morning without a contract, three are offered, each from a different regular. The pair takes one or none. One runs at a time (two once the kitchen has its ledger, phase 9).

* A contract lasts 3 to 5 farm days and is sized to the farm: about a third of what its tiles can grow in that time, or of the pests its nights bring. The guide's own sizes (100 tomatoes) are more than the field can grow.
* Nothing is handed over. A contract watches a counter: crops picked, dishes the van took, pests beaten. What it costs is the planting and cooking done for it.
* A contract that runs out costs nothing. Three new ones are offered the next morning.

Four of phase 4's named customers become regulars:

| Regular | Wants | Example on 48 tiles | Pays |
|---|---|---|---|
| The Miller | many plain dishes | 12 soups in 4 days | 150 to 200 money |
| The Vicar | only the best | 5 golden crops picked in 5 days | 250 to 300 money, or a golden seed |
| Granny Oak | crops | 20 tomatoes picked in 4 days | rare seeds: the defensive plants' seeds, and sports once phase 12 is live |
| Old Tom | pests gone | 25 slugs in 3 nights; 15 boot finishes; 3 nights nobody goes down | a blueprint the farm lacks, or 3 of one material |

## 4. Someday: lifetime goals

Twelve to start, listed in the book's Farm tab from day 1, each with what it pays. Each pays something that plays; the golden seed has had its use since phase 8 (planted like its crop, it ripens golden).

* A goal reached is written into the book's firsts, its name and the day, and is paid on writing. So it pays once, and no new save field is needed.
* The lists are fixed. A later phase that adds elites, pests, dishes or buildings adds a goal of its own for them and never reopens one of these.
* On an old farm the upgrade pays once whatever the counters already meet (a farm on day 70 has its 25 and 60 nights).

| Goal | Pays |
|---|---|
| 25 nights | a golden seed |
| 60 nights | two golden seeds |
| Old Ironback and the Magpie Queen both beaten | a blueprint the farm lacks |
| 100 pests beaten with skill | the **hunter belt** |
| 10 golden crops picked | the **botanist belt** |
| 25 full orders | a pay raise |
| All six dishes of phase 4 served | a golden seed |
| The four pest pages of phase 2 finished | a blueprint the farm lacks |
| 10 three-star nights | 3 of each material |
| 5 tasks kept | a blueprint the farm lacks |
| A contract kept for each regular | a golden seed |
| All four pieces of land owned | a golden seed |

Two new belts, worn in phase 4's belt slot. There are still two slots. A belt is a thing to carry, so by the owner's decision on own things it is not shared: when the farm reaches the goal, each player is given their own. A weapon blueprint paid by a goal or a regular goes the same way; a turret, kitchen or field blueprint is the farm's.

* **Hunter belt:** a finishing blow also takes half the poise of every other enemy within 2 m, and never an elite's. It does not stagger them outright, so a pack is not finished in a chain.
* **Botanist belt:** a tile this player harvests does not tire (phase 3's soil rule skips it).

## 5. The morning's three

* The morning screen shows three open goals together, of three lengths: today's challenge, the contract with its days left, and the nearest "someday" (the lifetime goal closest to done, phase 4's next purchase, or from phase 9 a building stage). It replaces phase 4's single line.
* By day the HUD holds one slim line: the challenge, or the contract on its last day. At night there is only the task.
* The book's Farm tab lists all open goals. That is the quest journal; there is no other screen.

## 6. Over the network and in the save

Goals are the `goals` part of the slow part (phase 5), sent when a goal is taken, kept or ends. The live progress of open goals travels as plain numbers, not as the book. Version 15; `goals` starts empty. One more counter in the book: `contracts`, by regular. In phase 18's table `goals` is sorted to the place, and only home has any: challenges, contracts and regulars are home's, and no other place offers them. A goal's days are home rounds, which stand still while the pair is away. Its counter is the book's, so what the pair does in another place counts too.

## 7. Order, each step can go live alone

1. **The goal rule and daily challenges.**
2. **Contracts and the four regulars.**
3. **Lifetime goals and the two belts.**
4. **The morning's three.**

## 8. Not in phase 7

* Contracts that take crops away, or that punish a pair for missing them.
* Titles, ranks and prestige.
* A third gear slot, the jacket and goggles of the guide, equipment sets and pair bonuses: plain number bonuses, and phase 4 chose two slots. The direction asks only for a small number; question 5 in `docs/ROADMAP.md` asks whether a third comes later.
* A separate quest screen or a farm overview map. The book and the signs do it.
