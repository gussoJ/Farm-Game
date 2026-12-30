// The skill tree: docs/SKILLS.md. What a seat has bought, and what follows from that alone.
import { SKILLS } from "./tuning";

export type RankId = keyof typeof SKILLS.ranks;
export type KnackId = keyof typeof SKILLS.knacks;

/** In the order the `skills` message counts them. */
export const RANKS = Object.keys(SKILLS.ranks) as readonly RankId[];
export const KNACKS = Object.keys(SKILLS.knacks) as readonly KnackId[];

/** What a seat has bought. Saved for each seat (version 8). */
export interface Tree {
  /** Steps taken of each rank. */
  readonly ranks: Readonly<Record<RankId, number>>;
  readonly knacks: readonly KnackId[];
}

export const EMPTY_TREE: Tree = {
  ranks: { wind: 0, spring: 0, stride: 0, grit: 0, heavyHand: 0, secondWind: 0, quickHands: 0, steady: 0, keenEye: 0, sharpKnife: 0, longArm: 0, mender: 0 },
  knacks: [],
};

/** A tree as some release saved it: a name may be gone since, or new. */
export interface SavedTree {
  readonly ranks: Readonly<Record<string, number>>;
  readonly knacks: readonly string[];
}

const isKnack = (name: string): name is KnackId => (KNACKS as readonly string[]).includes(name);

/** A saved tree with only the names the game knows. Points spent are counted from the tree, so those of a dropped name are free again. The very same tree if it knows them all. */
export function knownTree(saved: SavedTree): Tree {
  const names = Object.keys(saved.ranks);
  const isKnown = names.length === RANKS.length && RANKS.every((id) => id in saved.ranks) && saved.knacks.every(isKnack);
  if (isKnown) return saved as Tree;
  const ranks = Object.fromEntries(RANKS.map((id) => [id, saved.ranks[id] ?? 0])) as Tree["ranks"];
  return { ranks, knacks: saved.knacks.filter(isKnack) };
}
