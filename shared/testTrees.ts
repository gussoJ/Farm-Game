// For tests: every legal tree of one branch, and the corners that stand for every legal tree there is.
import { type Branch, BRANCHES, buildOf, EMPTY_TREE, KNACKS, type KnackId, legalTree, RANKS, type Tree } from "./skills";
import { SKILLS } from "./tuning";

/** Points a farm can spend at most. */
const ALL_POINTS = 80;
const EVERY_STEP = Array.from({ length: SKILLS.steps + 1 }, (_, steps) => steps);

/** Every legal tree that spends in this branch alone. */
export function treesIn(branch: Branch): readonly Tree[] {
  const ranked = RANKS.filter((id) => SKILLS.ranks[id].branch === branch).reduce<readonly Tree[]>(
    (trees, id) => trees.flatMap((tree) => EVERY_STEP.map((steps) => ({ ...tree, ranks: { ...tree.ranks, [id]: steps } }))),
    [EMPTY_TREE],
  );
  const held = KNACKS.filter((id) => SKILLS.knacks[id].branch === branch).reduce<readonly (readonly KnackId[])[]>((sets, id) => [...sets, ...sets.map((set) => [...set, id])], [[]]);
  return ranked.flatMap((tree) => held.map((knacks) => ({ ...tree, knacks }))).filter((tree) => legalTree(tree, ALL_POINTS));
}

/** Of those, one for each way to have every rank empty or full, and to lean this way, to be devoted, or neither. */
export function cornersIn(branch: Branch): readonly Tree[] {
  const isCorner = ({ ranks }: Tree): boolean => RANKS.every((id) => ranks[id] === 0 || ranks[id] === SKILLS.steps);
  return [...new Map(treesIn(branch).filter(isCorner).map((tree) => [JSON.stringify([tree.ranks, buildOf(tree)]), tree])).values()];
}

/** Two trees that spend in different branches, as one. */
const together = (one: Tree, other: Tree): Tree => ({
  ranks: Object.fromEntries(RANKS.map((id) => [id, one.ranks[id] + other.ranks[id]])) as Tree["ranks"],
  knacks: [...one.knacks, ...other.knacks],
});

/** Every corner of one branch with every corner of the others. All are legal: the tree holds no more points than a farm can have. */
export function cornerTrees(): readonly Tree[] {
  return BRANCHES.reduce<readonly Tree[]>((trees, branch) => {
    const corners = cornersIn(branch);
    return trees.flatMap((tree) => corners.map((corner) => together(tree, corner)));
  }, [EMPTY_TREE]);
}
