import { describe, expect, test } from "vitest";
import { KITCHEN } from "../../../shared/tuning";
import { createStep, type Gait, gaitFor, legTurn, spotAtBoard, spotBeside } from "./gait";

const degrees = (value: number) => (value / 180) * Math.PI;

describe("gaitFor and legTurn", () => {
  test.each([0, 45, -45, 90, -90, 130, -130, 180])("turned %i degrees away, the feet still go exactly where the farmer goes", (angle) => {
    const across = degrees(angle);
    const gait = gaitFor(across, "Run");

    const feet = legTurn(across, gait) + (gait === "Run" ? 0 : Math.PI);

    expect(Math.cos(feet - across)).toBeCloseTo(1);
    expect(Math.abs(legTurn(across, gait))).toBeLessThanOrEqual(degrees(100));
  });

  test("does not flicker between running forward and backward", () => {
    const wobble = [89, 91, 89, 91].map(degrees);

    const ways = (start: Gait) => wobble.map((across) => gaitFor(across, start));

    expect([...new Set(ways("Run")), ...new Set(ways("Run_Back"))]).toEqual(["Run", "Run_Back"]);
  });
});

describe("spotAtBoard", () => {
  const { board } = KITCHEN;

  test.each([-0.1, 0.1, 1.2])("leaves the food in view from %f meters beside the middle", (aside) => {
    const { x } = spotAtBoard({ x: board.x + aside, z: board.z + 1 });

    expect(Math.abs(x - board.x)).toBeGreaterThan(0.5);
    expect(Math.sign(x - board.x)).toBe(Math.sign(aside));
  });

  test("behind the counter stands well to one side, where the dial above the board does not hide them", () => {
    expect(Math.abs(spotAtBoard({ x: board.x - 0.1, z: board.z - 1 }).x - board.x)).toBeGreaterThan(0.8);
  });
});

describe("spotBeside", () => {
  test("comes within reach on the side the helper stands", () => {
    const { x, z } = spotBeside({ x: 1.5, z: 0 }, { x: 0, z: 0 });

    expect(x).toBeGreaterThan(0.5);
    expect(x).toBeLessThan(1);
    expect(z).toBe(0);
  });
});

describe("createStep", () => {
  test("walks to the spot and back without a jump", () => {
    const step = createStep();
    const at = { x: 0, z: 0 };
    const there = Array.from({ length: 30 }, () => step.update(at, { x: 1, z: 0 }, 1 / 60).x);
    const back = Array.from({ length: 30 }, () => step.update(at, null, 1 / 60).x);

    const jumps = [0, ...there, ...back].map((x, index, all) => Math.abs(x - (all[index - 1] ?? 0)));

    expect([there.at(-1), back.at(-1)]).toEqual([1, 0]);
    expect(Math.max(...jumps)).toBeLessThan(0.06);
  });
});
