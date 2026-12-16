import type { View } from "../../../shared/snapshot";
import { type CropId, type Player, type Tool, total } from "../../../shared/state";
import { CROP_IDS, TOOLS } from "../controls";
import { CROP_NAMES } from "../names";
import { icon, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";

interface Options {
  readonly onPick: (tool: Tool) => void;
  readonly onPickCrop: (crop: CropId) => void;
}

/** Runs `action` on a click, then gives Space and Enter back to the game instead of pressing this button again. */
export function onGameClick(button: HTMLButtonElement, action: () => void): void {
  button.addEventListener("click", () => {
    action();
    button.blur();
  });
}

function setPressed(button: HTMLButtonElement, pressed: boolean): void {
  if (button.ariaPressed !== String(pressed)) button.ariaPressed = String(pressed);
}

/** The other two kinds of seed, in the order the 1 key goes through them. */
function createSeedChoice(onPickCrop: Options["onPickCrop"]) {
  const list = element("#other-seeds", HTMLElement);
  const buttons = CROP_IDS.map((crop) => {
    const button = document.createElement("button");
    const count = document.createElement("span");
    button.append(icon(`seeds-${crop}`), count);
    onGameClick(button, () => {
      onPickCrop(crop);
    });
    list.append(button);
    return { crop, button, count };
  });
  return (seeds: View["seeds"], chosen: CropId): void => {
    for (const [index, { crop, button, count }] of buttons.entries()) {
      button.hidden = crop === chosen;
      const turn = (index - CROP_IDS.indexOf(chosen) + CROP_IDS.length) % CROP_IDS.length;
      button.style.order = String(turn);
      button.classList.toggle("none", seeds[crop] === 0);
      setText(count, String(seeds[crop]));
      const label = `${CROP_NAMES[crop].one} seeds, ${seeds[crop]} left`;
      if (button.ariaLabel !== label) button.ariaLabel = label;
    }
  };
}

export function createHotbar({ onPick, onPickCrop }: Options) {
  const tools = TOOLS.map((tool) => ({
    tool,
    button: element(`#tool-${tool}`, HTMLButtonElement),
    count: element(`#tool-${tool} output`, HTMLElement),
  }));
  for (const { tool, button } of tools) {
    onGameClick(button, () => {
      onPick(tool);
    });
  }
  const drawOthers = createSeedChoice(onPickCrop);
  const drawCrop = onChange<CropId>((crop) => {
    element("#tool-seeds img", HTMLImageElement).src = iconOf(`seeds-${crop}`);
    element("#tool-seeds", HTMLButtonElement).ariaLabel = `${CROP_NAMES[crop].one} seeds`;
  });

  return (view: View, self: Player, chosen: Tool, crop: CropId): void => {
    const counts: Readonly<Record<Tool, number>> = { seeds: view.seeds[crop], can: self.water, shooter: total(view.byproducts) };
    for (const { tool, button, count } of tools) {
      setPressed(button, tool === chosen);
      button.classList.toggle("none", counts[tool] === 0);
      setText(count, String(counts[tool]));
    }
    drawCrop(crop);
    drawOthers(view.seeds, crop);
  };
}
