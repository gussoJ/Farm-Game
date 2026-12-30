// What a player that is told to spend its skill points buys, always in this order, and how it buys on the morning's page.
import type { Page } from "@playwright/test";
import { costOf, EMPTY_TREE, type KnackId, pointsOf, type RankId, type Tree } from "../../shared/skills";
import type { View } from "../../shared/snapshot";
import { SKILLS } from "../../shared/tuning";

type SkillId = RankId | KnackId;

/** Agility and strength by turns, each knack as soon as it opens: half of the first 30 points in either, then what is left of both. */
const LIST: readonly SkillId[] = [
  ...(["wind", "spring", "stride", "runAndGun"] as const),
  ...(["grit", "grit", "heavyHand", "lendAHand"] as const),
  ...(["wind", "spring", "vault"] as const),
  ...(["grit", "grit", "strongBack"] as const),
  ...(["wind", "spring", "flow", "stride", "wind"] as const),
  ...(["heavyHand", "heavyHand", "shoulder", "heavyHand", "secondWind"] as const),
  ...(["lastStand", "sweep"] as const),
  ...(["spring", "stride", "stride", "secondWind", "secondWind", "secondWind"] as const),
];

const isRank = (id: SkillId): id is RankId => id in SKILLS.ranks;
const withOne = (tree: Tree, id: SkillId): Tree => (isRank(id) ? { ...tree, ranks: { ...tree.ranks, [id]: tree.ranks[id] + 1 } } : { ...tree, knacks: [...tree.knacks, id] });
/** Whether `own` has what the list's `id` made of `tree`: the knack, or as many steps. */
const has = (own: Tree, tree: Tree, id: SkillId): boolean => (isRank(id) ? own.ranks[id] >= tree.ranks[id] : own.knacks.includes(id));

/** The tree this many points buy down the list, and what a seat with `own` still has to click for it. It stops at the first thing it cannot pay, and saves up for that. */
export function buysFor(points: number, own: Tree = EMPTY_TREE): { readonly tree: Tree; readonly clicks: readonly SkillId[] } {
  let tree = EMPTY_TREE;
  const clicks: SkillId[] = [];
  for (const id of LIST) {
    const next = withOne(tree, id);
    if (costOf(next) > points) break;
    tree = next;
    if (!has(own, tree, id)) clicks.push(id);
  }
  return { tree, clicks };
}

/** How long the page may take to answer a click, in milliseconds. */
const CLICK_MS = 5000;

/** Opens the skill page from the morning's line, clicks down the list as far as the points go, and closes it. Returns what it clicked. */
export async function spendPoints(page: Page, view: View): Promise<readonly SkillId[]> {
  const { clicks } = buysFor(pointsOf(view.book), view.skills[0]);
  if (clicks.length === 0) return [];
  await page.locator("#open-skills").click({ timeout: CLICK_MS });
  for (const id of clicks) await page.locator(`#own-skills [data-skill="${id}"] .name`).click({ timeout: CLICK_MS });
  await page.locator("#skill-done").click({ timeout: CLICK_MS });
  // It stays open if the farm did not take the tree, which must fail the run and not go unseen.
  await page.locator("#skill-page").waitFor({ state: "hidden", timeout: CLICK_MS });
  return clicks;
}
