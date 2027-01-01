// The skill page: the morning's one line that opens it, a draft that every click changes, and one message as it closes.
import { costOf, EMPTY_TREE, type Tree } from "../../../shared/skills";
import type { View } from "../../../shared/snapshot";
import { type Player, seatFarm, type Slot } from "../../../shared/state";
import { SKILLS } from "../../../shared/tuning";
import { KNACK_NAMES, RANK_NAMES } from "../names";
import type { Skills } from "../net/farmClient";
import { hatAt, type Sitter } from "../scene/portrait";
import { createFocus } from "./board";
import { capital } from "./bookWords";
import { onChange, play, shirt } from "./draw";
import { element, setText } from "./elements";
import { type Change, closingOf, lineSays, priceSays, startFrom, withKnack, withSteps } from "./skillDraft";
import { createTree, isRank, neighborOf, type SkillId, stepsAfter } from "./skillTree";
import { asTheirs, knackSays, leftSays, rankSays, type Seat, shapeSays, unbroken } from "./skillWords";
import { createTabs } from "./tabs";

export interface SkillState {
  readonly view: View;
  readonly self: Player;
  readonly partner: Player | undefined;
  /** Null when it is not the morning, and on a server that knows no trees: then there is no line and no page. */
  readonly skills: Skills | null;
  readonly isConnected: boolean;
}

interface Options {
  /** Sends the whole tree. False if nothing was sent. */
  readonly onSpend: (tree: Tree) => boolean;
  readonly onReady: (ready: boolean) => void;
  readonly onSkillSound: (sound: "planted" | "pickedUp" | "empty" | "coins") => void;
  readonly signal: AbortSignal;
}

const TAKE_BACK = new Set(["Backspace", "Delete", "Minus", "NumpadSubtract"]);
const PRESS = new Set(["Enter", "NumpadEnter", "Space"]);
const SHAKE_MS = 260;
const SHAKE: Keyframe[] = [0, -5, 4, -2, 0].map((x) => ({ translate: `${x}px 0` }));
/** How it works, for whoever opened the page with the mouse and for whoever did with a key. */
const HOW = {
  mouse: "Point at a skill to read what it does. Click a seed or a plate to spend points, and again to take them back.",
  keys: "Tab goes to the tree and the arrow keys walk it. Enter spends points, Backspace takes them back.",
} as const;

/** The name of a skill and what it does, or would do next. */
function cardOf(id: SkillId, tree: Tree, seat: Seat): { readonly title: string; readonly says: string } {
  if (!isRank(id)) return { title: KNACK_NAMES[id], says: knackSays(id) };
  return { title: `${RANK_NAMES[id]} ${tree.ranks[id]} of ${SKILLS.steps}`, says: rankSays(id, tree, seat) };
}

/** The line on the morning sign, which opens the page. */
function createLine() {
  const button = element("#open-skills", HTMLButtonElement);
  const words = element("#open-skills span", HTMLElement);
  return {
    button,
    draw(skills: Skills | null, view: View): void {
      button.hidden = skills === null;
      if (!skills) return;
      button.classList.toggle("waiting", skills.points > costOf(skills.own));
      setText(words, lineSays(skills, view));
    },
  };
}

/** The farmer's picture, with their height marked on the post beside it: as they are, and as the draft would make them. */
function createPicture() {
  const canvas = element("#skill-farmer canvas", HTMLCanvasElement);
  const post = element("#skill-farmer .post", HTMLElement);
  const caption = element("#skill-farmer figcaption", HTMLElement);
  let sitter: Sitter = { slot: 0, tree: EMPTY_TREE };
  return {
    draw(slot: Slot, own: Tree, draft: Tree, isOwn: boolean): void {
      sitter = { slot, tree: draft };
      post.style.setProperty("--was", String(hatAt(own)));
      post.style.setProperty("--now", String(hatAt(draft)));
      setText(caption, isOwn ? shapeSays(draft) : asTheirs(shapeSays(draft)));
    },
    /** The canvas as large as it is shown, and who is to be drawn in it. */
    sitting(): { readonly canvas: HTMLCanvasElement; readonly sitter: Sitter } {
      const [width, height] = [canvas.clientWidth, canvas.clientHeight].map((side) => Math.round(side * window.devicePixelRatio)) as [number, number];
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
      return { canvas, sitter };
    },
  };
}

/** A tab with a player's name and the color of their shirt. */
function createNameTab(id: string) {
  const tab = element(id, HTMLElement);
  return onChange<string>((json) => {
    const { slot, name } = JSON.parse(json) as { slot: Slot; name: string };
    tab.replaceChildren(shirt(slot), name);
  });
}

