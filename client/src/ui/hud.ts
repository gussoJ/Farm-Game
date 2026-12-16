import type { View } from "../../../shared/snapshot";
import { type CropId, type Phase, type Player, type Tool, total } from "../../../shared/state";
import { DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, PLAYER_MAX_HP } from "../../../shared/tuning";
import { TOOLS } from "../controls";
import type { Status } from "../net/connection";
import type { Prompt } from "../prompts";
import type { Pixel } from "../scene/stage";
import { element, setText } from "./elements";
import { createPartnerArrow } from "./partnerArrow";

/** Share of health below which a bar turns red. */
const LOW_HEALTH = 0.35;
const COPIED_MS = 2000;

export interface HudState {
  readonly status: Status;
  readonly view: View;
  readonly self: Player;
  readonly partner: Player | undefined;
  readonly secondsLeft: number;
  readonly tool: Tool;
  readonly prompt: Prompt | null;
  readonly crop: CropId;
  /** Where the partner is on the screen, in pixels. */
  readonly partnerAt: Pixel | null;
}

interface Options {
  readonly code: string;
  readonly onReady: (ready: boolean) => void;
  readonly onPick: (tool: Tool) => void;
}

const CYCLE: readonly { readonly phase: Phase; readonly seconds: number }[] = [
  { phase: "day", seconds: DAY_SECONDS },
  { phase: "dusk", seconds: DUSK_SECONDS },
  { phase: "night", seconds: NIGHT_SECONDS },
];
const CYCLE_SECONDS = CYCLE.reduce((sum, { seconds }) => sum + seconds, 0);
const PHASE_NAMES: Readonly<Record<Phase, string>> = { morning: "morning", day: "daytime", dusk: "dusk", night: "night" };

/** How far through the whole day and night it is, from 0 to 1. */
export function cycleProgress(phase: Phase, secondsLeft: number): number {
  const at = CYCLE.findIndex((each) => each.phase === phase);
  const current = CYCLE[at];
  if (!current) return 0;
  const before = CYCLE.slice(0, at).reduce((sum, { seconds }) => sum + seconds, 0);
  return (before + current.seconds - Math.min(current.seconds, secondsLeft)) / CYCLE_SECONDS;
}

export function clockText(seconds: number): string {
  const whole = Math.ceil(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function statusText({ status, partner }: HudState): string {
  switch (status) {
    case "connected":
      if (!partner) return "Waiting for your partner";
      return partner.hp === 0 ? `${partner.name} is down! Go and help` : `${partner.name} is here`;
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

function reportText({ day, report }: View): string {
  if (day === 1) return "Plant carrots and water them. When night falls, keep the slugs off.";
  const lost = report.eaten + report.trampled;
  const harvest = report.harvested === 0 ? "No carrots harvested" : `${report.harvested} carrots harvested`;
  return `${harvest} and ${lost === 0 ? "none" : lost} lost yesterday. Everything you watered grew overnight.`;
}

function readyText({ self, partner }: HudState): string {
  if (!partner) return "The day starts when you are both here.";
  if (self.ready) return `Waiting for ${partner.name}`;
  return partner.ready ? `${partner.name} is ready` : "The day starts when you are both ready.";
}

function createBar(selector: string) {
  const bar = element(selector, HTMLElement);
  const level = element(`${selector} span`, HTMLElement);
  let drawn = -1;
  return (hp: number): void => {
    const rounded = Math.ceil(hp);
    if (rounded === drawn) return;
    drawn = rounded;
    const share = rounded / PLAYER_MAX_HP;
    level.style.transform = `scaleX(${share})`;
    bar.classList.toggle("low", share <= LOW_HEALTH);
    if (bar.role === "meter") {
      bar.ariaValueMax = String(PLAYER_MAX_HP);
      bar.ariaValueNow = String(rounded);
    }
  };
}

/** The arc over the clock. Colored stretches show how long day, dusk and night last. */
function createSky() {
  const sky = element("#sky", HTMLElement);
  const orb = sky.querySelector("#orb");
  let start = 0;
  for (const { phase, seconds } of CYCLE) {
    const share = seconds / CYCLE_SECONDS;
    const stretch = sky.querySelector(`.${phase}`);
    stretch?.setAttribute("stroke-dasharray", `${share} 1`);
    stretch?.setAttribute("stroke-dashoffset", String(-start));
    start += share;
  }
  return (phase: Phase, secondsLeft: number): void => {
    const angle = Math.PI * (1 - cycleProgress(phase, secondsLeft));
    orb?.setAttribute("transform", `translate(${(120 + Math.cos(angle) * 104).toFixed(1)} ${(84 - Math.sin(angle) * 68).toFixed(1)})`);
    sky.classList.toggle("moonlit", phase === "night");
  };
}

export function createHud({ code, onReady, onPick }: Options) {
  const part = (id: string) => element(`#${id}`, HTMLElement);
  const parts = {
    status: part("status"),
    clock: part("clock"),
    carrots: part("carrots"),
    prompt: part("prompt"),
    invite: part("invite"),
    partnerBar: part("partner-health"),
    morning: part("morning"),
    title: part("morning-title"),
    report: part("report"),
    note: part("ready-note"),
  };
  const ready = element("#ready", HTMLButtonElement);
  const copy = element("#copy", HTMLButtonElement);
  const tools = TOOLS.map((tool) => ({
    tool,
    button: element(`#tool-${tool}`, HTMLButtonElement),
    count: element(`#tool-${tool} output`, HTMLElement),
  }));
  const drawHealth = createBar("#health");
  const drawPartnerHealth = createBar("#partner-health");
  const drawSky = createSky();
  const drawArrow = createPartnerArrow();
  let isReady = false;

  part("hud").hidden = false;
  setText(part("farm-code"), code);
  ready.addEventListener("click", () => {
    onReady(!isReady);
  });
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
  for (const { tool, button } of tools) {
    button.addEventListener("click", () => {
      onPick(tool);
      // Keeps Space and Enter for the game instead of pressing this button again.
      button.blur();
    });
  }

  return {
    update(state: HudState): void {
      const { view, self, partner, secondsLeft } = state;
      const morning = view.phase === "morning";
      isReady = self.ready;
      setText(parts.status, statusText(state));
      parts.invite.hidden = partner !== undefined;
      parts.partnerBar.hidden = partner === undefined;
      if (partner) drawPartnerHealth(partner.hp);
      drawHealth(self.hp);
      drawArrow(partner, state.partnerAt);
      drawSky(view.phase, secondsLeft);
      setText(parts.clock, `Day ${view.day}, ${PHASE_NAMES[view.phase]}${morning ? "" : `\n${clockText(secondsLeft)}`}`);
      setText(parts.carrots, String(view.crops.carrot));
      setText(parts.prompt, state.prompt ? `${state.prompt.usable ? "E: " : ""}${state.prompt.text}` : "");

      const counts: Readonly<Record<Tool, number>> = {
        seeds: view.seeds[state.crop],
        can: self.water,
        shooter: total(view.byproducts),
      };
      for (const { tool, button, count } of tools) {
        const pressed = String(tool === state.tool);
        if (button.ariaPressed !== pressed) button.ariaPressed = pressed;
        setText(count, String(counts[tool]));
      }

      parts.morning.hidden = !morning;
      if (!morning) return;
      setText(parts.title, `Day ${view.day}`);
      setText(parts.report, reportText(view));
      setText(parts.note, readyText(state));
      setText(ready, self.ready ? "Not ready yet" : "Ready");
      ready.disabled = !partner;
    },
  };
}
