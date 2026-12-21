import { isShopOpen } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import { distance, type Player } from "../../../shared/state";
import { KITCHEN, KITCHEN_REACH } from "../../../shared/tuning";
import { isTyping } from "../input";
import { element } from "./elements";
import type { createShop } from "./shop";

/** By day and at dusk, with empty hands at the crate, E opens the shop there. Mornings have it on the morning sign. */
export function canShopAt(view: View, self: Player): boolean {
  return view.phase !== "morning" && isShopOpen(view.phase) && self.hp > 0 && !self.carrying && distance(self, KITCHEN.crate) <= KITCHEN_REACH;
}

/**
 * The morning shop, lent to a light panel by the crate. The farm goes on around it.
 * E opens and closes it; Esc, the close button or walking away close it.
 */
export function createStall(shop: ReturnType<typeof createShop>, signal: AbortSignal) {
  const stall = element("#stall", HTMLElement);
  const shelf = element("#shop", HTMLElement);
  const home = shelf.parentElement;
  let canShop = false;
  let isOpen = false;
  window.addEventListener("keydown", (event) => {
    // Tab moves between the shop's buttons here, so the HUD must not take it to fold the order.
    if (event.code === "Tab" && isOpen) event.stopImmediatePropagation();
    if (event.repeat || isTyping(event) || document.querySelector("dialog[open]")) return;
    if (event.code === "KeyE" && (canShop || isOpen)) isOpen = !isOpen;
    if (event.code !== "Escape" || !isOpen) return;
    // Esc closes the shop first, and only a second one opens the settings.
    event.stopImmediatePropagation();
    event.preventDefault();
    isOpen = false;
  }, { signal, capture: true });
  element("#stall-close", HTMLButtonElement).addEventListener("click", () => {
    isOpen = false;
  }, { signal });
  // After a mouse click Space must dodge, not buy again. A button reached with Tab keeps the focus.
  stall.addEventListener("click", (event) => {
    if (event.detail > 0 && document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, { signal });

  /** Returns true while the shop is open at the crate. */
  return (view: View, self: Player): boolean => {
    canShop = canShopAt(view, self);
    if (!canShop) isOpen = false;
    const parent = isOpen ? stall : home;
    if (parent && shelf.parentElement !== parent) parent.append(shelf);
    if (stall.hidden === isOpen) stall.hidden = !isOpen;
    if (isOpen) shop.update(view);
    return isOpen;
  };
}
