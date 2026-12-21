import type { Phase, Player } from "../../../shared/state";
import { isTyping } from "../input";
import { element, setText } from "./elements";
import { onGameClick } from "./hotbar";

const KEY = "KeyN";

/** What the button at the clock says. It is the only place the vote shows. */
export function voteLabel(self: Pick<Player, "ready">, partner: Pick<Player, "name" | "ready"> | undefined): string {
  if (self.ready) return `Waiting for ${partner?.name ?? "your partner"} (N: not yet)`;
  return partner?.ready ? `${partner.name} is ready for night (N)` : "Ready for night (N)";
}

/** A small button under the clock, and the N key: each player says they are ready for night, or takes it back. */
export function createReadyVote(onReady: (ready: boolean) => void, signal: AbortSignal) {
  const button = element("#sky", HTMLElement).appendChild(Object.assign(document.createElement("button"), { id: "ready-vote", type: "button", hidden: true }));
  let isDay = false;
  let isReady = false;
  const toggle = (): void => {
    if (isDay) onReady(!isReady);
  };
  // The HUD is replaced as a whole when the farm is left, so this listener goes with it.
  onGameClick(button, toggle);
  window.addEventListener("keydown", (event) => {
    if (event.code === KEY && !event.repeat && !event.metaKey && !event.ctrlKey && !isTyping(event)) toggle();
  }, { signal });
  return (phase: Phase, self: Pick<Player, "ready">, partner: Pick<Player, "name" | "ready"> | undefined): void => {
    isDay = phase === "day";
    isReady = self.ready;
    button.hidden = !isDay;
    button.classList.toggle("ready", isReady);
    button.classList.toggle("partner-ready", partner?.ready === true);
    setText(button, voteLabel(self, partner));
  };
}
