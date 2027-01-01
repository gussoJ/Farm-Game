import { element } from "./elements";

/** The place of the tab an arrow key goes to, round the end if need be. Those not shown are passed over. */
export function nextTab(tabs: readonly { readonly hidden: boolean | string }[], from: number, step: 1 | -1): number {
  const along = tabs.map((_, index) => (from + step * (index + 1) + tabs.length * 2) % tabs.length);
  return along.find((place) => !tabs[place]?.hidden) ?? from;
}

/** A row of tabs: a click or an arrow key chooses one, and only its panel shows. `onChoose` hears the chosen tab's id, the first one at once. */
export function createTabs(selector: string, onChoose: (id: string) => void): void {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>(`${selector} [role=tab]`)];
  const choose = (chosen: HTMLButtonElement) => {
    for (const tab of tabs) {
      const isChosen = tab === chosen;
      tab.ariaSelected = String(isChosen);
      tab.tabIndex = isChosen ? 0 : -1;
      element(`#${tab.getAttribute("aria-controls") ?? ""}`, HTMLElement).hidden = !isChosen;
    }
    onChoose(chosen.id);
  };
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener("click", () => {
      choose(tab);
    });
    tab.addEventListener("keydown", (event) => {
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const next = step && tabs[nextTab(tabs, index, step)];
      if (!next) return;
      choose(next);
      next.focus();
    });
  }
  if (tabs[0]) onChoose(tabs[0].id);
}
