import { bodyIn } from "../../../shared/skills";
import type { View } from "../../../shared/snapshot";
import { type BlueprintId, type DishId, type Gadget, type GameEvent, type LandId, type Player, type Point, type Pot, type Recipe, seatFarm, type Slot, type Sowable, STOVES, type Tool } from "../../../shared/state";
import { tileCenter } from "../../../shared/field";
import { PLAYER_MAX_HP, ROLL, STAMINA } from "../../../shared/tuning";
import type { BuildSpot, SpecialChoice } from "../controls";
import type { Status } from "../net/connection";
import type { Skills } from "../net/farmClient";
import type { Prompt } from "../prompts";
import type { Pixel } from "../scene/stage";
import type { ToolSlot } from "../toolbelt";
import { createBench, showsBench } from "./bench";
import { createSpecialChoice } from "./specialChoice";
import { createBoard } from "./board";
import { createDowns, type Downs } from "./downs";
import { onChange, play } from "./draw";
import { element, setText } from "./elements";
import { createHands } from "./hands";
import { createHotbar } from "./hotbar";
import { createHurtEdge } from "./hurtEdge";
import type { MirrorSide } from "./mirror";
import { createMorning } from "./morning";
import { createNews, newsFor } from "./news";
import { createNight } from "./night";
import { createNote, noteFor } from "./note";
import { addNotice, type Notice } from "./notices";
import { createOrderCard } from "./orderCard";
import { type Covered, createPartnerArrow, createSignMap, edgeArrow, type Pointer, pointTo } from "./partnerArrow";
import { createPings } from "./pings";
import { createPromptSign } from "./promptSign";
import { createEKey, createLandHold } from "./landHold";
import { createPocket } from "./pocket";
import { createPurse } from "./purse";
import { goldenOf } from "../recipe";
import { createRecipePicker } from "./recipePicker";
import { purchaseOf, shopNotice } from "./shop";
import { createReadyVote } from "./readyVote";
import { createSky } from "./sky";
import { partnerVoice } from "./showing";
import { createSkillPage } from "./skillPage";
import { createStoveDials } from "./stoveDials";
import { isLow, meterOf, standsReady } from "./health";
import { createStall } from "./stall";
import { createPickCount } from "./picking";
import { createTileLine, tileLine } from "./tileLine";
import { createTeacher, OVER_HEAD, OVER_THING, placeAbove } from "./worldSigns";

/** Share of health below which a bar turns red. */
const COPIED_MS = 2000;
const BLINK_MS = 300;

export interface HudState {
  readonly status: Status;
  readonly view: View;
  /** Predicted: stamina, sprinting, roll and safe are this very frame's. */
  readonly self: Player;
  /** A dodge was just refused for want of stamina: blink the bar, with a dry sound. */
  readonly tired: boolean;
  readonly partner: Player | undefined;
  readonly secondsLeft: number;
  /** Since the last frame. */
  readonly seconds: number;
  /** With cooking times that are right for this very frame. */
  readonly stoves: readonly (Pot | null)[];
  readonly tool: Tool;
  readonly prompt: Prompt | null;
  readonly crop: Sowable;
  /** The tile under the pointer, whatever is in hand. */
  readonly tile: number | null;
  /** The recipe on offer, while standing at the cutting board. */
  readonly recipe: DishId | null;
  /** What the workbench offers, while standing at it. */
  readonly craft: Recipe | null;
  /** The free special still to pick at the workbench. */
  readonly choice: SpecialChoice | null;
  /** What a click would build or pick up, while something to build is in hand. */
  readonly build: BuildSpot | null;
  /** Where the partner is on the screen, in pixels. */
  readonly partnerAt: Pixel | null;
  readonly screenAt: (spot: Point) => Pixel;
  /** Both seats' trees, only in the morning. Null on a server that knows none. */
  readonly skills: Skills | null;
}

