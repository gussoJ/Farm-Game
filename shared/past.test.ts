import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { stepCombat } from "./combat";
import { movePlayers } from "./movement";
import { hurtPlayers, noteSeen } from "./past";
import { flyShots } from "./shots";
import type { Hazard, Player, Shot, World } from "./state";
import { aSlug, playerIn, testWorld } from "./testWorld";
import { FENCE_LINE } from "./world";
import { HIT, LAG, LEAP, PERFECT, PLAYER_MAX_HP, ROLL, SHOOTER, SLUG, TICK_HZ } from "./tuning";

const TICK = 1 / TICK_HZ;
const SPOT = { x: 3, z: -5 } as const;
const HAZARD: Hazard = { ...SPOT, radius: 0.6, damage: 18, by: 7, angle: 0 };
const night = (one: Partial<Player> = {}) => testWorld({ farm: { phase: "night", secondsLeft: 100 }, one: { ...SPOT, ...one }, two: { x: 11, z: 11 } });

/** One server tick as the rules run it: players move, then enemies' attacks land. */
function tick(world: World, hazards: readonly Hazard[] = []): World {
  return hurtPlayers({ ...world, players: movePlayers(world.players, TICK) }, hazards);
}

describe("being hit", () => {
  test("takes health, says from where, and knocks the player a meter away over a few ticks", () => {
    const hit = tick(night(), [{ ...HAZARD, angle: Math.PI / 2 }]);

    expect(playerIn(hit, 0).hp).toBe(PLAYER_MAX_HP - HAZARD.damage);
    expect(hit.events).toEqual([{ type: "hurt", slot: 0, by: 7, damage: 18, angle: Math.PI / 2, ...SPOT }]);
    let after = hit;
    for (let each = 0; each < 3; each += 1) after = tick(after);
    expect(playerIn(after, 0).z - SPOT.z).toBeGreaterThan(HIT.knock * 0.8);
    for (let each = 0; each < 5; each += 1) after = tick(after);
    expect(playerIn(after, 0).z - SPOT.z).toBeCloseTo(HIT.knock);
  });

  test("nothing else can hit for half a second after", () => {
    let world = tick(night(), [HAZARD]);
    for (let each = 1; each < HIT.safeTicks; each += 1) world = tick(world, [{ ...HAZARD, ...playerIn(world, 0) }]);
    expect(playerIn(world, 0).hp).toBe(PLAYER_MAX_HP - HAZARD.damage);

    world = tick(world, [{ ...HAZARD, ...playerIn(world, 0) }]);
    expect(playerIn(world, 0).hp).toBe(PLAYER_MAX_HP - 2 * HAZARD.damage);
  });

  test("a player who sees late and keeps the trigger held is hit like anyone else", () => {
    const held = applyAction(night({ tool: "shooter", lag: 2, lagWanted: 2 }), 0, { type: "shoot", down: true });

    let world = stepCombat(tick(held, [HAZARD]), TICK);
    for (let each = 0; each < 2; each += 1) world = stepCombat(tick(world), TICK);

    expect(playerIn(world, 0).hp).toBe(PLAYER_MAX_HP - HAZARD.damage);
  });

  test("the last of the health downs the player", () => {
    const hit = tick(night({ hp: 5 }), [HAZARD]);

    expect(playerIn(hit, 0).hp).toBe(0);
    expect(hit.events.map(({ type }) => type)).toEqual(["hurt", "downed"]);
  });
});

describe("the safe time after a hit", () => {
  // A slug stopped on a player, by a fence or the kitchen behind them, hurts for its whole leap. Phase 21's next danger step
  // wants 6 ticks so a pack can hit twice: before that, a hit has to remember who made it, or one leap is two hits.
  test("outlasts the longest attack, so one leap or lunge never hits the same player twice", () => {
    const longest = Math.max(LEAP.seconds, SLUG.lungeSeconds) * TICK_HZ;

    expect(HIT.safeTicks).toBeGreaterThanOrEqual(Math.round(longest));
  });
});

describe("a dodge in time on the player's screen", () => {
  const HIT_TICK = 12;

  /**
   * A hazard lands at server tick HIT_TICK. The player sees that tick `lag` ticks late, and presses dodge when their
   * screen shows tick `pressedAt`. Their message carries `seen` and is applied in the step `lag` ticks after it.
   */
  function play(lag: number, pressedAt: number | null): Player {
    return playWorld(lag, pressedAt).player;
  }

  function playWorld(lag: number, pressedAt: number | null) {
    let world = night({ lag, lagWanted: lag });
    const events: World["events"][number][] = [];
    for (let step = 1; step <= HIT_TICK + LAG.most + 2; step += 1) {
      if (pressedAt !== null && step === Math.floor(pressedAt) + lag) {
        world = applyAction(world, 0, { type: "roll", x: 0, z: -1, seq: 1, seen: Math.floor(pressedAt) });
      }
      world = tick({ ...world, events: [] }, step === HIT_TICK ? [HAZARD] : []);
      events.push(...world.events);
    }
    return { player: playerIn(world, 0), events };
  }

  for (const lag of [0, 2, 5]) {
    test(`always saves them with ${lag} ticks of lag, and standing still never does`, () => {
      for (let early = 0.02; early <= 0.1; early += 0.02) {
        expect(play(lag, HIT_TICK - early * TICK_HZ).hp).toBe(PLAYER_MAX_HP);
      }
      expect(play(lag, null).hp).toBe(PLAYER_MAX_HP - HAZARD.damage);
    });
  }

  test("too late does not save them", () => {
    expect(play(2, HIT_TICK + 1).hp).toBe(PLAYER_MAX_HP - HAZARD.damage);
  });

  for (const lag of [0, 2, 5]) {
    test(`just before the hit is perfect with ${lag} ticks of lag: stamina back, a stronger next shot, and an event`, () => {
      const { player, events } = playWorld(lag, HIT_TICK - 0.1 * TICK_HZ);
      const plain = playWorld(lag, HIT_TICK - 0.25 * TICK_HZ);

      expect(events).toContainEqual({ type: "perfectDodge", slot: 0 });
      expect(player.empowered).toBe(PERFECT.seconds);
      // Both have had time to get their breath back by the end; the perfect one gets there first.
      expect(player.stamina).toBeGreaterThanOrEqual(plain.player.stamina);
      expect(plain.player.hp).toBe(PLAYER_MAX_HP);
      expect(plain.events.map(({ type }) => type)).not.toContain("perfectDodge");
    });
  }
});

