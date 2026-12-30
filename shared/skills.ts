// The skill tree: docs/SKILLS.md. What a seat has bought, and what follows from that alone.
import type { Book } from "./book";
import type { CraftedWeapon, Outfit } from "./state";
import {
  CHOP_SECONDS,
  FINISH,
  GEAR_EFFECTS,
  HEAVY_WALK,
  PERFECT,
  PLAYER_MAX_HP,
  ROLL,
  SKILL_POINTS,
  SKILLS,
  STAMINA,
  TILE_REACH,
  WALL,
  WEAK_DAMAGE,
} from "./tuning";

export type Branch = keyof typeof SKILLS.leanings;
export type RankId = keyof typeof SKILLS.ranks;
export type KnackId = keyof typeof SKILLS.knacks;
export type HybridId = keyof typeof SKILLS.hybrids;

export const BRANCHES = Object.keys(SKILLS.leanings) as readonly Branch[];
/** In the order the `skills` message counts them. */
export const RANKS = Object.keys(SKILLS.ranks) as readonly RankId[];
export const KNACKS = Object.keys(SKILLS.knacks) as readonly KnackId[];
const HYBRIDS = Object.keys(SKILLS.hybrids) as readonly HybridId[];

/** How much wider each point of health over the usual draws a farmer, and how much taller each point in agility. For the picture only. */
const WIDER = 0.01;
const TALLER = 0.0075;

/** What a seat has bought. Saved for each seat (version 8). */
export interface Tree {
  /** Steps taken of each rank. */
  readonly ranks: Readonly<Record<RankId, number>>;
  readonly knacks: readonly KnackId[];
}

/** What the points of a tree add up to. */
export interface Build {
  readonly devoted: readonly Branch[];
  /** Without those it is devoted to. */
  readonly leaning: readonly Branch[];
  readonly hybrids: readonly HybridId[];
}

/**
 * What one seat's body can do, its boots, belt and ranks worked in: what `bodyOf(outfit, tree)` gives. Client and server read the
 * same one, so both end a move on the same spot. What a build does to a shot stays in SKILLS, found through `build`.
 */
