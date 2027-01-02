import { expect, test } from "vitest";
import { meetingAt, standsFor } from "./worldSigns";

test("the crossfire line stands no longer than a first-time card, where a lesson to be done waits for its deed", () => {
  expect(standsFor("crossfire")).toBe(4000);
  expect(standsFor("shoot")).toBe(20_000);
});

test("a first-time card stands until its time is up", () => {
  expect(meetingAt(null, 0)).toEqual({ standing: false, free: true });
  expect(meetingAt(4000, 3999)).toEqual({ standing: true, free: false });
});

test("the next card waits a moment after the last has gone, so it slides in as the first did", () => {
  expect(meetingAt(4000, 4001)).toEqual({ standing: false, free: false });
  expect(meetingAt(4000, 4300)).toEqual({ standing: false, free: false });
  expect(meetingAt(4000, 4400)).toEqual({ standing: false, free: true });
});
