// The draft on the skill page: what one click makes of a tree, and what closing the page would cost. Nothing here is sent.
import { costOf, EMPTY_TREE, type KnackId, type RankId, spentIn, type Tree } from "../../../shared/skills";
import type { View } from "../../../shared/snapshot";
import { respecPrice } from "../../../shared/spending";
import { SKILLS } from "../../../shared/tuning";
import { BRANCH_NAMES, KNACK_NAMES, RANK_NAMES } from "../names";
import type { Skills } from "../net/farmClient";
import { buildSays, leftSays } from "./skillWords";

/** What a click makes of the draft, or why it makes nothing. */
export type Change = { readonly tree: Tree; readonly why: null } | { readonly tree: null; readonly why: string };

const refused = (why: string): Change => ({ tree: null, why });

/** Points a branch still needs before this knack opens. */
export function moreFor(tree: Tree, id: KnackId): number {
  const { branch, opens } = SKILLS.knacks[id];
  return Math.max(0, opens - spentIn(tree, branch, opens));
}

/** The draft with more in it, if the points reach. */
function bought(from: Tree, tree: Tree, points: number): Change {
  const [left, takes] = [points - costOf(from), costOf(tree) - costOf(from)];
  if (takes <= left) return { tree, why: null };
  return refused(left <= 0 ? "No points left. Each night brings more." : `That takes ${takes} points. You have ${left}.`);
}

/** The draft with less in it, unless a knack would hang in the air. The last of those is named, because the ones before it cannot go while it stands. */
function takenBack(tree: Tree): Change {
  const hanging = tree.knacks.filter((id) => moreFor(tree, id) > 0).toSorted((a, b) => SKILLS.knacks[a].opens - SKILLS.knacks[b].opens).at(-1);
  if (!hanging) return { tree, why: null };
  return refused(`${KNACK_NAMES[hanging]} stands on this. Take ${KNACK_NAMES[hanging]} back first.`);
}

/** The draft with this many steps of a rank. */
export function withSteps(tree: Tree, id: RankId, steps: number, points: number): Change {
  if (steps > SKILLS.steps) return refused(`${RANK_NAMES[id]} is as far as it goes.`);
  if (steps < 0) return refused("There is nothing to take back.");
  const next = { ...tree, ranks: { ...tree.ranks, [id]: steps } };
  return steps > tree.ranks[id] ? bought(tree, next, points) : takenBack(next);
}

/** The draft with this knack if it had none, and without it if it had. */
export function withKnack(tree: Tree, id: KnackId, points: number): Change {
  if (tree.knacks.includes(id)) return takenBack({ ...tree, knacks: tree.knacks.filter((each) => each !== id) });
  const more = moreFor(tree, id);
  const branch = BRANCH_NAMES[SKILLS.knacks[id].branch].toLowerCase();
  if (more > 0) return refused(`${more} more ${more === 1 ? "point" : "points"} in ${branch} ${more === 1 ? "opens" : "open"} this.`);
  return bought(tree, { ...tree, knacks: [...tree.knacks, id] }, points);
}

export interface Closing {
  readonly isChanged: boolean;
  /** Points taken back, what they cost together, and what each costs today. */
  readonly back: number;
  readonly price: number;
  readonly each: number;
  /** Why the draft cannot be sent now, or null. */
  readonly why: string | null;
}

const ONE_STEP: Tree = { ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, wind: 1 } };

/** What one point taken back costs on this day. */
const backPrice = (day: number): number => respecPrice(ONE_STEP, EMPTY_TREE, day);

/** The line on the morning sign: the points that wait, else the build they made. After a night someone went down, also that points can be moved, and for how much: a new sentence, which starts no line's end. */
export function lineSays({ own, points }: Pick<Skills, "own" | "points">, { day, book }: Pick<View, "day" | "book">): string {
  const spent = costOf(own);
  const says = (points <= spent && buildSays(own).name) || leftSays(points - spent, points);
  return spent > 0 && (book.lastNight?.downs ?? 0) > 0 ? `${says}. A\u00a0point back costs ${backPrice(day)}.` : says;
}

/** What closing the page with this draft would do. */
export function closingOf(own: Tree, draft: Tree, { day, money, isConnected }: { readonly day: number; readonly money: number; readonly isConnected: boolean }): Closing {
  const each = backPrice(day);
  const price = respecPrice(own, draft, day);
  const back = price / each;
  const isChanged = price > 0 || respecPrice(draft, own, day) > 0;
  const poor = price > money ? `${takingBack(back, price)}, and the farm has ${money}.` : null;
  const lost = isChanged && !isConnected ? "The connection is lost. Your draft waits here until it is back." : null;
  return { isChanged, back, price, each, why: lost ?? poor };
}

const takingBack = (back: number, price: number): string => `Taking ${back} ${back === 1 ? "point" : "points"} back costs ${price}`;

/** The page's one line about money. Beside the partner's tree nothing can be spent, so there it speaks only of what the player's own draft costs. */
export function priceSays({ back, price, each, why }: Closing, money: number, isOwn = true): string {
  if (why) return why;
  if (back > 0) return `${takingBack(back, price)} of the farm's ${money}.`;
  return isOwn ? `Spending is free. A point taken back costs ${each}.` : "";
}

/** The tree a newly opened page starts from: the one just sent, for as long as the server has not answered. `over` is the tree it was to replace. */
export function startFrom(own: Tree, sent: { readonly tree: Tree; readonly over: Tree } | null): Tree {
  return sent?.over === own ? sent.tree : own;
}
