// For tests: one player's keys on a predicting client and on a real server, with a connection between them.
import { type Action, applyAction } from "../../../shared/actions";
import { isCalm, puddlesOf } from "../../../shared/movement";
import { hurtPlayers } from "../../../shared/past";
import { bodyIn } from "../../../shared/skills";
import type { Farm, MoveInput, Player, Point, Structure, World } from "../../../shared/state";
import { solidsOf } from "../../../shared/structures";
import { playerIn, run, testWorld } from "../../../shared/testWorld";
import { TICK_HZ } from "../../../shared/tuning";
import { isWeapon, recoil } from "../../../shared/weapons";
import { createWalker, type RollAnswer } from "./walker";

export const FRAME_MS = 1000 / 60;
export const TICK_MS = 1000 / TICK_HZ;
export const STOP = { x: 0, z: 0 } as const;
export const RIGHT = { x: 1, z: 0 } as const;
export const OPEN = { x: 2.5, z: -5 } as const;
/** Where a spring stock is aimed in these tests: up the screen, so it throws the shooter down it. */
const SPRING_AIM = -Math.PI / 2;

/** "fire" and "cease" press and let go of the trigger, which the client's prediction never hears of. "shot" taps it, and the client shows its own recoil at once, as the game does. */
export type Key = readonly [atMs: number, key: MoveInput | "roll" | "spring" | "shift" | "unshift" | "fire" | "cease" | "shot"];

/** Ticks the server plays at once at most after standing still, as MOST_CATCH_UP in server/src/farm.ts. */
const MOST_CATCH_UP = 5;

export interface Options {
  readonly from?: Point;
  /** One-way delay of each message, so the connection can be uneven. Messages still arrive in order. */
  readonly delay: (count: number) => number;
  /** Milliseconds between the client's first frame and the server's first tick. */
  readonly offset?: number;
  readonly structures?: readonly Structure[];
  readonly start?: Partial<Player>;
  /** When an enemy's attack lands on the player, in milliseconds. */
  readonly hitAt?: number;
  /** When the server itself stands still, and for how long, in milliseconds. */
  readonly stall?: { readonly at: number; readonly ms: number };
  readonly farm?: Partial<Farm>;
}

/** Plays `keys` on a predicting client and a real server. Returns the drawn path, and what it is without any server. */
export function play(keys: readonly Key[], totalMs: number, { from = OPEN, delay, offset = 0, structures = [], start = {}, hitAt, stall, farm = {} }: Options) {
  let server: World = testWorld({ farm: { structures, ...farm }, one: { ...from, ...start }, two: { x: 11, z: 11 } });
  const inbox: { at: number; action: Action }[] = [];
  const outbox: { at: number; player: Player }[] = [];
  const answers: RollAnswer[] = [];
  let count = 0;
  let sentAt = 0;
  const send = (action: Action): void => {
    count += 1;
    inbox.push({ at: Math.max(sentAt + delay(count), inbox.at(-1)?.at ?? 0), action });
  };
  const walker = createWalker(playerIn(server, 0), 0, send);
  const alone = createWalker(playerIn(server, 0), 0, () => undefined);
  const solids = solidsOf({ structures });
  const path: { at: number; drawn: Point; alone: Point; stamina: number }[] = [];
  /** How far each word of the server moved what was drawn, in meters. */
  const corrections: number[] = [];
  /** Every word of the server, and when the client heard it. */
  const words: { at: number; player: Player }[] = [];
  const pending = [...keys];
  let nextTick = offset;
  for (let now = 0; now < totalMs; now += FRAME_MS) {
    sentAt = now;
    for (const each of [walker, alone]) {
      // As the game does every frame: running is free by day, puddles slow, and the body is the seat's own.
      each.calm(isCalm(server.farm));
      each.wet(puddlesOf(server.farm.patches));
      each.body(bodyIn(server.farm));
      each.frame(now, solids);
    }
    for (const [, key] of pending.splice(0, pending.filter(([at]) => at <= now).length)) {
      if (key === "fire" || key === "cease") {
        send({ type: "shoot", down: key === "fire" });
        continue;
      }
      if (key === "shot") {
        const { tool, angle } = playerIn(server, 0);
        if (isWeapon(tool)) for (const each of [walker, alone]) each.kick(recoil(server.farm, tool, angle), now);
        send({ type: "shoot", down: true });
        send({ type: "shoot", down: false });
        continue;
      }
      for (const each of [walker, alone]) {
        if (key === "roll") answers.push(each.roll(Math.PI / 2, now));
        else if (key === "spring") each.spring(SPRING_AIM, now);
        else if (key === "shift" || key === "unshift") each.setSprint(key === "shift", now);
        else each.press(key, now);
      }
    }
    const isStalled = stall !== undefined && now >= stall.at && now < stall.at + stall.ms;
    const due = Math.floor((now - nextTick) / TICK_MS) + 1;
    // Past what it plays at once, the server's clock starts over and that time is lost.
    if (!isStalled && due > MOST_CATCH_UP) nextTick += (due - MOST_CATCH_UP) * TICK_MS;
    for (; !isStalled && nextTick <= now; nextTick += TICK_MS) {
      for (const { action } of inbox.splice(0, inbox.filter(({ at }) => at <= nextTick).length)) server = applyAction(server, 0, action);
      server = run(server, 1 / TICK_HZ);
      if (hitAt !== undefined && nextTick >= hitAt && nextTick < hitAt + TICK_MS) {
        server = hurtPlayers(server, [{ ...playerIn(server, 0), radius: 1, damage: 10, by: 1, angle: 0 }]);
      }
      count += 1;
      const sent = stall ? now : nextTick;
      outbox.push({ at: Math.max(sent + delay(count), outbox.at(-1)?.at ?? 0), player: playerIn(server, 0) });
    }
    for (const { player } of outbox.splice(0, outbox.filter(({ at }) => at <= now).length)) {
      walker.reconcile(player, now);
      corrections.push(walker.largestCorrection());
      words.push({ at: now, player });
    }
    const { state, drawn } = walker.frame(now, solids);
    path.push({ at: now, drawn, alone: alone.frame(now, solids).drawn, stamina: state.stamina });
  }
  return { path, corrections, words, server: playerIn(server, 0), events: server.events, rolled: server.events.filter((event) => event.type === "rolled").length, answers, sent: count };
}

export const even = (ms: number) => () => ms;
/** 80 ms there and back, each way up to 20 ms more or less, differently for each message. */
export const jittery = (count: number) => 40 + ((count * 37) % 41) - 20;
/** The most the server's word ever moved what was drawn, in meters. */
export const error = (path: readonly { readonly drawn: Point; readonly alone: Point }[]) =>
  Math.max(...path.map(({ drawn, alone }) => Math.hypot(drawn.x - alone.x, drawn.z - alone.z)));
