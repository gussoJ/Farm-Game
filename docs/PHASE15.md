# Phase 15: the long nights

Built on phases 6 and 11; its pay uses phases 12 and 13. It is the guide's endless mode (`docs/LONGTERM.md`, section 14), on the farm the pair already has. Numbers are starting values in `shared/tuning.ts`.

**To be looked at again before it is built,** once phase 19 has been played. Since the owner's words of 2026-12-21 a farm's defenses may win a night alone (phases 17 and 18), and a rung climbed by turrets proves nothing. The likely change is small: on a long night only what the players themselves do counts toward its two stars, or the place's defenses stand down for it. Until that look, the plan below stands as written.

**The test for this phase:** a pair that has finished everything still loses rungs and tries again, and a pair that never asks for a long night never meets one.

## 1. Asking for one

* Open once the farm has beaten all four elites (a first, phase 5), and not before day 60. The Nest Mother first comes on night 45.
* On the morning screen each player can tick "a long night tonight". Both must. Either can take the tick back until dusk.
* There is no building for it and nothing to buy.

## 2. Rungs

A long night is the farm's next **rung**. With two stars or more the rung is climbed. With one star or none the same rung waits. Nothing else is at stake beyond what any night costs. The best rung is in the book with its day.

A rung never adds health or damage, and never brings more than a tenth more pests than the same farm's ordinary night. It changes what the night is made of. A new **twist** comes every fifth rung:

| From rung | Twist |
|---|---|
| 1 | a third way in on every wave |
| 5 | a second night card, whatever the day |
| 10 | a task on every long night |
| 15 | stinging ground: spitter puddles and mortar pulp do 4 a second to whoever stands in them, pests too |
| 20 | a wandering elite on every long night |
| 25 | no way in is named at dusk; only the rustle 3 s before each wave |
| 30 | two elites end the night together |
| 35 | the weather turns: the night's card changes at the heavy wave, told by the horn |
| 40 | every wave holds a pest that comes from inside or behind: a mole, a saboteur or a nest builder |

A rung carries up to three of the twists it has reached, always the newest, the others picked by the farm's random number. After rung 40 the rungs go on from the same nine. Nothing new arrives after that. Each twist is run through the crops-lost band of `docs/PHASE1.md` section 5 and the health and someone-down band of `docs/PHASE21.md` section 1 for the average and the clumsy pair before it goes live. The task of rung 10 is drawn from phase 6's six tasks, not Guard every time.

## 3. Pay

* Stars on a long night pay double (phase 5).
* Each fifth rung, the first time: a trophy on the board, a fence banner in that rung's color (one more kind of decor, phase 13) and a crate of sport seeds (phase 12).
* No titles, no ranks, and the farm is never reset.

## 4. What the player sees

* On a long night a small ladder with the rung's number sits beside the moon.
* The forecast stays one line. It names at most two cards and one task; other twists are small icons beside the rung number.

## 5. Over the network and in the save

* `rung` on the farm, the best rung in the book. Version 21. The ticks are not saved.
* No more bodies than today's nights, so snapshots and frame rate stay inside what was measured for them.

## 6. Order, each step can go live alone

1. **The tick, rungs 1 to 10, the best rung in the book.**
2. **Rungs 15 to 25.**
3. **Rungs 30 to 40, and the pay.**

## 7. Not in phase 15

* Pests with more health or resistance, on any rung.
* More bodies. Hard nights by headcount raise traffic and draw calls on the very nights that carry two cards.
* Prestige, resets, daily or weekly ladders tied to the real date.
* A long night forced on anyone. Ordinary nights stay as phase 11 left them.
