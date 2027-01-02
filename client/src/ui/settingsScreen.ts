import type { Quality, SettingsStore } from "../settings";
import { element, setText } from "./elements";
import { lessonMemory } from "./learned";
import { openScreen } from "./screen";
import { tipMemory } from "./tipMemory";

const QUALITIES: readonly Quality[] = ["low", "medium", "high"];

/** Everything a player can press today. When a new control starts working, add a line. */
const CONTROLS: readonly { readonly keys: readonly string[]; readonly does: string }[] = [
  { keys: ["W", "A", "S", "D"], does: "Move" },
  { keys: ["Mouse"], does: "Aim" },
  { keys: ["Left click"], does: "Use a tool, shoot, build or pick up" },
  { keys: ["Shift"], does: "Run" },
  { keys: ["Space"], does: "Dodge, safe from attacks" },
  { keys: ["E"], does: "Interact. Hold to chop, mend or ring the bell" },
  { keys: ["F"], does: "Show your partner a spot" },
  { keys: ["G"], does: "Throw a mushroom from your pocket" },
  { keys: ["1", "2", "3", "4"], does: "Seeds, water, weapon, build" },
  { keys: ["1", "3", "4"], does: "Press again for the next one" },
  { keys: ["Q"], does: "Switch recipe at the cutting board and the workbench" },
  { keys: ["Tab"], does: "Open the whole order" },
  { keys: ["Esc"], does: "Settings" },
  { keys: ["F3"], does: "Debug numbers" },
];

interface Options {
  readonly settings: SettingsStore;
  /** Called when the screen opens and closes. */
  readonly onToggle: (open: boolean) => void;
  /** Called when the player asks to go back to the title. */
  readonly onLeave: () => void;
}

/** The settings screen, on the title and in the game. */
export function createSettingsScreen({ settings, onToggle, onLeave }: Options) {
  const dialog = element("#settings", HTMLDialogElement);
  const farmCode = element("#this-farm-code", HTMLElement);
  const note = element("#invite-note", HTMLElement);
  let farm: string | null = null;

  const open = () => {
    // Only on opening, so the sign does not change shape while it fades out.
    setText(note, "");
    setText(farmCode, farm ?? "");
    element("#this-farm", HTMLElement).hidden = farm === null;
    element("#still-running", HTMLElement).hidden = farm === null;
    openScreen(dialog);
    onToggle(true);
  };

  element("#open-settings", HTMLButtonElement).addEventListener("click", open);
  dialog.addEventListener("close", () => {
    onToggle(dialog.open);
    // In the game, Space and Enter belong to the farm again, not to the button that opened this.
    if (farm !== null && document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  window.addEventListener("keydown", (event) => {
    if (event.code !== "Escape") return;
    const closing = document.querySelector("dialog[open]") !== null;
    // The browser closes an open screen by itself, but a held key must not open and close it over and over.
    if (closing && !event.repeat) return;
    event.preventDefault();
    if (farm !== null && !closing && !event.repeat) open();
  });
  element("#copy-invite", HTMLButtonElement).addEventListener("click", () => {
    navigator.clipboard.writeText(location.href).then(
      () => {
        setText(note, "Invite link copied");
      },
      () => {
        setText(note, "The link could not be copied. Copy the address bar instead");
      },
    );
  });
  element("#leave-farm", HTMLButtonElement).addEventListener("click", onLeave);

  listControls();
  bindVolume("music", settings);
  bindVolume("effects", settings);
  bindShake(settings);
  bindLessons();
  bindTips();
  bindQuality(settings);
  return {
    /** Tells the screen which farm is open, or null on the title. */
    setFarm: (code: string | null) => (farm = code),
  };
}

function bindVolume(name: "music" | "effects", settings: SettingsStore): void {
  const slider = element(`#${name}`, HTMLInputElement);
  const level = element(`#${name}-level`, HTMLElement);
  slider.addEventListener("input", () => {
    settings.change({ [name]: slider.valueAsNumber });
  });
  settings.watch((now) => {
    const percent = `${Math.round(now[name] * 100)}%`;
    slider.value = String(now[name]);
    slider.ariaValueText = percent;
    slider.style.setProperty("--level", slider.value);
    setText(level, percent);
  });
}

/** Off skips every lesson. On starts them all over. */
function bindLessons(): void {
  const toggle = element("#lessons", HTMLInputElement);
  const state = element("#lessons-state", HTMLElement);
  const memory = lessonMemory();
  const draw = () => {
    toggle.checked = !memory.hasLearnedAll();
    setText(state, toggle.checked ? "On" : "Off");
  };
  toggle.addEventListener("change", () => {
    if (toggle.checked) memory.forget();
    else memory.learnAll();
    draw();
  });
  element("#settings", HTMLDialogElement).addEventListener("toggle", draw);
  draw();
}

/** The morning's tip. Kept with the tips themselves, in this browser, as the lessons are. */
function bindTips(): void {
  const toggle = element("#morning-tips", HTMLInputElement);
  const state = element("#morning-tips-state", HTMLElement);
  const memory = tipMemory();
  const draw = () => {
    toggle.checked = memory.isOn();
    setText(state, toggle.checked ? "On" : "Off");
  };
  toggle.addEventListener("change", () => {
    memory.setOn(toggle.checked);
    draw();
  });
  draw();
}

/** A device that asks for less motion gets no shake, whatever was chosen here; the choice is kept for when it stops asking. */
function bindShake(settings: SettingsStore): void {
  const toggle = element("#shake", HTMLInputElement);
  const state = element("#shake-state", HTMLElement);
  const hint = element("#shake-hint", HTMLElement);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const draw = () => {
    const shakes = settings.get().shake && !calm.matches;
    toggle.checked = shakes;
    toggle.disabled = calm.matches;
    hint.hidden = !calm.matches;
    setText(state, shakes ? "On" : "Off");
  };
  toggle.addEventListener("change", () => {
    settings.change({ shake: toggle.checked });
  });
  calm.addEventListener("change", draw);
  settings.watch(draw);
}

function bindQuality(settings: SettingsStore): void {
  for (const quality of QUALITIES) {
    const choice = element(`#quality-${quality}`, HTMLInputElement);
    choice.addEventListener("change", () => {
      settings.change({ quality });
    });
    settings.watch((now) => {
      choice.checked = now.quality === quality;
    });
  }
}

function listControls(): void {
  const rows = CONTROLS.map(({ keys, does }) => {
    const row = document.createElement("div");
    const pressed = document.createElement("dt");
    const result = document.createElement("dd");
    const caps = keys.map((key) => {
      const cap = document.createElement("kbd");
      cap.textContent = key;
      return cap;
    });
    // Spaces keep the keys apart for screen readers and when the line wraps.
    pressed.append(...caps.flatMap((cap) => [cap, " "]));
    result.textContent = does;
    row.append(pressed, result);
    return row;
  });
  element("#controls", HTMLElement).replaceChildren(...rows);
}
