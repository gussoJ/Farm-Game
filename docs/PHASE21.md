# Phase 21: fights that hit back

Built on phase 5 and built second, right after it and before phase 16 (the order is in `docs/ROADMAP.md`). All of it comes from the owner's words of 2026-12-26 after playing to round 12 (`docs/handoff/playtest-2026-12-26.md`): "the player takes basically no damage so you are basically immortal", crops "take a long time to get stolen", "none of the weapons have enough knockback to the players or animals", "all weapons need animations for shooting and reloading", upgrades that give "faster reload and special things you can choose", and "make it more obvious when an animal is stunned". It comes before the skill tree and the uncapped defenses because both are tuned on top of how much a fight hurts and how far a shot throws. Numbers are starting values in `shared/tuning.ts`, and every new one here is a first guess until the checks of section 8 are run.

**The test for this phase:** by round 10 somebody goes down now and then and both players know why; a pest on a crop is seen from across the farm and one hit sends it flying; every shot can be felt in the hands; and nobody misses a stunned pest that could have been kicked.

## 1. Danger

Today a pair is close to immortal. The play script's runs of 2026-12-26 lost 0, 0, 0 and 45 health on four nights, and the owner reached round 12 the same way. This reverses two lines of `docs/HANDOFF.md`, section 5 ("night tuning is finished", "health lost does not have to climb").

* **The band, from the owner's words:** on an ordinary night from round 5 on, an average pair loses between one and two full health bars between them (100 to 200); someone goes down on about one night in five at round 10 and one in three at round 20; a clumsy pair is down on no more than every second night. It takes the place of the health and "someone down" bands of `docs/PHASE1.md` section 5 for every later phase.
* **What moves, in this order, until the band is met.** (1) More of a night's slugs hunt the players: the bold share (`TEMPERS.bold.share` 0.55) rises with the round, and from round 5 the last wave sends two more a round at the players, not one (`FINAL_BOLD.perDay`). Both stop rising at round 17, where an ordinary night stops growing (`docs/PHASE17.md`, section 4). (2) The safe time after a hit shrinks from 0.5 s to 0.3 s (`HIT.safeTicks` 10 to 6), so a pack can hit twice. (3) A finishing blow gives back 5 health, not 10 (`FINISH.hp`). (4) Only then damage: a lunge 45 to 55 (`SLUG.lungeDamage`), a dive 25 to 30 (`CROW.diveDamage`).
* **What does not move:** a pest's health, how many pests a night brings, every windup's length and every warning. A hit must still have been avoidable. Health is still filled at dawn, and going down still costs what it costs today.
* Phase 5's Standing star (nobody went down) is worth something only with this in. Phase 16's ceilings (130 health at most, `docs/SKILLS.md` section 7; three dodges a bar) are written against these numbers.

## 2. Stealing: seen, quicker, and stopped with a bang

| What | Today | New |
|---|---|---|
| A slug eats a crop | 8 s (`SLUG.eatSeconds`) | 5 s |
| A crow has a crop out of the ground | 1.2 s of pecking (`CROW.peckSeconds`) after a 0.9 s mark and its dive | 0.9 s |
| A pest that is eating or pecking is hit by a player | it stops; a seed shoves it 0.08 m | it is thrown 1.5 m straight away from the shot (`STEALING.knock`), a crow 2 m and up, and its meal starts over from nothing |

* **A ring over the crop** fills while it is being taken, in the warm red of the other warnings, drawn like the stove dials so it reads from across the farm and at night. It is on the crop, not the pest, so two slugs on two crops are two rings. When the ring is full the crop is gone; when the thief is knocked off, the ring bursts with a pop and a puff.
* The throw is the same for every weapon and for the boot, so even a seed is worth firing at a thief. It is big on purpose: the owner asked for knockback "that is easy to tell".
* Quicker stealing loses more crops; the throw wins them back. The crops-lost band of `docs/PHASE1.md` section 5 must hold with both in: if it does not, the eating time rises again before the throw shrinks.

## 3. Knockback and recoil

