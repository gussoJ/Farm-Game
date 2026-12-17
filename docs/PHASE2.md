# Phase 2: combat depth

How phase 2 of `docs/DIRECTION.md` is built, on top of `docs/PHASE1.md`. Same rules: every number is a starting value in `shared/tuning.ts`, every attack can be seen coming, and health pools stay modest. Difficulty comes from what enemies do together.

**The test for this phase:** in a fight the player always has a better option than holding the fire button, and knows it.

## 1. Stagger and finishing moves

* Every enemy has **poise**. Hits take some of it: seed 2, turret pellet 1, bolt 9, burst 14, blunderbuss 6 per pellet. It comes back after 1.5 s without a hit. Poise: slug 12, spitter 16, crow none, beetle 45.
* At zero the enemy is **staggered** for 1.8 s: it stops, sways, glows softly, takes half again as much damage, and a small ring shows how long that lasts.
* **Finish:** next to a staggered enemy, E does a finishing blow (0.4 s, nothing can hurt the player meanwhile). It kills slugs and spitters and takes 70 health from a beetle. Reward: 10 health, 25 stamina, 4 ammo for each crafted weapon the farm owns.

## 2. Perfect dodge

* A dodge started at most 0.18 s before something would have hit (as the player saw it) is perfect. The world holds its breath for 0.15 s on that player's screen only (effects and enemies' pictures, never the rules), a clear chime, a ring of light.
* Reward: 34 stamina back, and the next shot within 2 s does double damage and double stagger.

## 3. Weapons

| Weapon | For | How it feels | Level 2 | Level 3 |
|---|---|---|---|---|
| Seed Shooter | small and fast enemies, finishing off | quick, light, **never runs out** | - | - |
| Carrot Crossbow | rows, weak points | a click, a heavy bolt, a slow reload | 15% faster reload | a bolt that kills flies on to the nearest enemy within 5 m |
| Tomato Mortar | groups, armor | heavy, slow, arcs over things | wider splash | leaves pulp for 4 s that slows |
| Pumpkin Blunderbuss (new) | panic, beetles up close | 7 pumpkin seeds in a cone, 4.5 m, pushes the shooter back 0.5 m, 1.1 s between shots | 2 more seeds | a hit at under 2 m staggers at once |

* The Seed Shooter no longer uses ammo. Carrot tops feed the crossbow, tomato vines the mortar, pumpkin seeds the blunderbuss and wall repairs. The screen gets simpler for it.
* Holding a heavy weapon (mortar, blunderbuss) walks 10% slower.
* Every enemy has a **weak point** that is easy to see: the slug lying flat after a lunge, the spitter's swollen glowing throat, the beetle's soft back end and its belly when it is turned over, the crow while it pecks or carries. Hits there do double damage and show a bigger, golden number.

## 4. Who goes for what

A table, one row per kind, with weights for players, crops, walls, turrets, sprinklers and the kitchen. Being shot moves a player up the list for 6 s, by kind (slugs a lot, beetles a little). Enemies of one wave share targets instead of all choosing the same.

## 5. New enemies

**Armored Beetle**, from day 5. The heavy one.
* Marches slowly (0.8 m/s) to walls and turrets, else to the nearest player. 150 health, no extra health per day beyond 20%.
* Armor in front and on the sides: seeds and pellets do 10%, bolts 30%, bursts 60%. From behind: everything, doubled.
* **Charge** at a target 3 to 9 m away: lowers its horn and scrapes the ground for 0.9 s, a long lane shows, the aim is fixed after 0.5 s. Then 8 m/s for up to 9 m, 40 damage, throws the player 2 m. If it runs into a wall, rock, tree, hay or the fence it **turns over** for 3 s: belly up, double damage, can be finished at once. A wall takes 60 damage.
* **Slam** when someone is within 1.8 m for a while: raises its shell for 0.8 s, a ring of 2.2 m, 30 damage, then its back end is open for 1.2 s.

**Spitter**, from day 4. The one that keeps you moving.
* Keeps 6 to 8 m away from players, behind others if it can. 40 health. Backs away when someone comes close, slower than a player walks.
* **Spit:** its throat swells and glows for 0.8 s (the weak point), then a glob flies in an arc for 0.9 s to where the player will be. A ring shows where it lands: 1.1 m, 20 damage, and a puddle that slows for 3 s. Dodging or changing direction beats it.
* Shoots at turrets when no player is within 12 m: a hit stops a turret for 4 s.

**Looks:** built from the CC0 Quaternius monsters and the game's palette, recolored and extended like the slug: friendly, a little silly, never horror.

## 6. Combinations

Waves are made from small squads with a point, not from loose numbers:
* *Battering ram:* a beetle, with three slugs behind it, for a wall or a way in.
* *Crossfire:* two spitters behind three bold slugs.
* *Heist:* two crows while everything else is on the other side of the farm.
* *Bait:* a beetle that walks in alone, and 4 s later a pack from the opposite side.
* *Screen:* shy slugs in front of a spitter.

The escalation and heavy waves of a night use one or two squads, the final wave two or three. No squad twice in a row. At most 2 beetles and 4 spitters at once. Everything that needs a player (a spitter, a crow, a beetle's back) is in every night from day 4 on, so turrets never win alone.

## 7. Elites

Every fifth night ends with one, announced at dusk with its name. A new pattern, not just more health.
* **Old Ironback** (day 5, then every tenth): a beetle half again as big, 350 health. Charges up to three times in a row, turning between, and only turns over on the third. Between charges it digs in and throws clods in a ring of five that can be walked between.
* **The Magpie Queen** (day 10, then every tenth): a big crow that never lands to eat. Marks three crops at once, dives along all three in a row, and calls two crows when half its health is gone. It can be shot down while it calls.
* Reward: a golden seed, kept for phase 3, and 60 money. Losing to one costs what it destroys, nothing more.

## 8. What the player sees

* A small health bar above an enemy for 3 s after a hit, with the poise as a thin line below. No numbers.
* Armor that stops a shot sparks, clinks and shows no number, so the player learns to go around.
* First meetings, 4 s each: "Beetle. Its back is soft." "Spitter. Keep moving."
* The ping on an enemy says what it is: "Beetle here!"

## 9. Not in phase 2

Moles, harvester pests, nest builders, saboteurs, modifiers such as rain (phase 5). Equipment (phase 4).
