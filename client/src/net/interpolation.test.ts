import { expect, test } from "vitest";
import { createTrack } from "./interpolation";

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