/** With everything the morning sign, its shop and the skill page can ask for. */
type Options = Parameters<typeof createMorning>[0] & Parameters<typeof createSkillPage>[0] & {
  readonly code: string;
  readonly onPick: (tool: Tool) => void;
  readonly onPickCrop: (crop: Sowable) => void;
  readonly onPickDish: (dish: DishId) => void;
  /** Presses one of the keys 1 to 4. */
  readonly onPickSlot: (slot: ToolSlot) => void;
  /** Picks what the workbench makes next. */
  readonly onPickRecipe: (recipe: Recipe) => void;
  /** Makes a glue trap or shell wall at the workbench. */
  readonly onMakeGadget: (gadget: Gadget) => void;
  /** Looks at one of the two specials at the workbench, and takes the one looked at. */
  readonly onPickSpecial: (special: BlueprintId) => void;
  readonly onTakeSpecial: () => void;
  /** Buys land, once E has been held at its sign. */
  readonly onBuyLand: (land: LandId) => void;
  /** Hears what is tried on and chosen at the notice board's mirror. */
  readonly atMirror: MirrorSide;
  /** Aborted when the player leaves the farm. */
  readonly signal: AbortSignal;
};

/** This player is down and nobody is up to help, so the night is over. */
const isLastDown = ({ self, partner }: HudState): boolean => self.hp === 0 && !(partner && partner.hp > 0);

function statusText(state: HudState, downs: Downs): string {
  const { status, partner } = state;
  switch (status) {
    case "connected":
      if (!partner) return "Waiting for your partner";
      return partner.hp === 0 ? downs.toPartner(partner, isLastDown(state)) : `${partner.name} is here`;
    case "idle":
      return "Paused while you were away. Press any key to come back";
    case "replaced":
      return "This farm is open in another tab or window. Reload to play here";
    case "full":
      return "Someone took your seat. You will get back in when one frees up";
    case "missing":
      return "This farm could not be found";
    case "connecting":
      return "Connection lost. Trying again";
  }
}

function createBar(selector: string) {
  const bar = element(selector, HTMLElement);
  const level = element(`${selector} span`, HTMLElement);
  const draw = onChange<string>((json) => {
    const [hp, most] = JSON.parse(json) as [number, number];
    const { long, full } = meterOf(hp, most, PLAYER_MAX_HP);
    bar.style.setProperty("--long", String(long));
    level.style.transform = `scaleX(${full})`;
    bar.classList.toggle("low", isLow(hp, most));
    bar.ariaValueMax = String(most);
    bar.ariaValueNow = String(hp);
  });
  /** Someone's health, and the most their body can have. */
  return (hp: number, most: number): void => {
    draw(JSON.stringify([Math.ceil(hp), most]));
  };
}

function createInvite(code: string): void {
  const copy = element("#copy", HTMLButtonElement);
  setText(element("#farm-code", HTMLElement), code);
  copy.addEventListener("click", () => {
    navigator.clipboard.writeText(location.href).then(
      () => {
        setText(copy, "Copied");
      },
      () => {
        setText(copy, "Copy the address bar instead");
      },
    );
    setTimeout(() => {
      setText(copy, "Copy invite link");
    }, COPIED_MS);
  });
}

/** The partner's sign in the corner, or the way to invite one. */
function createPartnerSign(code: string, downs: Downs) {
  const sign = element("#farm", HTMLElement);
  const status = element("#status", HTMLElement);
  const invite = element("#invite", HTMLElement);
  const bar = element("#partner-health", HTMLElement);
  const drawHealth = createBar("#partner-health");
  const drawArrow = createPartnerArrow();
  // In the morning the day cannot start alone, so the invitation stands right next to the Ready button.
  const placeInvite = onChange<boolean>((isMorning) => {
    (isMorning ? element("#invite-spot", HTMLElement) : sign).append(invite);
    element("#copy", HTMLButtonElement).classList.toggle("primary", isMorning);
  });
  createInvite(code);
  /** `pointer` is null while the partner can be seen. */
  return (state: HudState, pointer: Pointer | null): void => {
    const { partner } = state;
    // The view holds this player's own things; with the seats changed over it is the partner's.
    const { hp: most } = bodyIn(seatFarm(state.view, 1));
    setText(status, statusText(state, downs));
    sign.dataset["voice"] = partner ? partnerVoice(partner, most) : "calm";
    placeInvite(state.view.phase === "morning");
    invite.hidden = partner !== undefined;
    bar.hidden = partner === undefined;
    if (partner) drawHealth(partner.hp, most);
    drawArrow(partner, pointer);
  };
}

