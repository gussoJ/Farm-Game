// Draws one skill tree: the build's name and what it does, and four columns of seeds and plates.
import { type Branch, BRANCHES, type KnackId, KNACKS, type RankId, RANKS, spentIn, type Tree } from "../../../shared/skills";
import { SKILLS } from "../../../shared/tuning";
import { BRANCH_NAMES, KNACK_NAMES, RANK_NAMES } from "../names";
import { make } from "./book";
import { icon } from "./draw";
import { element, setText } from "./elements";
import { moreFor } from "./skillDraft";
import { BRANCH_POINTS, buildSays, comingSays, unbroken, vineAt } from "./skillWords";

export type SkillId = RankId | KnackId;
export const isRank = (id: SkillId): id is RankId => id in SKILLS.ranks;

/** Each column from top to bottom: three ranks, and four knacks in the order they open. */
export const COLUMNS: readonly { readonly branch: Branch; readonly skills: readonly SkillId[] }[] = BRANCHES.map((branch) => ({
  branch,
  skills: [...RANKS.filter((id) => SKILLS.ranks[id].branch === branch), ...KNACKS.filter((id) => SKILLS.knacks[id].branch === branch)],
}));
const BRANCH_ICONS: Readonly<Record<Branch, string>> = { agility: "boots-light", strength: "mortar", aim: "crossbow", craft: "bigCan" };

const STEPS: Readonly<Record<string, readonly [column: number, row: number]>> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** The skill an arrow key goes to from this one, or null at an edge and for any other key. */
export function neighborOf(id: SkillId, key: string): SkillId | null {
  const step = STEPS[key];
  const column = COLUMNS.findIndex(({ skills }) => skills.includes(id));
  const row = COLUMNS[column]?.skills.indexOf(id) ?? 0;
  return (step && COLUMNS[column + step[0]]?.skills[row + step[1]]) ?? null;
}

/** The steps a click asks for: on a seed, that seed changes and all between; on the name, or by a key, one more. */
export function stepsAfter(steps: number, seed: number | null): number {
  if (seed === null) return steps + 1;
  return steps >= seed ? seed - 1 : seed;
}

type Pip = "had" | "new" | "back" | "none";
const between = (had: boolean, has: boolean): Pip => (has ? (had ? "had" : "new") : had ? "back" : "none");

/** The four seeds of a rank, from the steps the seat has and those the draft gives it. */
export const pipsOf = (had: number, has: number): readonly Pip[] => Array.from({ length: SKILLS.steps }, (_, index) => between(index < had, index < has));

/** A knack's plate: how it looks and its one short line. */
export function plateOf(own: Tree, draft: Tree, id: KnackId): { readonly state: "had" | "new" | "back" | "open" | "shut"; readonly says: string } {
  const state = between(own.knacks.includes(id), draft.knacks.includes(id));
  if (state !== "none") return { state, says: { had: "Learned", new: "New", back: "Taken back" }[state] };
  const more = moreFor(draft, id);
  return more === 0 ? { state: "open", says: `${SKILLS.cost.knack} points` } : { state: "shut", says: `${more} more ${more === 1 ? "point" : "points"} here` };
}

/** A rank as a row of seeds. Returns its button and what draws it. */
function rankRow(id: RankId) {
  const button = make("button", "", "skill rank");
  const seeds = Array.from({ length: SKILLS.steps }, (_, index) => {
    const seed = make("i");
    seed.dataset["seed"] = String(index + 1);
    return seed;
  });
  const row = make("span", "", "seeds");
  row.append(...seeds);
  button.append(make("span", RANK_NAMES[id], "name"), row);
  return {
    button,
    draw(own: Tree, draft: Tree): void {
      for (const [index, state] of pipsOf(own.ranks[id], draft.ranks[id]).entries()) if (seeds[index]) seeds[index].dataset["state"] = state;
      button.ariaLabel = `${RANK_NAMES[id]}, ${draft.ranks[id]} of ${SKILLS.steps} steps`;
    },
  };
}

function knackPlate(id: KnackId) {
  const button = make("button", "", "skill knack");
  const says = make("small");
  button.append(make("span", KNACK_NAMES[id], "name"), says);
  return {
    button,
    draw(own: Tree, draft: Tree): void {
      const plate = plateOf(own, draft, id);
      button.dataset["state"] = plate.state;
      button.ariaPressed = String(draft.knacks.includes(id));
      setText(says, plate.says);
    },
  };
}