export interface Body {
  /** Most health and most stamina. */
  readonly hp: number;
  readonly stamina: number;
  /** Stamina a second that comes back, and that sprinting costs at night. */
  readonly regain: number;
  readonly sprintCost: number;
  /** Meters of a whole dodge. */
  readonly dodge: number;
  /** Speed on foot, as a share of the usual, and the share of that with a heavy weapon in hand. */
  readonly speed: number;
  readonly heavyWalk: number;
  /** Puddles do not slow it. */
  readonly wades: boolean;
  /** Whole ticks less between two shots of each crafted weapon. */
  readonly ticksLess: Readonly<Record<CraftedWeapon, number>>;
  /** Meters to the middle of a tile within which it plants, waters and picks. */
  readonly reach: number;
  /** Poise its shots take, as a share of the weapon's. */
  readonly poise: number;
  /** Damage its shots do on a weak point, as a multiple. */
  readonly weak: number;
  /** Seconds that the doubled shot after a perfect dodge keeps. */
  readonly empowered: number;
  /** Stamina a finishing blow gives. */
  readonly kickStamina: number;
  /** How fast it chops, as a multiple of the usual. */
  readonly chop: number;
  /** Health one mend gives a wall. */
  readonly mend: number;
  /** How far hits and recoil throw it, as a share of the usual. Only builds change it. */
  readonly thrown: number;
  readonly knacks: Readonly<Record<KnackId, boolean>>;
  readonly build: Build;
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

/** Points a tree holds in one branch. With `before`, only the knacks that open at fewer points than that count: what a knack opening there stands on. */
export function spentIn({ ranks, knacks }: Tree, branch: Branch, before = Infinity): number {
  const steps = RANKS.filter((id) => SKILLS.ranks[id].branch === branch).reduce((sum, id) => sum + ranks[id], 0);
  const held = knacks.filter((id) => SKILLS.knacks[id].branch === branch && SKILLS.knacks[id].opens < before).length;
  return steps * SKILLS.cost.step + held * SKILLS.cost.knack;
}

/** Points the whole tree cost. */
export function costOf(tree: Tree): number {
  return BRANCHES.reduce((sum, branch) => sum + spentIn(tree, branch), 0);
}

export function buildOf(tree: Tree): Build {
  const holding = (points: number): readonly Branch[] => BRANCHES.filter((branch) => spentIn(tree, branch) >= points);
  const devoted = holding(SKILLS.devotedAt);
  const paired = holding(SKILLS.hybridAt);
  return {
    devoted,
    leaning: holding(SKILLS.leanAt).filter((branch) => !devoted.includes(branch)),
    hybrids: HYBRIDS.filter((id) => {
      const [one, other] = SKILLS.hybrids[id].branches;
      return paired.includes(one) && paired.includes(other);
    }),
  };
}

/** The most health a seat with this tree can have. */
export function mostHpOf(tree: Tree): number {
  const tank = buildOf(tree).devoted.includes("strength") ? SKILLS.devotions.strength.hp : 0;
  return PLAYER_MAX_HP + tree.ranks.grit * SKILLS.ranks.grit.step + tank;
}

/** Meters of a plain dodge. */
export const ROLL_METERS = ROLL.steps.reduce((sum, step) => sum + step, 0);

function barefootOf(tree: Tree): Body {
  const { ranks } = tree;
  const { wind, spring, stride, heavyHand, secondWind, quickHands, steady, keenEye, sharpKnife, longArm, mender } = SKILLS.ranks;
  const less = (weapon: CraftedWeapon): number => quickHands.ticks[weapon][ranks.quickHands] ?? 0;
  return {
    hp: mostHpOf(tree),
    stamina: STAMINA.max + ranks.wind * wind.step,
    regain: STAMINA.regain,
    sprintCost: STAMINA.sprint - ranks.stride * stride.step,
    dodge: ROLL_METERS + ranks.spring * spring.step,
    speed: 1,
    heavyWalk: tree.knacks.includes("strongBack") ? 1 : HEAVY_WALK,
    wades: false,
    ticksLess: { crossbow: less("crossbow"), mortar: less("mortar"), blunderbuss: less("blunderbuss") },
    reach: TILE_REACH + ranks.longArm * longArm.step,
    poise: 1 + ranks.heavyHand * heavyHand.step,
    weak: WEAK_DAMAGE + ranks.keenEye * keenEye.step,
    empowered: PERFECT.seconds + ranks.steady * steady.step,
    kickStamina: FINISH.stamina + ranks.secondWind * secondWind.step,
    chop: CHOP_SECONDS / (CHOP_SECONDS - ranks.sharpKnife * sharpKnife.step),
    mend: WALL.repairHp + ranks.mender * mender.step,
    thrown: 1,
    knacks: Object.fromEntries(KNACKS.map((id) => [id, tree.knacks.includes(id)])) as Body["knacks"],
    build: buildOf(tree),
  };
}

/** What each tree makes of a body without boots or belt. Rules ask every tick, and a tree is never changed in place. */
const barefoot = new WeakMap<Tree, Body>();

/** The body of a seat with this outfit and this tree. A rank is worked in first, then the boots and the belt. */
export function bodyOf({ worn: { boots, belt } }: Pick<Outfit, "worn">, tree: Tree): Body {
  const body = barefoot.get(tree) ?? barefootOf(tree);
  barefoot.set(tree, body);
  return {
    ...body,
    dodge: body.dodge + (boots === "grippy" ? GEAR_EFFECTS.grippyDodge : 0),
    speed: boots === "light" ? GEAR_EFFECTS.lightSpeed : 1,
    wades: boots === "muddy",
    chop: body.chop * (belt === "chef" ? GEAR_EFFECTS.chefSpeed : 1),
  };
}

/** The body of someone with no points, boots or belt. */
export const USUAL_BODY: Body = bodyOf({ worn: { boots: null, belt: null } }, EMPTY_TREE);

/** What a farm turned to one seat, or a client's view of it, says of that seat's body. `skills` may be missing: a view has none until the server sends them. */
export interface Turned {
  readonly outfit: Pick<Outfit, "worn">;
  readonly skills?: readonly [Tree, Tree];
}

/** The body of the seat this farm is turned to: pass `seatFarm(farm, slot)`, as for `fittedTo`. */
export const bodyIn = ({ outfit, skills }: Turned): Body => bodyOf(outfit, skills?.[0] ?? EMPTY_TREE);

/** How wide and tall the farmer is drawn, as shares of the usual. Only the picture: the space a player takes up never changes. */
export function shapeOf(tree: Tree): { readonly wide: number; readonly tall: number } {
  return { wide: 1 + (mostHpOf(tree) - PLAYER_MAX_HP) * WIDER, tall: 1 + spentIn(tree, "agility") * TALLER };
}

/** Whether a seat may own this very tree with this many points: known names, whole steps, every knack open without itself and the later ones, and paid for. */
export function legalTree(tree: Tree, points: number): boolean {
  if (knownTree(tree) !== tree || new Set(tree.knacks).size !== tree.knacks.length) return false;
  const isInSteps = Object.values(tree.ranks).every((steps) => Number.isInteger(steps) && steps >= 0 && steps <= SKILLS.steps);
  const isOpen = tree.knacks.every((id) => spentIn(tree, SKILLS.knacks[id].branch, SKILLS.knacks[id].opens) >= SKILLS.knacks[id].opens);
  return isInSteps && isOpen && costOf(tree) <= points;
}

/** The points each seat has to spend. Counted from the book every time and never stored. */
export function pointsOf({ nights, threeStarNights, firsts }: Pick<Book, "nights" | "threeStarNights" | "firsts">): number {
  const { fullNights, lateNights } = SKILL_POINTS;
  const late = Math.floor(Math.max(0, nights - fullNights) / lateNights);
  // Firsts are written `beaten.slug` today, and the later plans write `held:moon` and `stage:shed:1`.
  const kinds = Object.keys(firsts).map((name) => name.split(/[.:]/)[0]);
  const paid = kinds.filter((kind) => SKILL_POINTS.firsts.some((each) => each === kind)).length;
  return Math.min(nights, fullNights) + late + threeStarNights + paid;
}
