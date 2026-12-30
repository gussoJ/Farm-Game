import { costOf } from "../../../shared/skills";
import type { View } from "../../../shared/snapshot";
import { respecPrice } from "../../../shared/spending";
import type { GameEvent, Slot } from "../../../shared/state";
import { RAISE_SHARE } from "../../../shared/tuning";
import { BUILD_NAMES, LAND_NAMES, WEAPON_NAMES } from "../names";
import { betterWith } from "./better";
import { capital } from "./bookWords";
import { giftWords, LAND_BRINGS } from "./does";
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

/**
 * What a skill tree that changed between two messages is worth saying. Read off the trees, because a client one release older trips
 * over an event it does not know. Both views are the player's own.
 */
export function skillNews(before: View, after: View, self: Slot): News | null {
  // Players change their trees only in the morning, so any other time it was dawn that emptied one.
  if (before.phase !== "morning") {
    const isEmptied = costOf(before.skills[0]) > 0 && costOf(after.skills[0]) === 0;
    return isEmptied ? { title: "Your skill points are free again", detail: "Skills changed in an update. Spend your points again, at no cost.", party: false } : null;
  }
  const paid = respecPrice(before.skills[1], after.skills[1], before.day);
  if (paid === 0) return null;
  const name = after.players.find(({ slot }) => slot !== self)?.name ?? "Your partner";
  return { title: `${name} rebuilt their skills: ${paid}`, detail: "Taking points back is paid from the farm's money.", party: false };
}

export function createNews() {
  const sign = element("#news", HTMLElement);
  const title = element("#news-title", HTMLElement);
  const detail = element("#news-detail", HTMLElement);
  let until = -Infinity;
  return {
    sign,
    show(news: News): void {
      setText(title, news.title);
      setText(detail, news.detail);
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
