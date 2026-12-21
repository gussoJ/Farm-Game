import { expect, test } from "vitest";
import { voteLabel } from "./readyVote";

test("the button offers the vote, then says who is waited for, and lets it be taken back", () => {
  expect(voteLabel({ ready: false }, { name: "Ada", ready: false })).toBe("Ready for night (N)");
  expect(voteLabel({ ready: false }, { name: "Ada", ready: true })).toBe("Ada is ready for night (N)");
  expect(voteLabel({ ready: true }, { name: "Ada", ready: false })).toBe("Waiting for Ada (N: not yet)");
});
