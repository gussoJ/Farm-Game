# Phase 8: pests with a point

Built on phase 5, and built fifth in the order, after phases 21, 16 and 17 and before phase 18 (the order is in `docs/ROADMAP.md`). The mole, the harvester pest, crossfire and passing a mushroom come from the earlier phase 5 plan; the loaded harvester, the bloated slug and the dig night come from `docs/LONGTERM.md`. Same rules as ever: every attack can be seen coming, and health stays modest. Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** each new pest makes the pair do something no earlier pest asked, and the play script's average and clumsy pairs stay inside the crops-lost band of `docs/PHASE1.md` section 5 and the health and someone-down band of `docs/PHASE21.md` section 1 with it as without it. That check is run for every new pest, card and rung from here on.

## 1. A worth for each new kind

A night is still counted in slugs, and squads keep their `SQUAD_WORTH`. A kind that comes by itself gets a worth of its own: mole 3, harvester pest 2, bloated slug 2. A new pest needs that one number and its row in the target table, nothing else in the director.

* A night's total does not change, so nights do not grow and the snapshots stay as heavy as they are.
* At most 2 moles at once, like beetles. At most one of this phase's kinds on a night until day 30, then two (phase 11 says the same day).

## 2. Mole (from day 9)

It does not care about the fence. It travels underground as a mound of earth that moves at 1.5 m/s and can always be seen, in fog too. It comes up next to a crop or a structure inside the farm. For 1.2 s it sits there blinking, which is its weak point. Then it bites: a crop is gone, or a structure takes 30. It goes back under and picks the next target. After three bites it leaves, as every other pest leaves once it has eaten: three is its worth, and it counts as three in `eatersOf` (`shared/nights.ts`), so the cap of eaters per crop still holds. 50 health. A mortar burst on the mound, or E while standing on it, pushes it up staggered. It teaches the pair to look inward. A scarecrow turret aims at a mole that is up as it aims at a slug, and never at a mound (phase 17 counts on it).

* New squad, *Tunnel:* a mole comes up inside while a battering ram is at the wall. Worth 8.
* **Dig night** (from day 22, opened by the first mole beaten), a new kind of night: half of it is moles, the rest shy slugs from one side.

## 3. Harvester pest (from day 18)

A fast beetle-mouse that ignores players. It goes for the crop worth most, ripe or not, by the crow's rule (`mostValuable` in `shared/crows.ts`: seed price times growth), because a well-run field holds no ripe crop at night. It takes it in 2 s and runs for the nearest way out at 5 m/s. 35 health. Killed before it leaves, it drops the crop and, one time in ten, a golden seed. It is the "drop everything" target. A scarecrow turret aims at it as at a slug (phase 17 counts on it).

* **The golden seed gets its use in this step,** the first that pays one, so nothing is ever paid that does nothing: planted like its crop, it ripens golden whatever its points (phase 3's surprise already has that path). No branch has a golden seed yet; `SeedId` gains it here.
* Until phase 12's sports exist, "rare seeds" anywhere in these plans means the seeds of phase 3's defensive plants.

* New squad, *Snatch:* two harvester pests behind a screen of shy slugs. Worth 8.
* **The loaded one** (from day 26, opened by the first harvester pest beaten, about one night in three): one harvester arrives already carrying a bulging gold sack. Same body, painted gold. It takes nothing and crosses the farm from one way in to the opposite one in about 12 s. Killed before it leaves, it drops 2 of the material the farm has least of. Missed, nothing is lost. It is a second way to get materials, still earned by aim, and it is the golden pest of `docs/IDEAS.md`.

## 4. Bloated slug (from day 28)

A flag on the slug, not a new body: swollen, with a glow that pulses faster as it gets close. It heads for the nearest wall or player. Within 1.5 m it stops and swells for 1.2 s while a ring shows 2 m, then bursts: 25 to players, 40 to walls, 25 to other pests. 20 health. Killed before it swells, it bursts where it is and hurts only pests. So it is shot early, and best while it is inside a pack. At most 3 a night.

## 5. Playing together

* **Crossfire:** an enemy hit by two *different* weapons within 1 s takes double poise from the second hit. That makes the shooter and mortar pair (or crossbow and blunderbuss) a real team instead of two people shooting at one thing.
* **Pass a mushroom:** a player can carry up to 2 of the phase 3 mushrooms. G throws one 4 m toward the aim, and the partner picks it up by walking over it and eats it with E. Ammunition is each player's own (the owner's decision on own things, in `docs/ROADMAP.md`); only healing is passed.

## 6. What the player sees

* First meetings, 4 s each: "Mole. Hit it when it blinks." "Harvester. Stop it before the fence." "Gold sack. Do not let it leave." "Bloated slug. Pop it far away."
* Each kind gets its page in the book (phase 5).
* Looks: two new bodies, the mole and the harvester pest, chosen from the CC0 packs and recolored like the slug and the crow. All nine new bodies of phases 8, 10 and 11 (mole, harvester pest, weasel, cart, farmhand, nest builder, nest, Mole King, Nest Mother) are rendered in one batch for the owner before phase 17 starts, together with phase 17's three makes and phase 18's stones, so no later step waits for a pick. The packs had no slug and no crow, so this may again mean stretching something else.

## 7. Over the network

* A mole underground is a compact motion with a flag. Coming up is judged against what each player saw (`past.ts`), like every other hit.
* The loaded harvester and the bloated slug are flags on bodies that already travel.

## 8. Saves

Version 10. The new lists start empty.

## 9. Order, each step can go live alone

1. **The worths, the mole and the dig night.**
2. **The harvester pest and the loaded one.**
3. **Crossfire and passing a mushroom.**
4. **The bloated slug.**

## 10. Not in phase 8

* The saboteur (phase 10), the nest builder and the new elites (phase 11).
* Pests that are an old pest with more health or resistance.
* A rifle: the crossbow and phase 4's slug shot already reward a careful aim. Phase 20 brings a precision weapon.
* Magazines and reloads: phase 2 took ammo off the screen on purpose, and a reload key means more messages on a plan that counts them.
* A material of the mole's own. Three materials, no more.
