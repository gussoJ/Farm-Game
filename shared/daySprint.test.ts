import { expect, test } from "vitest";
import { applyAction } from "./actions";
import { playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { ROLL, SPRINT_SPEED, STAMINA } from "./tuning";

const OPEN = { x: 0, z: -2.5 };
const sprint = { type: "move", x: 1, z: 0, seq: 1, sprint: true } as const;
const speed = ({ velocity }: { velocity: { x: number; z: number } }) => Math.hypot(velocity.x, velocity.z);

test("by day, sprinting costs no stamina", () => {
  for (const phase of ["morning", "day", "dusk"] as const) {
    const running = playerIn(run(applyAction(testWorld({ one: OPEN, farm: { phase } }), 0, sprint), 1), 0);

    expect(speed(running)).toBeCloseTo(SPRINT_SPEED);
    expect(running.stamina).toBe(STAMINA.max);
  }
});

test("by day, breath comes back even while sprinting", () => {
  const running = playerIn(run(applyAction(testWorld({ one: { ...OPEN, stamina: 10 } }), 0, sprint), 2), 0);

  expect(speed(running)).toBeCloseTo(SPRINT_SPEED);
  expect(running.stamina).toBeGreaterThan(10);
});

test("at night, sprinting spends stamina as before", () => {
  const running = playerIn(run(applyAction(testWorld({ one: OPEN, farm: QUIET_NIGHT }), 0, sprint), 1), 0);

  expect(running.stamina).toBeCloseTo(STAMINA.max - STAMINA.sprint);
});

test("by day, the dodge still costs stamina", () => {
  const rolled = playerIn(applyAction(testWorld({ one: OPEN }), 0, { type: "roll", x: 1, z: 0, seq: 1 }), 0);

  expect(rolled.stamina).toBe(STAMINA.max - ROLL.cost);
});
