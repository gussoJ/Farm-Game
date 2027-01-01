import { expect, test } from "vitest";
import type { GameEvent } from "../../../shared/state";
import { phase2EventOf } from "./phase2";

const AT = { x: 0, z: 0 };
const blow = (type: "hit" | "killed"): GameEvent => ({ type, enemy: "beetle", id: 4, slot: 0, damage: 70, angle: 0, poise: 0, weak: false, armored: false, ...AT });
const boot: GameEvent = { type: "finish", slot: 0, enemy: "beetle", id: 4, ...AT };

test("a beetle the boot kills is felled by a finishing blow", () => {
  const finishing = new Set<number>();

  const pictures = [boot, blow("killed")].map((event) => phase2EventOf(event, finishing));

  expect(pictures[1]).toMatchObject({ type: "felled", finished: true });
});

test("a beetle the boot left standing is struck, and a shot that kills it later is no finishing blow", () => {
  const finishing = new Set<number>();

  const pictures = [boot, blow("hit"), blow("killed")].map((event) => phase2EventOf(event, finishing));

  expect(pictures[1]).toMatchObject({ type: "struck", damage: 70 });
  expect(pictures[2]).toMatchObject({ type: "felled", finished: false });
});

test("a beetle that a Brawler's kick kills is felled where it lands", () => {
  const to = { x: 2, z: 0 };

  const pictures = [boot, { ...blow("killed"), to } as GameEvent].map((event) => phase2EventOf(event, new Set([4])));

  expect(pictures[1]).toMatchObject({ type: "felled", finished: true, ...AT, to });
});

test("a shot that went through armor is pictured as one, and any other is not", () => {
  const pictures = [blow("hit"), { ...blow("hit"), through: true } as GameEvent].map((event) => phase2EventOf(event, new Set()));

  expect(pictures).toEqual([expect.objectContaining({ through: false }), expect.objectContaining({ through: true })]);
});
