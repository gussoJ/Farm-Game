// What a farm with far more built on it than a pair has today costs the server and the network: docs/PHASE17.md, section 1.
// One ordinary night of round 21 for each seed, both players standing by the well and doing nothing.
import { fortified } from "../../server/src/dev";
import { encode } from "../../shared/protocol";
import { stepWorld } from "../../shared/simulation";
import { diff, type Snapshot } from "../../shared/snapshot";
import { newFarm, newPlayer, type World } from "../../shared/state";
import { freeSpot } from "../../shared/structures";
import { NIGHT_SECONDS, TICK_HZ, WELL } from "../../shared/tuning";

export const SEEDS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => seed * 7919 + 13);
export const TURRETS: readonly number[] = [20, 40, 80];
/** The budgets of the plan: a tick's 95th in milliseconds, and what a farm of today sends in kB a second. */
export const BUDGET = { tickMs: 5, meanKb: 16, worstKb: 55 } as const;

/** One night: every tick's milliseconds in the rules alone and with the snapshot made, and each second's bytes. */
export interface Night {
  readonly kind: string;
  readonly stepMs: readonly number[];
  readonly tickMs: readonly number[];
  readonly bytesBySecond: readonly number[];
  /** Bytes of each part of the snapshots, by its name. */
  readonly parts: Readonly<Record<string, number>>;
  /** Times a player was put down. They are stood up again at once, so the night runs its whole length. */
  readonly downs: number;
}

/** The last moment of dusk on the measured farm, both players by the well. */
export function dusk(turrets: number, seed: number): World {
  const farm = { ...fortified(newFarm(seed), turrets), phase: "dusk" as const, secondsLeft: 1 / TICK_HZ };
  const one = { ...newPlayer(0, "One"), ...freeSpot(farm, { x: WELL.x - 1.5, z: WELL.z + 1.5 }) };
  const two = { ...newPlayer(1, "Two"), ...freeSpot(farm, { x: WELL.x + 1.5, z: WELL.z + 1.5 }, [one]) };
  return { farm, players: [one, two], shots: [], events: [] };
}

const bytesOf = (text: string): number => new TextEncoder().encode(text).length;

function partsOf(snapshot: Snapshot, sum: Readonly<Record<string, number>>): Readonly<Record<string, number>> {
  const added = Object.entries(snapshot).map(([name, part]) => [name, (sum[name] ?? 0) + bytesOf(JSON.stringify(part))] as const);
  return { ...sum, ...Object.fromEntries(added) };
}

/** Plays dusk's last tick, the whole night and the tick that turns it into morning, as the server would. `now` is a clock in milliseconds. */
export function measureNight(start: World, now: () => number): Night {
  let world = start;
  const full = world.players.map(({ hp }) => hp);
  const [stepMs, tickMs, bytesBySecond]: [number[], number[], number[]] = [[], [], []];
  let [parts, downs, kind]: [Readonly<Record<string, number>>, number, string] = [{}, 0, ""];
  for (let tick = 0; world.farm.phase !== "morning"; tick += 1) {
    if (tick > 2 * NIGHT_SECONDS * TICK_HZ) throw new Error("the night did not end");
    downs += world.players.filter(({ hp }) => hp === 0).length;
    const before = { ...world, players: world.players.map((player, index) => (player.hp === 0 ? { ...player, hp: full[index] ?? player.hp } : player)) };
    const started = now();
    const next = stepWorld(before, 1 / TICK_HZ);
    const stepped = now();
    const snapshot = diff(before, next, tick);
    const text = snapshot ? encode({ type: "snapshot", ...snapshot }) : "";
    const told = now();
    stepMs.push(stepped - started);
    tickMs.push(told - started);
    const second = Math.floor(tick / TICK_HZ);
    bytesBySecond[second] = (bytesBySecond[second] ?? 0) + bytesOf(text);
    if (snapshot) parts = partsOf(snapshot, parts);
    kind = next.farm.tonight?.kind ?? kind;
    // The server forgets the events once it has told them.
    world = { ...next, events: [] };
  }
  return { kind, stepMs, tickMs, bytesBySecond, parts, downs };
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
const rounded = (value: number, digits = 2): number => Number(value.toFixed(digits));

function spread(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return { mean: rounded(sum(sorted) / sorted.length, 3), p95: rounded(sorted[Math.floor(sorted.length * 0.95)] ?? 0, 3), most: rounded(sorted.at(-1) ?? 0) };
}

/** The table's row for this many turrets: all nights' ticks together, and what the nights sent. */
export function rowFor(turrets: number, now: () => number, seeds: readonly number[] = SEEDS) {
  // A night nobody reads comes first: a runtime is slow with rules it has not run yet, and that would only count against the first row.
  measureNight(dusk(turrets, 0), now);
  const nights = seeds.map((seed) => measureNight(dusk(turrets, seed), now));
  const worst = nights.map(({ bytesBySecond }) => Math.max(...bytesBySecond) / 1000);
  const bytes = sum(nights.map(({ bytesBySecond }) => sum(bytesBySecond)));
  const ticks = sum(nights.map(({ stepMs }) => stepMs.length));
  const names = [...new Set(nights.flatMap(({ parts }) => Object.keys(parts)))];
  const parts = names.map((name) => [name, rounded((sum(nights.map((night) => night.parts[name] ?? 0)) / ticks) * TICK_HZ / 1000)] as const);
  return {
    turrets,
    nights: nights.map(({ kind }) => kind).join(" "),
    seconds: Math.round(ticks / TICK_HZ / nights.length),
    stepMs: spread(nights.flatMap(({ stepMs }) => stepMs)),
    tickMs: spread(nights.flatMap(({ tickMs }) => tickMs)),
    meanKb: rounded((bytes / ticks) * TICK_HZ / 1000),
    worstKb: { mean: rounded(sum(worst) / worst.length, 1), most: rounded(Math.max(...worst), 1) },
    /** kB a second by part of the snapshot, the heaviest first. */
    partsKb: Object.fromEntries(parts.filter(([, kb]) => kb >= 0.01).sort((a, b) => b[1] - a[1])),
    downs: sum(nights.map(({ downs }) => downs)),
  };
}

export type Row = ReturnType<typeof rowFor>;

/** The row as a line of text, with each budget it breaks named. */
export function lineOf(row: Row): string {
  const over = [
    ...(row.tickMs.p95 > BUDGET.tickMs ? ["tick"] : []),
    ...(row.meanKb > BUDGET.meanKb ? ["mean kB/s"] : []),
    ...(row.worstKb.mean > BUDGET.worstKb ? ["worst second"] : []),
  ];
  const ms = ({ mean, p95, most }: Row["stepMs"]) => `mean ${mean} 95th ${p95} most ${most} ms`;
  return [
    `${row.turrets} turrets (${row.nights}; ${row.seconds} s a night; put down ${row.downs} times)`,
    `  rules alone: ${ms(row.stepMs)}`,
    `  whole tick:  ${ms(row.tickMs)} (budget: 95th ${BUDGET.tickMs})`,
    `  sent: mean ${row.meanKb} kB/s (budget ${BUDGET.meanKb}), worst second ${row.worstKb.mean} kB on average and ${row.worstKb.most} at most (budget ${BUDGET.worstKb})`,
    `  by part, kB/s: ${Object.entries(row.partsKb).map(([name, kb]) => `${name} ${kb}`).join(", ")}`,
    `  ${over.length === 0 ? "inside the server's and the network's budgets" : `OVER: ${over.join(", ")}`}`,
  ].join("\n");
}
