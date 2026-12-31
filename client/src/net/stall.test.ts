// A server that stood still too long to catch up is behind the client's clock from then on, and the client has to notice.
import { describe, expect, test } from "vitest";
import { buysFor } from "../../../e2e/play/skills";
import { bodyOf, EMPTY_TREE, type Tree } from "../../../shared/skills";
import { NO_OUTFIT } from "../../../shared/state";
import { QUIET_NIGHT, treeIn } from "../../../shared/testWorld";
import { even, type Key, play, RIGHT, STOP, TICK_MS } from "./testPlay";

const LEFT = { x: -1, z: 0 } as const;
const STALL = { at: 1000, ms: 700 } as const;
/** Turning round again and again without ever standing, as a player who is hunted does. The first turn after the stall is the one that finds the server behind. */
const TURNS = [1900, 2500, 3100, 3700, 4300];
const KEYS: readonly Key[] = [[100, RIGHT], ...TURNS.map((at, index): Key => [at, index % 2 ? RIGHT : LEFT]), [4900, STOP]];
const TREES: readonly (readonly [string, Tree])[] = [["no points", EMPTY_TREE], ["13 points", buysFor(13).tree]];

/** How long after each turn's key the server began it, as the client hears it, in milliseconds. */
const waits = ({ words }: ReturnType<typeof play>): readonly number[] =>
  TURNS.map((pressedAt, index) => {
    const first = words.find(({ player }) => player.moveSeq === index + 2);
    return (first?.at ?? Infinity) - (first?.player.moveTicks ?? 0) * TICK_MS - pressedAt;
  });

describe.each(TREES)("after the server stood still for 0.7 s, with %s", (_name, tree) => {
  test.each([1, 40, 100])("a player who keeps walking turns as soon as ever from the second turn on, and is not drawn back, at %i ms each way", (lag) => {
    for (const offset of [3, 19, 41]) {
      const options = { delay: even(lag), offset, start: { stamina: bodyOf(NO_OUTFIT, tree).stamina }, farm: { ...QUIET_NIGHT, ...treeIn(0, tree) } };
      const usual = waits(play(KEYS, 6000, options));
      const stalled = play(KEYS, 6000, { ...options, stall: STALL });

      for (const [index, waited] of waits(stalled).entries()) if (index > 0) expect(waited - (usual[index] ?? 0)).toBeLessThan(2 * TICK_MS);
      const later = stalled.corrections.filter((_, index) => (stalled.words[index]?.at ?? 0) > (TURNS[1] ?? 0));
      expect(Math.max(...later)).toBeLessThan(0.1);
      expect(stalled.path.at(-1)?.drawn.x).toBeCloseTo(stalled.server.x, 6);
    }
  });
});
