import type { Phase } from "../../../shared/state";
import { DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS } from "../../../shared/tuning";
import { onChange } from "./draw";
import { element, setText } from "./elements";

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

/** The arc over the clock. Colored stretches show how long day, dusk and night last. */
export function createSky() {
  const sky = element("#sky", HTMLElement);
  const clock = element("#clock", HTMLElement);
  const part = (className: string) => clock.appendChild(Object.assign(document.createElement("span"), { className }));
  const [day, phaseName, time] = [part("day"), part("unseen"), part("time")];
  const orb = element("#orb", SVGElement);
  let start = 0;
  for (const { phase, seconds } of CYCLE) {
    const share = seconds / CYCLE_SECONDS;
    const stretch = element(`#sky .${phase}`, SVGElement);
    stretch.setAttribute("stroke-dasharray", `${share} 1`);
    stretch.setAttribute("stroke-dashoffset", String(-start));
    start += share;
  }
  const drawOrb = onChange<string>((place) => {
    orb.setAttribute("transform", `translate(${place})`);
  });
  return (dayNumber: number, phase: Phase, secondsLeft: number): void => {
    const angle = Math.PI * (1 - cycleProgress(phase, secondsLeft));
    drawOrb(`${(120 + Math.cos(angle) * 104).toFixed(1)} ${(84 - Math.sin(angle) * 68).toFixed(1)}`);
    sky.classList.toggle("moonlit", phase === "night");
    // The arc already shows the phase, so its name is only for screen readers.
    setText(day, `Day ${dayNumber}`);
    setText(phaseName, `, ${PHASE_NAMES[phase]} `);
    setText(time, phase === "morning" ? "" : clockText(secondsLeft));
  };
}
