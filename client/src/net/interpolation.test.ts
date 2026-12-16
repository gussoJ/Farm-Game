import { expect, test } from "vitest";
import { createServerClock, createTrack } from "./interpolation";

test("moves evenly between two known positions", () => {
  const track = createTrack();
  track.push(10, { x: 0, z: 0, angle: 0 });
  track.push(11, { x: 1, z: 2, angle: 0 });

  expect(track.at(10.5)).toMatchObject({ x: 0.5, z: 1 });
});

test("someone who stood still and then moved does not drift during the pause", () => {
  const track = createTrack();
  track.push(10, { x: 0, z: 0, angle: 0 });
  track.push(50, { x: 1, z: 0, angle: 0 });

  expect(track.at(40)?.x).toBe(0);
  expect(track.at(49.5)?.x).toBeCloseTo(0.5);
});

test("holds the last position when nothing newer has arrived", () => {
  const track = createTrack();
  track.push(10, { x: 3, z: 0, angle: 0 });

  expect(track.at(99)?.x).toBe(3);
});

test("turns the short way round", () => {
  const track = createTrack();
  track.push(1, { x: 0, z: 0, angle: 3 });
  track.push(2, { x: 0, z: 0, angle: -3 });

  expect(Math.abs(track.at(1.5)?.angle ?? 0)).toBeCloseTo(Math.PI, 1);
});

test("the clock follows the server, and late deliveries barely move it", () => {
  const clock = createServerClock();
  for (let tick = 0; tick < 100; tick += 1) clock.hear(tick, tick * 50 + 40 + (tick % 10 === 0 ? 120 : 0));

  expect(clock.tickAt(100 * 50 + 40)).toBeCloseTo(100, 0);
});

test("a restarted server counts from zero again, so rejoining starts the clock over", () => {
  const clock = createServerClock();
  clock.hear(12_000, 600_000);
  clock.restart();
  clock.hear(3, 601_000);

  expect(clock.tickAt(601_000)).toBeCloseTo(3);
});