/** The words at the foot of the page, and its two buttons. */
function createDock() {
  const [title, says] = [element("#skill-card strong", HTMLElement), element("#skill-card span", HTMLElement)];
  const card = element("#skill-card", HTMLElement);
  const price = element("#skill-price", HTMLElement);
  return {
    done: element("#skill-done", HTMLButtonElement),
    undo: element("#skill-undo", HTMLButtonElement),
    price,
    drawCard(words: { readonly title: string; readonly says: string }, isRefusal: boolean): void {
      setText(title, words.title);
      setText(says, unbroken(words.says));
      card.classList.toggle("refused", isRefusal);
    },
  };
}

interface Keys {
  /** The button that opens the page. */
  readonly opener: HTMLElement;
  readonly isOpen: () => boolean;
  /** Tab, inside the page. */
  readonly onStep: (backwards: boolean) => void;
  readonly onClose: () => void;
  readonly onTakeBack: (id: SkillId) => void;
  /** The tree now shown. */
  readonly tree: () => Pick<ReturnType<typeof createTree>, "focused" | "focus">;
  readonly signal: AbortSignal;
}

/** The page by keyboard alone: Tab goes round inside it, the arrows walk the tree, and Backspace takes back what Enter bought. */
function listenToKeys({ opener, isOpen, onStep, onClose, onTakeBack, tree, signal }: Keys): void {
  window.addEventListener("keydown", (event) => {
    // A held key opens nothing and buys nothing.
    if (event.repeat && PRESS.has(event.code) && (isOpen() || event.target === opener)) event.preventDefault();
    if (!isOpen() || document.querySelector("dialog[open]")) return;
    if (event.code === "Tab" || event.code === "Escape") {
      event.stopImmediatePropagation();
      event.preventDefault();
      if (event.code === "Tab") onStep(event.shiftKey);
      else if (!event.repeat) onClose();
      return;
    }
    const id = tree().focused();
    if (!id) return;
    const next = neighborOf(id, event.code);
    if (!next && !TAKE_BACK.has(event.code)) return;
    event.preventDefault();
    if (next) tree().focus(next);
    else if (!event.repeat) onTakeBack(id);
  }, { signal, capture: true });
}