describe("a spring stock's throw", () => {
  test("keeps a player from the hit but pays no perfect-dodge bonus", () => {
    const start = night({ roll: ROLL.safe.from + 1, thrown: true, safe: 0, stamina: 10 });

    const after = playerIn(hurtPlayers(start, [{ ...HAZARD, ...SPOT }]), 0);

    expect(after.hp).toBe(PLAYER_MAX_HP);
    expect(after.empowered).toBe(0);
    expect(after.stamina).toBe(10);
  });
});

describe("measuring lag", () => {
  test("comes from `seen`, believes a larger value at once, and lets a smaller one in slowly", () => {
    const measured = noteSeen(night(), 0, 96, 100);
    expect(playerIn(measured, 0).lagWanted).toBe(4);

    const lower = noteSeen(measured, 0, 99, 100);
    expect(playerIn(lower, 0).lagWanted).toBeGreaterThan(3.8);
  });

  test("is never more than 8 ticks, nor less than none", () => {
    expect(playerIn(noteSeen(night(), 0, 0, 1000), 0).lagWanted).toBe(LAG.most);
    expect(playerIn(noteSeen(night(), 0, 2000, 1000), 0).lagWanted).toBe(0);
  });

  test("cannot jump up and down at will: what is used moves two ticks a second at most", () => {
    let world = noteSeen(night(), 0, 0, LAG.most);
    world = tick(world);
    expect(playerIn(world, 0).lag).toBeCloseTo(LAG.rate);

    for (let each = 0; each < TICK_HZ; each += 1) world = tick(world);
    expect(playerIn(world, 0).lag).toBeCloseTo(LAG.rate * (TICK_HZ + 1));
  });
});

describe("a player's shot", () => {
  const seed = (from: World): Shot => ({
    slot: 0,
    gun: { damage: SHOOTER.damage, cooldown: SHOOTER.cooldown, pierces: false, splash: 0, slowSeconds: 0 },
    from: playerIn(from, 0),
    x: playerIn(from, 0).x,
    z: playerIn(from, 0).z,
    angle: 0,
    speed: SHOOTER.speed,
    seconds: 1,
    struck: [],
  });

  test("hits an enemy where that player saw it, which is where it was a few ticks ago", () => {
    // The slug was right in front of the player 3 ticks ago, and has since crawled out of the way.
    let world = night({ lag: 3, lagWanted: 3 });
    for (const z of [SPOT.z, SPOT.z - 0.5, SPOT.z - 1, SPOT.z - 1.5]) {
      world = tick({ ...world, farm: { ...world.farm, slugs: [aSlug({ id: 9, x: SPOT.x + 1, z })] } });
    }

    const shot = flyShots({ ...world, shots: [seed(world)] }, 0.2);

    expect(shot.events).toContainEqual(expect.objectContaining({ type: "hit", id: 9 }));
  });

  test("flies over the fence and the log, and hits a slug right behind the fence", () => {
    const at = (x: number, z: number, slugX: number): World => {
      const world = night({ x, z });
      return { ...world, farm: { ...world.farm, slugs: [aSlug({ id: 9, x: slugX, z })] }, shots: [{ ...seed(world), x, z, seconds: 0.5 }] };
    };
    const east = FENCE_LINE.east;

    expect(flyShots(at(east - 2, 0, east + 1), 0.3).events).toContainEqual(expect.objectContaining({ type: "hit", id: 9 }));
    // West of the log, flying east over it.
    expect(flyShots(at(-15, 2.4, -10), 0.4).events).toContainEqual(expect.objectContaining({ type: "hit", id: 9 }));
  });

  test("stops at an oak or a boulder, but flies on over the pond", () => {
    const at = (x: number, z: number): World => ({ ...night(), shots: [{ ...seed(night()), x, z, seconds: 0.5 }] });

    // West of the boulder, flying east.
    const stopped = flyShots(at(10, 3), 0.5);
    expect(stopped.shots).toEqual([]);
    expect(stopped.events).toMatchObject([{ type: "blocked", slot: 0, z: 3 }]);
    expect(stopped.events[0]?.type === "blocked" && stopped.events[0].x).toBeCloseTo(11.5, 1);
    expect(flyShots(at(10, 11.4), 0.3).shots).toHaveLength(1);
  });
});
