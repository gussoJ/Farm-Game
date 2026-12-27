import { element } from "./elements";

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
      const next = tabs[(index + step + tabs.length) % tabs.length];
      if (!step || !next) return;
      choose(next);
      next.focus();
    });
  }
  if (tabs[0]) onChoose(tabs[0].id);
}