| | Shoves a pest, today | New | Throws the shooter back, today | New |
|---|---|---|---|---|
| Seed Shooter | 0.08 m (`KNOCKBACK.seed`) | 0.15 m | none | none |
| Carrot Crossbow | 0.35 m (`KNOCKBACK.bolt`) | 0.8 m | none | 0.15 m |
| Tomato Mortar, the burst | 0.6 m (`KNOCKBACK.burst`) | 2 m from the middle, less toward the edge | none | 0.3 m |
| Blunderbuss | its seeds shove like seeds | 1.5 m for whatever stands within 3 m | 0.5 m (`BLUNDERBUSS.kick`) | 1.5 m, with the screen shaking |
| A pest's hit on a player | 0.6 m (`HIT.knock`) | 1 m | | |

* The blunderbuss's throw is a real step back: fired at a pest in the face it buys room, fired with a wall behind it does not. Phase 4's spring stock stays the bigger and safer one (2.5 m, and nothing can hurt during it).
* A burst that throws a pack 2 m scatters it. That is the mortar's new job beside its damage: break up what is coming, or blow eaters off a plot.
* **The screen shakes** with the blunderbuss, a mortar burst nearby, a beetle's slam and any hit taken, each a little differently. The settings get one switch, "Screen shake", on by default; "reduce motion" turns it off.
* Recoil lives in `shared/` beside the kick that is there, so the client predicts its own step back. Armor and staggers are as today, and nothing pushes a beetle, charging or not, as today (this line first said that a burst did; it never has).
* `docs/PHASE19.md` doubles every shove on the moon. Its table quotes phase 4's home values; the moon's follow these new ones by the same factor.

## 4. Every weapon is seen firing and reloading

