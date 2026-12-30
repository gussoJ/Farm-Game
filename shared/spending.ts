// Spending skill points and taking them back: docs/PHASE16.md, sections 2 and 6.
import { type Body, EMPTY_TREE, KNACKS, legalTree, mostHpOf, pointsOf, RANKS, type Tree } from "./skills";
import type { Farm, Player, Slot, World } from "./state";
import { RESPEC, SKILLS, STAMINA } from "./tuning";

/** A seat's whole tree as two short lists, because by name the fullest is longer than the server reads. */
export interface SkillsMessage {
  readonly type: "skills";
  /** Steps taken of each rank, in the order of RANKS. */
  readonly r: readonly number[];
  /** Places in KNACKS. */
  readonly k: readonly number[];
}

export function skillsMessage({ ranks, knacks }: Tree): SkillsMessage {
  return { type: "skills", r: RANKS.map((id) => ranks[id]), k: KNACKS.flatMap((id, place) => (knacks.includes(id) ? [place] : [])) };
}

export function treeOf({ r, k }: Pick<SkillsMessage, "r" | "k">): Tree {
  const ranks = Object.fromEntries(RANKS.map((id, place) => [id, r[place] ?? 0])) as Tree["ranks"];
  return { ranks, knacks: KNACKS.filter((_, place) => k.includes(place)) };
}

/** Money it costs to go from one tree to the other on this day: every point taken back has its price, wherever it goes next. Spending is free. */
export function respecPrice(from: Tree, to: Tree, day: number): number {
  const steps = RANKS.reduce((sum, id) => sum + Math.max(0, from.ranks[id] - to.ranks[id]), 0);
  const knacks = from.knacks.filter((id) => !to.knacks.includes(id)).length;
  return (steps * SKILLS.cost.step + knacks * SKILLS.cost.knack) * Math.min(RESPEC.most, RESPEC.base + RESPEC.perRound * day);
}

/** All the health and stamina a seat with this tree can have. */
// shortcut: knows only what the tree gives, `bodyOf(outfit, tree)` takes its place once it is written.
export function fullOf(tree: Tree): Pick<Body, "hp" | "stamina"> {
  return { hp: mostHpOf(tree), stamina: STAMINA.max + tree.ranks.wind * SKILLS.ranks.wind.step };
}

const isSame = (one: Tree, other: Tree): boolean => RANKS.every((id) => one.ranks[id] === other.ranks[id]) && one.knacks.length === other.knacks.length && one.knacks.every((id) => other.knacks.includes(id));

const filled = (players: readonly Player[], slot: Slot, tree: Tree): readonly Player[] => players.map((each) => (each.slot === slot ? { ...each, ...fullOf(tree) } : each));

/**
 * Gives the acting seat this tree, whole or not at all: only in the morning, only a legal one, and only if the farm can pay for the
 * points taken back. Everyone is well in the morning, so health and stamina go straight to the new most. It says so in no event: a
 * client one release older trips over one it does not know, and the trees themselves tell what was paid.
 */
export function takeSkills(world: World, slot: Slot, tree: Tree): World {
  const { farm } = world;
  const [own, partners] = farm.skills;
  const paid = respecPrice(own, tree, farm.day);
  if (farm.phase !== "morning" || isSame(own, tree) || !legalTree(tree, pointsOf(farm.book)) || paid > farm.money) return world;
  return { ...world, farm: { ...farm, money: farm.money - paid, skills: [tree, partners] }, players: filled(world.players, slot, tree) };
}

/**
 * At dawn, a tree its seat may not have, because numbers or names changed since it was bought, is emptied for free.
 * Called after the night is counted, since that pays a point too. The same world back at any other time.
 */
export function emptyUnpaid(before: Pick<Farm, "phase">, world: World): World {
  const { farm } = world;
  if (before.phase !== "night" || farm.phase === "night") return world;
  const points = pointsOf(farm.book);
  const [first, second] = farm.skills;
  const lost = ([0, 1] as const).filter((slot) => !legalTree(farm.skills[slot], points));
  if (lost.length === 0) return world;
  return {
    ...world,
    farm: { ...farm, skills: [lost.includes(0) ? EMPTY_TREE : first, lost.includes(1) ? EMPTY_TREE : second] },
    players: lost.reduce((players, slot) => filled(players, slot, EMPTY_TREE), world.players),
  };
}
