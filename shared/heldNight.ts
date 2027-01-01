// A night nobody fights: docs/PHASE17.md, section 5. Both players stand by the well, and what the farm has built does what it can.
import { starsOf } from "./book";
import { planNight } from "./nights";
import { stepWorld } from "./simulation";
import { countTick } from "./stars";
import { bodyOfSeat, type Farm, newPlayer, type NightKind, type Player, type Slot, type World } from "./state";
import { DUSK_SECONDS, NIGHT_SECONDS, PLAYER_SLOTS, TICK_HZ, WELL } from "./tuning";

const TICK = 1 / TICK_HZ;
/** Where the two stand: a step south of the well, side by side, in meters from its middle. */
const STAND = { south: 1.7, apart: 0.7 } as const;
/** The clock ends every night; this many ticks more would mean it does not. */
const MOST_TICKS = (NIGHT_SECONDS + 30) * TICK_HZ;

export interface HeldNight {
  readonly kind: NightKind;
  /** No elite came: an elite's night is never held. */
  readonly ordinary: boolean;
  /** Crops standing at nightfall, and those of them lost by dawn. */
  readonly crops: number;
  readonly lost: number;
  readonly fieldStar: boolean;
  /** Health the two players lost between them. */
  readonly hpLost: number;
  /** Who went down. */
  readonly downed: readonly Slot[];
  /** Ordinary, the Field star earned and nobody down. */
  readonly held: boolean;
}

/** The farm at dusk of `round`, with tonight planned from `seed` as the end of a day plans it: the ways in are named, and things can still be moved. */
export function duskOf(farm: Farm, round: number, seed: number): Farm {
  const day: Farm = { ...farm, day: round, random: seed, phase: "dusk", secondsLeft: DUSK_SECONDS };
  const [tonight, random] = planNight(day);
  return { ...day, tonight, random };
}

/** Both players by the well, whole, with nothing in hand that they use. */
function watchers(farm: Farm): readonly Player[] {
  return PLAYER_SLOTS.map((slot) => ({
    ...newPlayer(slot, slot === 0 ? "One" : "Two", bodyOfSeat(farm, slot)),
    x: WELL.x + (slot === 0 ? -STAND.apart : STAND.apart),
    z: WELL.z + STAND.south,
  }));
}

/**
 * The night of `round` on this farm, planned from `seed`, with both players standing by the well and touching nothing.
 * `atDusk`: what the pair does once the forecast names the ways in, such as moving what it built there.
 */
export function heldNight(farm: Farm, round: number, seed: number, atDusk: (dusk: Farm) => Farm = (dusk) => dusk): HeldNight {
  const dusk = atDusk(duskOf(farm, round, seed));
  // Nothing more happens at dusk, so night falls on the first tick.
  let world: World = { farm: { ...dusk, secondsLeft: TICK }, players: watchers(dusk), shots: [], events: [] };
  let hpLost = 0;
  const downed = new Set<Slot>();
  for (let tick = 0; world.farm.phase !== "morning"; tick += 1) {
    if (tick > MOST_TICKS) throw new Error(`the night of round ${round}, seed ${seed}, did not end`);
    const stepped = stepWorld(world, TICK);
    // Dawn fills health again, which is no loss.
    hpLost += stepped.players.reduce((sum, after, index) => sum + Math.max(0, (world.players[index]?.hp ?? after.hp) - after.hp), 0);
    for (const event of stepped.events) if (event.type === "downed") downed.add(event.slot);
    // The book counts as on the server, since the Field star is read off it.
    world = { ...stepped, farm: countTick(world.farm, stepped.events, stepped.farm), events: [] };
  }
  const tally = world.farm.book.lastNight;
  if (!tally || !dusk.tonight) throw new Error("the night was not counted");
  const ordinary = dusk.tonight.elite === undefined;
  const fieldStar = starsOf(tally).field.earned;
  return { kind: dusk.tonight.kind, ordinary, crops: tally.crops, lost: tally.lost, fieldStar, hpLost, downed: [...downed].sort(), held: ordinary && fieldStar && downed.size === 0 };
}
