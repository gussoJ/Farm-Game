# Phase 1: make the existing game fun

This is how phase 1 of `docs/DIRECTION.md` (the owner's direction, word for word) is built. It says what the game does, in numbers that can be tuned, and the types that the parts agree on. Every number belongs in `shared/tuning.ts` or `shared/world.ts`.

The owner played M3 and said: "the game is not fun at the moment". So every choice below serves one test: **does the player make a decision or show a skill here, and do they feel it?**

## 1. The world (`shared/world.ts`)

A fixed world, far larger than what is open at first. Later phases sell the closed parts. x runs east, z runs south (toward the camera), in meters from the middle of the home farm.

| Zone | x | z | Phase 1 |
|---|---|---|---|
| home | -18 to 18 | -15 to 15 | open |
| east field | 18 to 32 | -15 to 15 | closed, seen over the fence |
| south paddock | -18 to 18 | 15 to 28 | closed, seen over the fence |
| west woodland | -32 to -18 | -15 to 15 | closed, seen over the fence |
| north grounds | -32 to 32 | -28 to -15 | closed, the barn stands here |

* **Grid for building:** 46 columns by 40 rows of 1.4 m squares over the whole world. The middle of column c is (c - 22.5) * 1.4, of row r is (r - 19.5) * 1.4. Only squares in open zones can be built on.
* **Four plots** of 4 by 3 tiles with lanes wide enough to fight in. Middles: A (-5.6, -0.7), B (5.6, -0.7), C (-5.6, 7.7), D (5.6, 7.7). Tiles 0 to 11 are A, 12 to 23 B, 24 to 35 C, 36 to 47 D, each row by row from the back left. So old farms keep their 24 crops in A and B.
* **Kitchen** in the north east: board (6.2, -11.6), stoves (8, -11.6) and (9.8, -11.6), counter as one obstacle. Crate (15.8, -9.6) beside the van's gateway in the east fence.
* **Well** (-1.5, -8.8). **Workbench** (-12.6, -6.3).
* **Natural obstacles** inside the home farm, for cover and for luring: an oak (-14, 9.8), a boulder (12.6, 3), hay bales in the middle crossing (0, 3.5), a log (-12.8, 2.4), a small pond (12.6, 11.4). Players, slugs and shots are stopped by the oak, the boulder, the hay and the log. Shots fly over the pond.
* **The fence** stands 0.7 m outside the home farm and stops everything on the ground. It has **six ways in**, each 3.2 m wide: west (z 2), south west (x -10), south (x 4), east gateway (z -9.6, the van's), east (z 7), north (x -4). Players cannot leave through them.
* **Enemies on the ground** start 7 m outside a way in, in the trees, and come through it. So walls and turrets at a way in mean something, and a wall across all six costs more than it is worth.
* Shared helpers: `plotOf(tile)`, `tileCenter`, `tileAt`, `squareAt`, `squareCenter`, `isOpen(point)`, `clampToOpen(point)`, `ENTRANCES`, `OBSTACLES` (with `stopsShots`), `FENCE` (as boxes).
* At most 60 walls can stand at once.

## 2. The player

* **Walking** 4.8 m/s. **Sprinting** (Shift) 7 m/s, not while firing, chopping or downed.
* **Stamina** 100. Sprinting costs 16 a second, a dodge 34. It comes back at 34 a second after half a second of rest. Shooting costs nothing. With too little for a dodge, nothing happens except a dry sound and a blink of the bar. No other cooldown.
* **Dodge** (Space), 10 ticks = 0.5 s, 3.9 m in the direction of the keys, or the way the player faces. Nothing can hurt during ticks 1 to 6 (0.3 s). Ticks 8 to 10 are recovery: slow, no shooting. Pressing Space during recovery is remembered and runs as soon as it can.
* **Hit:** 0.6 m of knockback away from what hit, 0.5 s in which nothing else can hit, screen shake, a flash.
* **The watering can** holds 10. A pour waters the tile pointed at and the one behind it, seen from the player.
* **Skip the wait:** once the van has left, either player can hold E at the well's bell to start dusk early.

## 3. What is fair over a network

Players see enemies a moment late: the smoothing delay plus the trip there and back. So:

* Every `move`, `roll`, `aim` and `shoot` carries `seen`, the server tick the player was looking at. The server keeps `lag` for each player: how many ticks behind they are, from 0 to 8.
* The world keeps the last 8 ticks of where enemies and hazards were (`World.past`, never saved).
* **A player's shot** is tested against where the enemy was `lag` ticks ago.
* **An enemy's hazard** is tested against a player `lag` ticks after it happened. So a dodge that was in time on the player's screen counts.
* The shooter's own shots are drawn at once, at the full firing rhythm, and the server's copies are not drawn a second time.

## 4. Enemies

Enemies hurt only through **attacks that can be seen coming**. Nothing hurts by standing close.

```ts
/** A place that hurts during one tick. */
interface Hazard extends Point { readonly radius: number; readonly damage: number; readonly by: number /* enemy id */; readonly angle: number /* which way it knocks */ }

type SlugAct = "crawl" | "eat" | "windup" | "lunge" | "recover" | "hurt" | "retreat" | "leave";
type Temper = "greedy" | "bold" | "shy";
interface Slug extends Point {
  readonly id: number; readonly hp: number; readonly maxHp: number;
  readonly act: SlugAct;
  /** Seconds since this act began. */
  readonly since: number;
  /** Which way it faces or lunges. */
  readonly angle: number;
  readonly temper: Temper;
  /** The crop it goes for first. */
  readonly likes: CropId;
  readonly full: boolean; readonly slowed: number;
}

type CrowAct = "arrive" | "circle" | "mark" | "dive" | "peck" | "carry" | "flee" | "leave";
interface Crow extends Point {
  readonly id: number; readonly hp: number; readonly height: number;
  readonly act: CrowAct; readonly since: number; readonly angle: number;
  /** The tile it has picked, from "mark" on. */
  readonly target: number | null;
  /** What it stole. Shot down, it drops this and the players get it. */
  readonly loot: CropId | null;
  readonly slowed: number;
}
```

**Slug.** Crawls in pulses, like a real one, with a slight weave.
* *Greedy* (60%): straight to the nearest crop it likes, else the nearest crop. Turns on a player who shoots it from within 5 m.
* *Bold* (25%, from day 2): hunts the nearest player within 9 m, else goes for crops. A little faster.
* *Shy* (15%, from day 3): when hurt, retreats for 1.5 s and comes back from another side.
* Attack on a player within 2.4 m, or on a wall in its way: **windup** 0.7 s (rears up, a lane on the ground shows where it will go, the angle is fixed after 0.45 s), **lunge** 3 m in 0.35 s (hazard radius 0.6, 18 damage), **recover** 0.9 s (lies flat, takes half again as much damage).
* A crossbow bolt or a mortar burst during the windup breaks it off (**hurt** 0.4 s). Any hit while it eats stops the meal for 0.5 s.
* Eats a crop in 5 s, then leaves.

**Crow.** A thief, not a second slug.
* *Arrives*, *circles* 3 s high above the farm, cawing. *Marks* the most valuable crop (price times growth) for 0.9 s: tucks its wings, cries, a red ring appears on the tile. *Dives* at 10 m/s along a straight line (hazard radius 0.7, 12 damage to whoever stands in it). *Pecks* 1.2 s. Then *carries* the crop off at 3.5 m/s, low enough to hit.
* Shot while it carries: drops the crop, which lands in the crate of harvested crops. Shot while it circles or marks: flees for 5 s and tries again, at most twice.
* From day 3.

**Hit reactions.** Every hit pushes an enemy back a little (seed 0.08 m, bolt 0.35 m, burst 0.6 m away from its middle) and shows it.

## 5. Nights

A night is a list of waves made at dusk from the day, the farm's tech and the farm's random number. It is the same for both players and is saved.

```ts
type NightKind = "swarm" | "pincer" | "raid" | "hunt" | "siege";
interface Wave { readonly from: readonly EntranceId[]; readonly slugs: readonly Temper[]; readonly crows: number; /** Seconds after the last wave began, at the latest. */ readonly after: number }
interface Night { readonly kind: NightKind; readonly waves: readonly Wave[]; readonly next: number /* index of the next wave */; readonly countdown: number }
// Farm.tonight: Night | null
```

* Four waves: opening (one way in, a small group), escalation (two kinds of enemy), heavy (two or three ways in), final (everything at once). The next wave starts when at most one enemy is left, 3 s later, or after its `after` runs out. Dawn comes 5 s after the last enemy is gone.
* **Swarm:** many weak slugs from one side. **Pincer:** two opposite sides at the same moment. **Raid:** crows, with a few slugs to keep both players busy. **Hunt:** bold slugs that go for players. **Siege:** slugs that chew walls, from three sides.
* Day 1 is always a small swarm, day 2 a pincer, day 3 the first raid. After that never the same kind twice in a row.
* At dusk the players learn the kind and the first way in: a line on the screen, and something moves in the trees there. Each later wave is announced by a rustle and a marker at its way in, 3 s before.

**How hard.** For the simulated pairs in the balance script, over days 1 to 10:

| Pair | Crops lost a night | Health lost a night, each | Someone goes down |
|---|---|---|---|
| good | 0 to 2 | 15 to 40 | rarely |
| average | 2 to 5 | 40 to 80 | every third night |
| clumsy | 4 to 8, never more than 60% of the field | 80 and more | most nights, and the farm still recovers |

A night should keep an average pair busy for at least 70% of its length.

## 6. What the player sees

* **Camera:** 12% further away than in M3, another 10% at night, up to 15% more when the partner is 10 to 20 m away. Both players keep their own camera. It looks ahead toward the pointer. The player stands a little above the middle of the screen, so the tool bar never hides what is right in front of them.
* **Night** is blue and clearly darker than day, with warm pools around lamps, and every enemy has a light edge, so it can be read against the ground anywhere.
* **Telegraphs** look the same everywhere: a warm red shape on the ground that fills up until the attack lands.
* **Always on screen:** clock, health, stamina while it is not full, money, the weapon in hand with its ammo, the partner, the tool bar (small).
* **Day only:** the order and the van (one slim card), stove dials near the stoves. **Night only:** the wave line. **Only near the thing:** signs, recipes, prices. **Only once:** lessons. A lesson is one short line with one key, next to what it is about, and goes away as soon as the player has done it. No panels of text.

## 7. Save version 4

Old farms keep their day, money, crops, tiles, weapons, tech and streak. Built things move: a wall, turret or sprinkler that no longer stands on allowed ground goes back into stock. A farm saved at night wakes up the next morning. The old save is kept as before.

## 8. Not in phase 1

Stagger meters, weak points, perfect dodges, executions, armored beetles, spitters, elites (phase 2). Soil, fertilizer, quality, defensive plants (phase 3). Buying land, new recipes, equipment (phase 4). Do not build toward them beyond what is written here.