No magazines, no reload key and nothing new to count (the roadmap's row 5.8 stands): the reload is what the hands do during the wait a weapon already has between shots, so a faster weapon is seen to be faster.

| Weapon | Firing | Reloading, as long as its wait |
|---|---|---|
| Seed Shooter | a short snap back of the hand, the flash that is there | the slide runs back and forward |
| Carrot Crossbow | the arms jump, the string snaps flat | the string is drawn and a carrot bolt set on it |
| Tomato Mortar | the tube kicks down and smokes | a tomato is dropped in the tube and tamped |
| Blunderbuss | both arms thrown up, the farmer pushed back | it breaks open, seeds are tipped in, it snaps shut |

* The farmer's arms and what they hold are moved by code today (`client/src/scene/arms.ts`, `hands.ts`, `held.ts`), so these are poses played over the walk, for the own farmer at once and for the partner from the shot's event. Each gets a sound from the synth.
* Every later weapon ships with both: the turrets of phase 17, the dropped weapon of phase 16 (a swing and no reload), the three guns of phase 20.

## 5. Upgrades that change the weapon

Today a second and third crafting raise damage and take 0.05 s off the wait. New: each level is felt.

| Weapon | Wait between shots, levels 1, 2, 3, today | New |
|---|---|---|
| Carrot Crossbow | 0.65, 0.6, 0.55 s | 0.65, 0.55, 0.45 s |
| Tomato Mortar | 1.4, 1.3, 1.2 s | 1.4, 1.2, 1.0 s |
| Blunderbuss | 1.1, 1.1, 1.1 s | 1.1, 0.95, 0.9 s (planned 0.8; section 10) |

* **Level 2 comes with a choice.** The player who crafts a weapon to level 2 picks one of its two specials at the workbench, free, and owns it. The specials are phase 4's blueprints: twin bolts or barbed for the crossbow; sticky or triple (three small shells in a row, the owner's own example) for the mortar; slug shot or spring stock for the blunderbuss. The other can still be bought in the shop, and which one is fitted is changed for free each morning, as now. A player who already owns one of the two has made the choice by buying it.
* **Level 3** keeps the extra it has today (the bolt's ricochet, the mortar's pulp, the blunderbuss's stagger up close).
* The Seed Shooter has no levels and keeps its two bought blueprints.
* Damage per level is not raised. The quicker wait already raises what a weapon does in a fight, so `shared/killTimes.test.ts` is run again and the damage of levels 2 and 3 comes down if a kill gets more than a fifth quicker than today.

## 6. A stunned pest cannot be missed

A staggered pest stands still for 1.8 s and takes a kick (`POISE.stagger`, `FINISH`). Today that is easy to overlook.

* **On the pest:** it tips over and flashes the cream of the warnings, three stars turn above it, and it squeaks once.
* **On the ground:** a ring around it as wide as the kick reaches (`FINISH.reach` 1.8 m), draining as the 1.8 s run out. A player inside the ring sees it turn gold.
* **On the screen:** the prompt "E: Kick" sits on the pest itself and pulses, for whoever is in reach; the partner sees a small boot mark over it from anywhere.
* The rules do not change: the same pests stagger at the same poise, and the kick gives what it gives (but for section 1's 5 health).

## 7. Over the network and in the save

* **No new save version.** Nothing here adds a field: the chosen special is a blueprint the seat owns, as a bought one is.
* No new field for the ring. It is drawn as `field.bite` draws the bites today (`client/src/scene/scene.ts`): the larger of the eating slug's `meal` and its `since`, over `SLUG.eatSeconds`, because `meal` reaches the client only when the slug changes act (the crop is the tile the slug stands on) and from a pecking crow's `since` over `CROW.peckSeconds` on its `target`. The snapshot carries all of these already, and the tile is not touched until the crop is gone. A field on the tile would send the whole tile 20 times a second for every crop being eaten. Recoil and the throw of a thief are numbers in `shared/`, predicted like the kick. The stagger's ring and stars are drawn from what the client already knows.
* Old farms: a seat with a weapon at level 2 or 3 and neither of its specials is offered the choice on its next visit to the workbench.

## 8. Order, each step can go live alone, and what is checked first

1. **Stealing:** the ring, the times, the throw.
2. **Knockback, recoil and the shake.**
3. **Firing and reloading, and the stunned pest.**
4. **Levels and the choice at level 2.**
5. **Danger,** last, because steps 1 to 4 change how a fight goes.

* Before each step goes live the play script's average and clumsy pairs run ten nights from round 1 and five from round 8: crops lost stay in their band, and after step 5 health lost and "someone down" are in section 1's band.
* **For the owner to try, because it cannot be checked here:** whether the blunderbuss's 1.5 m feels like power or like losing control; whether the shake is too much; whether a thief's ring can be read at night; whether the reload poses read from the game's height; whether round 10 now feels dangerous without feeling unfair.

## 9. Not in phase 21

* **Magazines, a reload key, ammunition counts on screen:** the reload is the wait there already is.
* **More health for pests, more pests, shorter windups:** danger comes from who is hunted and how often a hit lands.
* **New specials:** level 2 offers the two each weapon has. More come with the trader (phase 12).
* **A dodge that costs more, or less health for the players:** the dodge stays the answer.
* **Knockback that pushes a pest through a wall or a fence,** or a player off open land: a throw stops at the first solid thing.

It costs two draw calls: the rings over crops and the rings and stars of stunned pests, one batch each.

## 10. Decided while building

Every number below is in `shared/tuning.ts`.

**Danger**

* **All four moves of section 1 are in, at their most** (2026-12-29): hunters rise from round 5 to 17 (`BOLD_RISE`, `FINAL_BOLD`), the safe time after a hit is 0.3 s (`HIT.safeTicks` 6), a finishing blow gives 5 health (`FINISH.hp`), a lunge takes 55 and a dive 30. Each is a commit of its own and can be taken back alone.
* **Danger was measured on the wrong pair at first.** The simulated pair stood still while it shot and read 160 health a night. The critic measured a pair that keeps moving, as a person does: 77, no more than on phase 5, which the owner called immortal. The average pair of `e2e/play/headless.ts` and of the play script now strafes, backs off and notices each attack once.
* **What the moving average pair reads** (200 farms, ordinary nights; phase 5's rules, then today's): health lost a night over rounds 5 to 20, 86 and 83; someone down at rounds 9 to 11, 17% and 22.5% of nights; at rounds 18 to 20, 30% and 34%. So **the band is met for going down and missed for health** (it asks 100 to 200). The harder shoves and quicker guns make the pair stronger, and the four moves win that back. The health line of `e2e/play/band.test.ts` is marked as failing, not loosened.
* **Why, and what would help.** It depends on the kind of night: pincer 173 health, hunt 85, raid 81, swarm 43, siege 28, and 37% of nights cost nothing at all. A lunge of 65 would read 100 only on paper. The lever is the gentle kinds of night, and a slug that leaps at a player through a wall or a fence between them (it is stopped, and the pair behind a walled gate loses nothing). Both are for the owner to decide after playing.
* **Two lunges put a fresh player down** (55; at 49 they do not). A clumsy pair is down on 45% of all nights from round 5 to 12, inside the limit of every second night, and on 51% of ordinary ones. If it feels too sudden, 49 is the number to go back to.
* A hit remembers whose attack it was, so one attack never hits the same player twice. It is neither saved nor sent.
* Crops trampled when both are down and those the Queen takes are counted now. The average pair loses 3.6 crops a night over the first ten rounds (the band is 2 to 5).

**Seen and felt, from the critic**

* **Every pest was drawn facing right** until this phase (`client/src/game.ts` gave every enemy the angle 0), so a beetle's lane could point away from its charge. They now face, and warn, the way they go.
* Whoever goes down reads what got them, and so does the partner. A hit taken shows a red edge on the side it came from. The bench and the level-up sign say what a level makes better, worked out from the numbers.
* The boot stands only over the nearest stunned pest this player can still reach before it wakes. A thrown thief's damage number and stun marks wait until it lands.

**Stealing and knockback**

* The boot kills a slug outright, so it throws nothing; on an eating slug it still bursts the ring.
* A meal that starts on a new crop after the old one was eaten from under the slug starts from nothing, so every ring can be answered.
* A burst's shove falls in a straight line from 2 m in the middle to 0.6 m at its edge. The blunderbuss throws what its seeds find within 3 m, once a pull.
* A sticky shell clings from 1.5 m, not 1.2, and its burst shoves its own host 0.6 m, not 2 m: otherwise the partner's bolt or the shell before shoved the host out of the next one's reach.
* **A thief off the screen** gets a red, beating arrow at the screen's edge, since its ring cannot be seen from there.

**Levels**

* Damage came down where a quicker wait killed more than a fifth quicker than in phase 5: the crossbow's bolt does 12.5 at level 3 (it was 14), the mortar's 14.5 at level 2 (it was 16), and the blunderbuss's level 3 keeps level 2's 36 a pull and waits 0.9 s, not 0.8 s.
* A free pick is read from the save, not stored: a weapon at level 2 or 3 whose seat owns neither special is owed one. The shop sells neither until the pick is made. The sign has no close button; walking away hides it and it comes back.

**The patch of 2026-12-30** (from the second critic's points)

* When nobody is left standing, the night waits 2 s (`LAST_FALL_SECONDS`) with everything that attacks standing still, so both players read what got them. The costs are as before, and a save made in those seconds is already the coming morning.
* A slug hit at its crop is thrown 2.5 m (`STEALING.knock`, it was 1.5) and lies dazed, 1.4 s from the hit (`STEALING.dazeSeconds`), before it crawls on. Dazed is not stunned. In 32 simulated nights the thrown slugs that ate again within 1.5 s went from a third to none; crops and health lost did not change over 200 farms.
* Of stunned pests lying together only the nearest that can be kicked has the ring and the boot, the others small stars. A new pest's card stands in the top left corner.

**Known and left**

* In a heap of stunned pests the ring can jump to another one once the nearest cannot be reached any more; a second first-time card takes the first one's place without a slide.
* On about one walled night in sixty a spitter stands idle outside a closed gate for 6 to 18 s: it waits for slugs to open it, and the harder shoves keep throwing them off. Smallest rule: a rested spitter that a wall holds spits from where it stands.
* A turn made just after a blunderbuss shot can still pull the player back a little on a slow line.
* The blunderbuss's level 3 is only 0.05 s quicker than its level 2.
* The crossbow's string and the Seed Shooter's slide are small from the game's height.