/** The bottom of the screen holds whatever the hands can use right now: tools, the food being carried, the recipes or the workbench. */
function createTray({ onPick, onPickSlot, onPickCrop, onPickDish, onPickRecipe, onMakeGadget, onPickSpecial, onTakeSpecial }: Options) {
  const tray = element("#tray", HTMLElement);
  const drawTools = createHotbar({ onPick, onPickSlot, onPickCrop });
  const drawHands = createHands();
  const drawRecipes = createRecipePicker(onPickDish);
  const drawBench = createBench(onPickRecipe, onMakeGadget);
  const drawChoice = createSpecialChoice(onPickSpecial, onTakeSpecial);
  const drawFace = onChange<string>((face) => {
    for (const child of tray.children) if (child instanceof HTMLElement) child.hidden = child.dataset["face"] !== face;
  });
  return ({ view, self, tool, crop, recipe, craft, choice }: HudState): void => {
    if (self.carrying) {
      drawFace("hands");
      drawHands(self.carrying);
    } else if (recipe) {
      drawFace("recipes");
      // The suggestion moves on as soon as chopping starts, but the board still holds this dish.
      drawRecipes(view, self.chopping?.dish ?? recipe);
    } else if (choice) {
      drawFace("choice");
      drawChoice(choice);
    } else if (showsBench(view.phase, craft)) {
      drawFace("bench");
      drawBench(view, craft);
    } else {
      drawFace("tools");
      drawTools(view, self, tool, crop);
    }
  };
}

/** What E and the mouse do here, next to the thing they do it to. Returns true while it says something. */
function createSigns() {
  const signs = element("#signs", HTMLElement);
  const drawPrompt = createPromptSign();
  const drawNote = createNote();
  return (state: HudState): boolean => {
    const { view, self, tool, build, prompt, craft, screenAt } = state;
    const note = noteFor(view, self, tool, build, craft);
    drawPrompt(prompt);
    drawNote(note, prompt !== null);
    if (!prompt && !note) return false;
    const at = prompt?.at ?? self;
    placeAbove(signs, screenAt(at), prompt?.at ? OVER_THING : OVER_HEAD);
    return true;
  };
}

/** A thin line under the health while running or dodging has used some up. It blinks when a dodge was wanted but is too dear. */
function createStamina(signal: AbortSignal) {
  const line = element("#stamina", HTMLElement);
  const level = element("#stamina span", HTMLElement);
  let stamina: number = STAMINA.max;
  window.addEventListener("keydown", (event) => {
    if (event.code !== "Space" || event.repeat || stamina >= ROLL.cost || element("#hud", HTMLElement).dataset["phase"] === "morning") return;
    play(line, [{ opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }], BLINK_MS);
    line.classList.add("blink");
    setTimeout(() => { line.classList.remove("blink"); }, BLINK_MS);
  }, { signal });
  const drawLong = onChange<number>((long) => { line.style.setProperty("--long", String(long)); });
  const draw = onChange<string>((share) => (level.style.transform = `scaleX(${share})`));
  return (self: Player, most: number): void => {
    ({ stamina } = self);
    line.classList.toggle("shown", self.hp > 0 && stamina < most);
    const { long, full } = meterOf(stamina, most, STAMINA.max);
    drawLong(long);
    draw(full.toFixed(3));
  };
}

