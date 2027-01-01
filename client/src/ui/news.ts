import type { View } from "../../../shared/snapshot";
import type { GameEvent, Slot } from "../../../shared/state";
import { RAISE_SHARE, SACK_MATERIALS } from "../../../shared/tuning";
import { BUILD_NAMES, CROP_NAMES, DROP_ICONS, LAND_NAMES, MATERIAL_NAMES, RARE_NAMES, rareIt, WEAPON_NAMES } from "../names";
import { betterWith } from "./better";
import { capital } from "./bookWords";
import { giftWords, LAND_BRINGS } from "./does";
import { iconOf } from "./draw";
import { element, setText } from "./elements";
import { completesOrder, streakText, tipFor } from "./order";
import { named } from "./orderChoice";
import { vanIsHere } from "../../../shared/economy";

/** How long news stays up, and how long it takes to fade. */
const SHOWN_MS = 5000;
const FADE_MS = 300;

export interface News {
  readonly title: string;
  readonly detail: string;
  /** Worth a celebration. */
  readonly party: boolean;
  /** An icon beside the words: a crate, and what was in it, are known sooner by sight. */
  readonly icon?: string;
}

/** A drop is its finder's alone, so the partner reads whose it is and not how to use it. */
function foundNews(event: Extract<GameEvent, { type: "rareFound" }>, { players }: View, self: Slot): News {
  const { slot, drop } = event;
  const finder = players.find((each) => each.slot === slot)?.name ?? "Your partner";
  if (drop === "ribbonCrate") {
    const isOwn = slot === self;
    return { title: `${finder} found the ${RARE_NAMES[event.thing]}.`, detail: `Only ${finder} can wear ${rareIt(event.thing)}.${isOwn ? ` The mirror on the notice board has ${rareIt(event.thing)}.` : ""}`, party: isOwn, icon: event.thing };
  }
  const { level } = event;
  const thing = WEAPON_NAMES[drop];
  if (slot !== self) return level > 1 ? { title: `${finder} found another ${thing}`, detail: `Theirs is level ${level} now.`, party: false } : { title: `${finder} found the ${thing}!`, detail: `Only ${finder} can swing it.`, party: false };
  if (level > 1) return { title: `${thing}, level ${level}`, detail: capital(`${betterWith(drop, level)}.`), party: true };
  return { title: `You found the ${thing}!`, detail: "It is yours. Press 3 to hold it, and swing it at whatever is close.", party: true };
}

/** The few moments worth stopping a player for. `view` already includes what the event changed. */
export function newsFor(event: GameEvent, view: View, self: Slot): News | null {
  switch (event.type) {
    case "vanArrived": {
      const { paid, tip } = event;
      if (tip > 0) return { title: `Tip: ${tip}`, detail: `The van paid ${paid}, plus ${tip} for a full order on time.`, party: true };
      const detail = paid > 0 ? `It paid ${paid}. The rest is worth less every second.` : "Dishes are worth less every second now.";
      return { title: "The van is here", detail, party: false };
    }
    case "delivered": {
      if (!completesOrder(view, event.dish)) return null;
      const detail = vanIsHere(view) ? "Late, but it still counts." : `A tip of ${tipFor(view)} is waiting when the van comes.`;
      return { title: "Full order!", detail, party: false };
    }
    case "vanLeft": {
      if (event.raised) return { title: "Pay raise!", detail: `Every dish now pays ${Math.round(view.raises * RAISE_SHARE * 100)}% more, for good.`, party: true };
      if (event.orderMet) return { title: "Full order", detail: `${streakText(view)}.`, party: false };
      return { title: "The van left without the full order", detail: "Tomorrow is a new chance. Raises are never lost.", party: false };
    }
    case "crafted": {
      // A weapon is its maker's own, so it is no news to the partner.
      if (event.recipe === "wall" || event.slot !== self) return null;
      const name = WEAPON_NAMES[event.recipe];
      if (event.level > 1) return { title: `${name}, level ${event.level}`, detail: capital(`${betterWith(event.recipe, event.level)}.`), party: false };
      return { title: `You have a ${name}!`, detail: "It is yours. Press 3 to switch weapons.", party: false };
    }
    case "rareDropped":
      if (event.drop === "ribbonCrate") return { title: "A pest left a crate with a pink ribbon!", detail: "Walk over it to open it, or be the nearest to it at dawn.", party: false, icon: DROP_ICONS.ribbonCrate };
      return { title: "A pest dropped something rare!", detail: "Walk over it, or be the nearest to it at dawn.", party: false };
    case "rareFound":
      // What was left until dawn has a line of its own on the morning's sign, right under this one.
      return event.left ? null : foundNews(event, view, self);
    case "goldenSeed":
      return { title: `A golden ${CROP_NAMES[event.crop].one} seed!`, detail: "Plant it like any other. It ripens golden on any soil.", party: false, icon: `seeds-${event.crop}` };
    case "sackBurst":
      return { title: `${SACK_MATERIALS} ${MATERIAL_NAMES[event.material]} from the gold sack!`, detail: "It held what the farm has least of.", party: false, icon: event.material };
    case "boughtLand":
      return { title: `The ${LAND_NAMES[event.land]} is yours!`, detail: LAND_BRINGS[event.land], party: true };
    case "gifted":
      return { title: `${named(view.special?.customer ?? "the customer")} is delighted`, detail: `${event.paid} more, and ${giftWords(event.gift)}.`, party: true };
    case "madeGadget":
      return event.slot === self ? { title: `A ${BUILD_NAMES[event.gadget]} is ready`, detail: "Press 4 to place it.", party: false } : null;
    default:
      return null;
  }
}

export function createNews() {
  const sign = element("#news", HTMLElement);
  const title = element("#news-title", HTMLElement);
  const detail = element("#news-detail", HTMLElement);
  const picture = element("#news img", HTMLImageElement);
  let until = -Infinity;
  return {
    sign,
    show(news: News): void {
      setText(title, news.title);
      setText(detail, news.detail);
      picture.hidden = news.icon === undefined;
      if (news.icon !== undefined) picture.src = iconOf(news.icon);
      sign.classList.toggle("party", news.party);
      until = performance.now() + SHOWN_MS;
    },
    update(): void {
      const left = until - performance.now();
      sign.classList.toggle("shown", left > 0);
      // Emptied once it is out of sight, so it cannot be read later as if it just happened.
      if (left > -FADE_MS) return;
      setText(title, "");
      setText(detail, "");
    },
  };
}