export function createSkillPage({ onSpend, onReady, onSkillSound, signal }: Options) {
  const page = element("#skill-page", HTMLElement);
  const morning = element("#morning", HTMLElement);
  const left = element("#skill-left", HTMLElement);
  const focus = createFocus(page);
  const line = createLine();
  const picture = createPicture();
  const dock = createDock();
  const [drawOwnTab, drawPartnerTab] = [createNameTab("#own-skills-tab"), createNameTab("#partner-skills-tab")];
  let state: SkillState | null = null;
  let isOpen = false;
  let isOwn = true;
  let how: string = HOW.mouse;
  let draft = EMPTY_TREE;
  /** The tree sent last and the one it was to replace, until the server tells of another. */
  let sent: { readonly tree: Tree; readonly over: Tree } | null = null;
  let reading: SkillId | null = null;
  let refusal: string | null = null;
  let drawn: readonly unknown[] = [];

  const partnersName = (): string => state?.partner?.name ?? "your partner";
  const notYours = (): string => `Only ${partnersName()} can change this tree.`;
  const read = (id: SkillId | null): void => {
    if (id !== reading) refusal = null;
    reading = id;
  };
  const refuse = (why: string, at: Element | undefined): void => {
    refusal = why;
    if (at) play(at, SHAKE, SHAKE_MS);
    onSkillSound("empty");
  };
  const own = createTree(element("#own-skills", HTMLElement), {
    onRead: read,
    voiced: (words) => words,
    onChoose: (id, seed) => {
      change(id, ({ points }) => (isRank(id) ? withSteps(draft, id, stepsAfter(draft.ranks[id], seed), points) : withKnack(draft, id, points)));
    },
  });
  const partners = createTree(element("#partner-skills", HTMLElement), {
    onRead: read,
    voiced: asTheirs,
    onChoose: (id) => {
      read(id);
      refuse(notYours(), partners.buttonOf(id));
    },
  });

  /** Changes the draft, and only the draft, or says why not. */
  function change(id: SkillId, by: (skills: Skills) => Change): void {
    if (!state?.skills) return;
    read(id);
    const { tree, why } = by(state.skills);
    if (why !== null) {
      refuse(why, own.buttonOf(id));
      return;
    }
    refusal = null;
    onSkillSound(costOf(tree) > costOf(draft) ? "planted" : "pickedUp");
    draft = tree;
  }

  function takeBack(id: SkillId): void {
    if (!isOwn) partners.buttonOf(id)?.click();
    else change(id, ({ points }) => (isRank(id) ? withSteps(draft, id, draft.ranks[id] - 1, points) : draft.knacks.includes(id) ? withKnack(draft, id, points) : { tree: null, why: "There is nothing to take back." }));
  }

  function open({ detail }: MouseEvent): void {
    if (!state?.skills) return;
    // A click made by a key counts no presses of the mouse.
    how = detail === 0 ? HOW.keys : HOW.mouse;
    // A day that began under an open page would lose the draft.
    if (state.self.ready) onReady(false);
    draft = startFrom(state.skills.own, sent);
    [reading, refusal, drawn, isOpen] = [null, null, [], true];
    element("#own-skills-tab", HTMLButtonElement).click();
    // Before it is seen, so that nothing on it moves into place from the last time.
    draw(state, state.skills);
    page.hidden = false;
    element("#skill-page .scroll", HTMLElement).scrollTop = 0;
    focus.take();
    // The dimmed sign behind the page takes no click and no focus. After the focus is taken, which remembers the line.
    morning.inert = true;
  }

  function shut(): void {
    isOpen = false;
    page.hidden = true;
    morning.inert = false;
    focus.giveBack();
  }

  const closing = ({ view, isConnected }: SkillState, skills: Skills) => closingOf(skills.own, draft, { day: view.day, money: view.money, isConnected });

  /** Closes the page, and sends the draft if it changed anything. One that cannot be sent stays open, with the reason in sight. */
  function close(): void {
    if (!state?.skills) return;
    const { isChanged, price, why } = closing(state, state.skills);
    if (why) {
      play(dock.price, SHAKE, SHAKE_MS);
      onSkillSound("empty");
      return;
    }
    if (isChanged && !onSpend(draft)) {
      refuse("The farm did not take this. Try again in a moment.", dock.done);
      return;
    }
    if (isChanged) sent = { tree: draft, over: state.skills.own };
    if (price > 0) onSkillSound("coins");
    shut();
  }

  createTabs("#skill-tabs", (id) => {
    isOwn = id === "own-skills-tab";
    read(null);
  });
  line.button.addEventListener("click", open, { signal });
  dock.done.addEventListener("click", close, { signal });
  dock.undo.addEventListener("click", () => {
    draft = state?.skills?.own ?? draft;
    refusal = null;
    // It goes away with the changes, and must not take the focus along.
    dock.done.focus({ preventScroll: true });
  }, { signal });
  listenToKeys({
    opener: line.button,
    isOpen: () => isOpen,
    tree: () => (isOwn ? own : partners),
    onStep: (backwards) => {
      focus.step(backwards);
    },
    onClose: close,
    onTakeBack: takeBack,
    signal,
  });

  function draw(now: SkillState, skills: Skills): void {
    const { view, self, partner } = now;
    const theirs = seatFarm(view, 1);
    const [tree, seat] = isOwn ? [draft, view] : [skills.partners, theirs];
    const inputs = [skills.own, skills.partners, skills.points, draft, isOwn, reading, refusal, view.day, view.money, now.isConnected, seat.outfit, seat.weapons, partner?.name];
    if (inputs.every((each, index) => each === drawn[index])) return;
    drawn = inputs;
    const other: Slot = self.slot === 0 ? 1 : 0;
    drawOwnTab(JSON.stringify({ slot: self.slot, name: self.name }));
    drawPartnerTab(JSON.stringify({ slot: other, name: capital(partnersName()) }));
    const spare = skills.points - costOf(tree);
    setText(left, isOwn ? leftSays(spare, skills.points) : `${capital(partnersName())}: ${leftSays(spare, skills.points).toLowerCase()}`);
    left.classList.toggle("waiting", spare > 0);
    own.draw(skills.own, draft, (view.weapons.wobbler ?? 0) > 0);
    partners.draw(skills.partners, skills.partners, (theirs.weapons.wobbler ?? 0) > 0);
    picture.draw(isOwn ? self.slot : other, isOwn ? skills.own : skills.partners, tree, isOwn);
    const known = reading && cardOf(reading, tree, seat);
    const card = known ? { ...known, says: isOwn ? known.says : asTheirs(known.says) } : { title: "", says: isOwn ? how : notYours() };
    dock.drawCard(refusal ? { ...card, says: refusal } : card, refusal !== null);
    const end = closing(now, skills);
    setText(dock.price, priceSays(end, view.money, isOwn));
    dock.price.classList.toggle("refused", end.why !== null);
    dock.price.classList.toggle("costs", end.price > 0);
    dock.done.ariaDisabled = String(end.why !== null);
    dock.undo.hidden = !end.isChanged;
  }

  return {
    /** Runs once a frame. */
    update(next: SkillState): void {
      state = next;
      const { skills } = next;
      if (sent && skills && skills.own !== sent.over) sent = null;
      line.draw(skills, next.view);
      if (isOpen && !skills) shut();
      if (isOpen && skills) draw(next, skills);
    },
    /** The farmer to draw on the page, and where, while it is open. */
    portrait: () => (isOpen ? picture.sitting() : null),
  };
}