/** The player's own body, and the tray. */
function createBottom(options: Options) {
  const drawHealth = createBar("#health");
  const drawStamina = createStamina(options.signal);
  const drawPocket = createPocket();
  const drawTray = createTray(options);
  const hud = element("#hud", HTMLElement);
  const health = element("#health", HTMLElement);
  const drawLong = onChange<number>((long) => { element("#body", HTMLElement).style.setProperty("--life", String(long)); });
  return (state: HudState): void => {
    const most = bodyIn(state.view);
    drawHealth(state.self.hp, most.hp);
    drawLong(meterOf(state.self.hp, most.hp, PLAYER_MAX_HP).long);
    health.classList.toggle("stand", standsReady(state.view, state.self.slot));
    hud.classList.toggle("hurting", isLow(state.self.hp, most.hp));
    drawStamina(state.self, most.stamina);
    drawPocket(state.view.pocket);
    drawTray(state);
  };
}

/** Finds out what can be seen on the farm, and where to put an arrow to what cannot. */
function createLookout() {
  const signs = createSignMap(", #stoves.shown");
  /** Without the dials themselves, or they would hide the stoves and so never go away. */
  const signsBesideDials = createSignMap();
  /** What an urgent arrow at the very edge has to keep clear of, other arrows too. It needs no whole bands kept free. */
  const signsAtEdge = createSignMap(", #stoves.shown, #night-note.shown, #bottom, #partner-arrow, .ping");
  const arrowTo = (at: Pixel, around: readonly Covered[]) => pointTo(at, window.innerWidth, window.innerHeight, around);
  return {
    signs,
    /** Null for a place in plain view. An urgent arrow stays at the window's edge. */
    arrowTo: (at: Pixel, isUrgent = false) => {
      const arrow = arrowTo(at, signs());
      return arrow && isUrgent ? edgeArrow(at, window.innerWidth, window.innerHeight, signsAtEdge().filter(({ reserved }) => !reserved)) : arrow;
    },
    seesStoves: (stoves: readonly number[], screenAt: HudState["screenAt"]) =>
      stoves.every((stove) => STOVES[stove] !== undefined && arrowTo(screenAt(STOVES[stove]), signsBesideDials()) === null),
  };
}

