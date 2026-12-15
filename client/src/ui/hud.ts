import type { View } from "../../../shared/snapshot";
import type { Phase, Player, Tool } from "../../../shared/state";
import { PLAYER_MAX_HP } from "../../../shared/tuning";
import { TOOLS } from "../controls";
import type { Status } from "../net/connection";
import { element, setText } from "./elements";

const PHASE_NAMES: Readonly<Record<Phase, string>> = { morning: "morning", day: "daytime", dusk: "dusk", night: "night" };

export interface HudState {
  readonly status: Status;
  readonly view: View;
  readonly self: Player;
  readonly partner: Player | undefined;
  readonly secondsLeft: number;
  readonly tool: Tool;
  readonly prompt: string;
}

interface Options {
  readonly code: string;
  readonly onReady: (ready: boolean) => void;
  readonly onPick: (tool: Tool) => void;
}

function clockText(seconds: number): string {
  const whole = Math.ceil(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function statusText({ status, partner }: HudState): string {
  switch (status) {
    case "connected":
      return partner ? `${partner.name} is here` : "Waiting for your partner";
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

function partnerText(partner: Player | undefined): string {
  if (!partner) return "";
  return partner.hp === 0 ? `${partner.name} is down! Hold E next to them` : `${partner.name}: ${Math.ceil(partner.hp)} health`;
}

function reportText({ day, report }: View): string {
  if (day === 1) return "Plant carrots and water them. At night, keep the slugs off.";
  const lost = report.eaten + report.trampled;
  return `Yesterday: ${report.harvested} harvested, ${lost} lost. Watered crops grew overnight.`;
}

function readyText({ self, partner }: HudState): string {
  if (!partner) return "The day starts when you are both here.";
  if (self.ready) return `Waiting for ${partner.name}`;
  return partner.ready ? `${partner.name} is ready` : "The day starts when you are both ready.";
}

export function createHud({ code, onReady, onPick }: Options) {
  const part = (id: string) => element(`#${id}`, HTMLElement);
  const readyButton = element("#ready", HTMLButtonElement);
  const toolButtons = TOOLS.map((tool) => ({ tool, button: element(`#tool-${tool}`, HTMLButtonElement) }));
  const health = element("#health", HTMLProgressElement);
  let ready = false;

  part("hud").hidden = false;
  setText(part("farm-code"), code);
  health.max = PLAYER_MAX_HP;
  readyButton.addEventListener("click", () => {
    onReady(!ready);
  });
  for (const { tool, button } of toolButtons) {
    button.addEventListener("click", () => {
      onPick(tool);
      // Keeps Space and Enter for the game instead of pressing this button again.
      button.blur();
    });
  }

  return {
    update(state: HudState): void {
      const { view, self, secondsLeft } = state;
      const morning = view.phase === "morning";
      ready = self.ready;
      setText(part("status"), statusText(state));
      setText(part("clock"), `Day ${view.day}, ${PHASE_NAMES[view.phase]}${morning ? "" : ` ${clockText(secondsLeft)}`}`);
      setText(part("carrots"), `${view.carrots} carrots`);
      setText(part("partner"), partnerText(state.partner));
      setText(part("prompt"), self.hp === 0 ? "You are down. Your partner can help you up" : state.prompt);
      health.value = self.hp;
      const counts: Readonly<Record<Tool, number>> = { seeds: view.seeds, can: self.water, shooter: view.ammo };
      for (const { tool, button } of toolButtons) {
        button.setAttribute("aria-pressed", String(tool === state.tool));
        const count = button.querySelector("output");
        if (count) setText(count, String(counts[tool]));
      }
      part("morning").hidden = !morning;
      if (!morning) return;
      setText(part("morning-title"), `Day ${view.day}`);
      setText(part("report"), reportText(view));
      setText(part("ready-note"), readyText(state));
      setText(readyButton, self.ready ? "Not ready yet" : "Ready");
      readyButton.disabled = !state.partner;
    },
  };
}