function branchColumn({ branch, skills }: (typeof COLUMNS)[number], add: (id: SkillId, button: HTMLButtonElement) => void) {
  const column = make("section", "", "branch");
  const title = make("h4", BRANCH_NAMES[branch]);
  const count = make("span", "", "count");
  const head = make("header");
  head.append(icon(BRANCH_ICONS[branch]), title, count);
  const [ranks, knacks] = [make("ul", "", "ranks"), make("ul", "", "vine")];
  const drawn = skills.map((id) => {
    const skill = isRank(id) ? rankRow(id) : knackPlate(id);
    const item = make("li");
    skill.button.dataset["skill"] = id;
    item.append(skill.button);
    (isRank(id) ? ranks : knacks).append(item);
    add(id, skill.button);
    return skill;
  });
  column.append(head, ranks, knacks);
  return {
    column,
    draw(own: Tree, draft: Tree): void {
      const spent = spentIn(draft, branch);
      setText(count, `${spent} of ${BRANCH_POINTS}`);
      knacks.style.setProperty("--grown", String(vineAt(spent)));
      for (const skill of drawn) skill.draw(own, draft);
    },
  };
}

/** How the words are turned before they are shown: as they are, or as said of the partner. */
type Voice = (words: string) => string;

/** What a build gives and costs, on two lines that go away when there is nothing to say. */
function createEffects(place: HTMLElement, voiced: Voice) {
  const [gives, costs] = [make("p", "", "gives"), make("p", "", "costs")];
  place.append(gives, costs);
  return (says: { readonly gives: string; readonly costs: string }): void => {
    setText(gives, unbroken(voiced(says.gives)));
    setText(costs, unbroken(voiced(says.costs)));
  };
}

/** The strip above the columns: what the farmer is now, and the build that comes next. */
function createBuild(place: HTMLElement, voiced: Voice) {
  const [now, next] = [make("div", "", "now"), make("div", "", "next")];
  const [name, hybrids, title] = [make("h3"), make("p", "", "hybrids"), make("h4")];
  now.append(name, hybrids);
  next.append(title);
  const [drawNow, drawNext] = [createEffects(now, voiced), createEffects(next, voiced)];
  place.append(now, next);
  return (draft: Tree, hasToy: boolean): void => {
    const [build, coming] = [buildSays(draft, hasToy), comingSays(draft, hasToy)];
    setText(name, build.name || "No build yet");
    setText(hybrids, build.hybrids);
    drawNow(build.name ? build : { gives: `${SKILLS.leanAt} points in one branch make you lean that way, and ${SKILLS.devotedAt} devote you to it.`, costs: "" });
    next.hidden = coming === null;
    setText(title, coming?.title ?? "");
    drawNext(coming ?? { gives: "", costs: "" });
  };
}

export interface TreeSide {
  /** A click or Enter on a skill: `seed` is the one that was clicked, null for the name or a key. */
  readonly onChoose: (id: SkillId, seed: number | null) => void;
  /** The skill pointed at or focused, or null when that ends. */
  readonly onRead: (id: SkillId | null) => void;
  readonly voiced: Voice;
}

/** One seat's tree inside `panel`. Only one of its skills takes the focus of Tab; the arrow keys go to the others. */
export function createTree(panel: HTMLElement, { onChoose, onRead, voiced }: TreeSide) {
  const drawBuild = createBuild(element(".build", HTMLElement, panel), voiced);
  const buttons = new Map<SkillId, HTMLButtonElement>();
  const columns = COLUMNS.map((column) => branchColumn(column, (id, button) => buttons.set(id, button)));
  element(".columns", HTMLElement, panel).append(...columns.map(({ column }) => column));
  const skillAt = (target: EventTarget | null): SkillId | null => {
    const button = target instanceof Element ? target.closest<HTMLElement>("[data-skill]") : null;
    return (button?.dataset["skill"] as SkillId | undefined) ?? null;
  };
  const setStop = (stop: SkillId): void => {
    for (const [id, button] of buttons) button.tabIndex = id === stop ? 0 : -1;
  };
  setStop("wind");
  const focused = (): SkillId | null => (panel.contains(document.activeElement) ? skillAt(document.activeElement) : null);

  panel.addEventListener("click", ({ target }) => {
    const id = skillAt(target);
    const seed = target instanceof HTMLElement ? target.dataset["seed"] : undefined;
    if (id) onChoose(id, seed === undefined ? null : Number(seed));
  });
  panel.addEventListener("pointerover", ({ target }) => {
    onRead(skillAt(target) ?? focused());
  });
  panel.addEventListener("pointerleave", () => {
    onRead(focused());
  });
  panel.addEventListener("focusin", ({ target }) => {
    const id = skillAt(target);
    if (!id) return;
    setStop(id);
    onRead(id);
  });
  panel.addEventListener("focusout", ({ relatedTarget }) => {
    if (!skillAt(relatedTarget)) onRead(null);
  });

  return {
    focused,
    focus: (id: SkillId): void => { buttons.get(id)?.focus(); },
    buttonOf: (id: SkillId): HTMLElement | undefined => buttons.get(id),
    /** `own` is what the seat has, and `draft` what it would have. `hasToy`: the seat has found the Pink Wobbler. */
    draw(own: Tree, draft: Tree, hasToy: boolean): void {
      drawBuild(draft, hasToy);
      for (const column of columns) column.draw(own, draft);
    },
  };
}