export function createHud(options: Options) {
  const hud = element("#hud", HTMLElement);
  const lookout = createLookout();
  const downs = createDowns();
  const drawPartner = createPartnerSign(options.code, downs);
  const drawSky = createSky();
  const drawVote = createReadyVote(options.onReady, options.signal);
  const drawNight = createNight();
  const drawOrder = createOrderCard();
  const drawBottom = createBottom(options);
  const stoves = createStoveDials();
  const purse = createPurse();
  const teacher = createTeacher();
  const drawSigns = createSigns();
  const drawTileLine = createTileLine();
  const pickCount = createPickCount();
  const pings = createPings();
  const showHurt = createHurtEdge();
  const news = createNews();
  const morning = createMorning(options);
  const drawStall = createStall(morning.shop, options.signal);
  const board = createBoard(options.signal, options.atMirror);
  const skillPage = createSkillPage(options);
  const holdLand = createLandHold(options.onBuyLand);
  const isEDown = createEKey(options.signal);
  const drawPhase = onChange<string>((phase) => (hud.dataset["phase"] = phase));
  hud.hidden = false;
  let isTabbed = false;
  // News goes away by itself, so it is kept here for the notice board. A new farm starts with none.
  let notices: readonly Notice[] = [];
  // The day whose news of the shop is pinned up already.
  let shopToldOn = 0;
  // Tab opens the whole order. In the morning it moves between buttons as usual.
  window.addEventListener("keydown", (event) => {
    if (event.code !== "Tab" || hud.dataset["phase"] === "morning" || document.querySelector("dialog[open]")) return;
    event.preventDefault();
    if (!event.repeat) isTabbed = !isTabbed;
  }, { signal: options.signal });

  return {
    /** Shows something that just happened. `view` already includes it. */
    react(event: GameEvent, view: View, self: Slot): void {
      if (event.type === "burnt") stoves.burn(event.stove);
      if (event.type === "pinged") pings.add(event, view, self);
      showHurt(event, view, self);
      const purchase = purchaseOf(event);
      if (purchase) morning.bought(purchase, view.players);
      teacher.react(event, self);
      downs.react(event, view);
      morning.react(event, self);
      pickCount.react(event, self);
      const item = newsFor(event, view, self);
      if (!item) return;
      news.show(item);
      notices = addNotice(notices, { title: item.title, detail: item.detail, day: view.day, phase: view.phase });
      if (item.party) purse.shower(news.sign);
    },

    /** Notes what a new message changed that comes in no event. Both views are the player's own. */
    compare(before: View, after: View, self: Slot): void {
      morning.compare(before, after, self);
    },

    /** Runs once a frame. Everything below touches the page only where a value changed. */
    update(state: HudState): void {
      const { view, self, partner, secondsLeft, screenAt } = state;
      const isMorning = view.phase === "morning";
      const pointAt = (spot: Point, isUrgent?: boolean) => (isMorning ? null : lookout.arrowTo(screenAt(spot), isUrgent));
      drawPhase(view.phase);
      if (view.day !== shopToldOn) {
        shopToldOn = view.day;
        const fresh = shopNotice(view);
        if (fresh) notices = addNotice(notices, fresh);
      }
      const pingedBy = pings.update(view, screenAt, lookout.signs());
      const partnerHasMarker = partner !== undefined && pingedBy.includes(partner.slot);
      drawPartner(state, isMorning || !state.partnerAt || partnerHasMarker ? null : lookout.arrowTo(state.partnerAt));
      drawSky(view.day, view.phase, secondsLeft);
      drawVote(view.phase, self, partner);
      drawNight(view, self, partner, pointAt, screenAt);
      stoves.update(state.stoves, (which) => lookout.seesStoves(which, screenAt), view.phase);
      news.update();
      purse.update(view, state.seconds, self);
      // The order stays as icons and counts. Its words are under the pointer, on Tab, and on the notice board.
      drawOrder(view, secondsLeft, isTabbed);
      // The same key closes the shop, so the sign says so while it is open.
      const isShopping = drawStall(view, self);
      const instead = self.hp === 0 ? downs.toSelf(self, isLastDown(state)) : isShopping ? "Close the shop" : null;
      const prompt = instead !== null && state.prompt ? { ...state.prompt, text: instead } : holdLand(state.prompt, isEDown(), performance.now() / 1000);
      const isBusy = drawSigns({ ...state, prompt });
      const { tile } = state;
      // By day any tile tells its soil under the pointer; at night only while sowing, so a fight stays clear.
      const isSowing = state.tool === "seeds";
      const shown = tile !== null && self.hp > 0 && (isSowing || view.phase === "day") ? tile : null;
      const isPicking = pickCount.update(screenAt);
      drawTileLine(shown === null ? null : tileLine(view.tiles, shown, isSowing ? state.crop : null, goldenOf(state.crop, view) > 0), shown === null ? null : screenAt(tileCenter(shown)), shown, isSowing);
      // A lesson waits while the pick count floats over the player, or one covers the other.
      teacher.update({ view, self, tool: state.tool, screenAt, isBusy: isBusy || isPicking }, self.sprinting && (self.input.x !== 0 || self.input.z !== 0));
      drawBottom(state);
      morning.update(view, self, partner);
      board.update(view, self, secondsLeft, notices);
      skillPage.update({ view, self, partner, skills: state.skills, isConnected: state.status === "connected" });
    },

    /** The farmer to draw on the skill page, and where, while it is open. */
    portrait: skillPage.portrait,

    /** The mirror's glass to draw this player's farmer in, while they stand before it. */
    glass: board.glass,
  };
}
