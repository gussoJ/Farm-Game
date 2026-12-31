import { expect, test } from "vitest";
import { meetingAt } from "./worldSigns";

test("a first-time card stands until its time is up", () => {
  expect(meetingAt(null, 0)).toEqual({ standing: false, free: true });
  expect(meetingAt(4000, 3999)).toEqual({ standing: true, free: false });
});

test("the next card waits a moment after the last has gone, so it slides in as the first did", () => {
  expect(meetingAt(4000, 4001)).toEqual({ standing: false, free: false });
  expect(meetingAt(4000, 4300)).toEqual({ standing: false, free: false });
  expect(meetingAt(4000, 4400)).toEqual({ standing: false, free: true });
});
