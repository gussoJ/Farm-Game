import type { View } from "../../../shared/snapshot";
import { type CropId, NO_CROPS, type Player, type Tool, type Weapon } from "../../../shared/state";
import { inStock } from "../../../shared/structures";
import { ammoFor, isWeapon } from "../../../shared/weapons";
import { BUILD_NAMES, BYPRODUCT_NAMES, CROP_NAMES, WEAPON_NAMES } from "../names";
import { CROP_IDS, nextCrop } from "../recipe";
import { BUILDABLES, isBuildable, nextTool, slotOf, TOOL_SLOTS, toolsIn, type ToolSlot, WEAPONS } from "../toolbelt";
import { icon, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";

interface Options {
  readonly onPick: (tool: Tool) => void;
  readonly onPickSlot: (slot: ToolSlot) => void;
  readonly onPickCrop: (crop: CropId) => void;
}

/** What one key holds right now. */
export interface SlotView {
  /** What is in hand, or what pressing the key would put there. Null if the farm has nothing for it. */
  readonly shown: Tool | null;
  /** The rest behind the same key. The first one comes next. */
  readonly others: readonly Tool[];
}

/** `last` is what was held from this key before switching to another one. */
export function slotView(slot: ToolSlot, held: Tool, last: Tool | null, view: View): SlotView {
  const tools = toolsIn(slot, view);
  const shown = slotOf(held) === slot ? held : nextTool(slot, held, last, view);
  const at = shown ? tools.indexOf(shown) : -1;
  return { shown, others: [...tools.slice(at + 1), ...tools.slice(0, Math.max(0, at))] };
}

/** The byproducts a weapon can shoot. Asks the real rule, so the two cannot disagree. */
export function ammoOf(weapon: Weapon): readonly CropId[] {
  return CROP_IDS.filter((crop) => ammoFor(weapon, { ...NO_CROPS, [crop]: 1 }) > 0);
}

export function ammoName(weapon: Weapon): string {
  const kinds = ammoOf(weapon);
  return kinds.length === 1 && kinds[0] ? BYPRODUCT_NAMES[kinds[0]] : "carrot tops, vines or pumpkin seeds";
}

/** How many uses, shots or pieces are left of something in the weapon or build slot. */
function leftOf(tool: Tool, view: View): number {
  if (isWeapon(tool)) return ammoFor(tool, view.byproducts);
  return isBuildable(tool) ? inStock(view, tool) : 0;
}

export function labelFor(tool: Tool, view: View): string {
  if (isWeapon(tool)) {
    const level = tool === "shooter" ? "" : `, level ${view.weapons[tool]}`;
    return `${WEAPON_NAMES[tool]}${level}. Shoots ${ammoName(tool)}, ${leftOf(tool, view)} left`;
  }
  return isBuildable(tool) ? `${BUILD_NAMES[tool]}, ${leftOf(tool, view)} to place` : "";
}

/** Runs `action` on a click, then gives Space and Enter back to the game instead of pressing this button again. */
export function onGameClick(button: HTMLButtonElement, action: () => void): void {
  button.addEventListener("click", () => {
    action();
    button.blur();
  });
}

function setLabel(button: HTMLButtonElement, label: string): void {
  if (button.ariaLabel !== label) button.ariaLabel = label;
}

function setPressed(button: HTMLButtonElement, pressed: boolean): void {
  if (button.ariaPressed !== String(pressed)) button.ariaPressed = String(pressed);
}

interface Other<T> {
  readonly item: T;
  readonly count: number;
  readonly label: string;
}

/** Small buttons next to a slot, for everything else behind the same key. The one that comes next is on top. */
function createOthers<T extends string>(selector: string, items: readonly T[], pictures: (item: T) => readonly HTMLElement[], onPick: (item: T) => void) {
  const list = element(selector, HTMLElement);
  const buttons = new Map(
    items.map((item) => {
      const button = document.createElement("button");
      const count = document.createElement("span");
      button.append(...pictures(item), count);
      onGameClick(button, () => {
        onPick(item);
      });
      list.append(button);
      return [item, { button, count }];
    }),
  );
  return (others: readonly Other<T>[]): void => {
    if (list.hidden !== (others.length === 0)) list.hidden = others.length === 0;
    for (const [item, { button, count }] of buttons) {
      const at = others.findIndex((other) => other.item === item);
      const other = others[at];
      if (button.hidden !== !other) button.hidden = !other;
      if (!other) continue;
      button.classList.toggle("next", at === 0);
      button.classList.toggle("none", other.count === 0);
      setText(count, String(other.count));
      setLabel(button, other.label);
    }
  };
}

/** A weapon that takes only one kind of ammo wears it as a badge. */
function toolPictures(tool: Tool): readonly HTMLElement[] {
  const [only, ...more] = isWeapon(tool) ? ammoOf(tool) : [];
  if (!only || more.length > 0) return [icon(tool)];
  const badge = icon(`ammo-${only}`);
  badge.className = "badge";
  return [icon(tool), badge];
}

/** Key 3 or 4: one thing large, with how much is left of it, and the others beside it. */
function createToolSlot(slot: "weapon" | "build", tools: readonly Tool[], onEmpty: string, { onPick, onPickSlot }: Options) {
  const button = element(`#tool-${slot}`, HTMLButtonElement);
  const picture = element(`#tool-${slot} .tool`, HTMLImageElement);
  const ammo = element(`#tool-${slot} .ammo`, HTMLElement);
  const count = element(`#tool-${slot} output`, HTMLElement);
  onGameClick(button, () => {
    onPickSlot(slot);
  });
  const drawOthers = createOthers(`#other-${slot}s`, tools, toolPictures, onPick);
  const drawShown = onChange<Tool | null>((tool) => {
    button.disabled = tool === null;
    picture.hidden = tool === null;
    if (tool === null) return;
    picture.src = iconOf(tool);
    ammo.replaceChildren(...(isWeapon(tool) ? ammoOf(tool).map((crop) => icon(`ammo-${crop}`)) : []));
  });
  let last: Tool | null = null;
  return (view: View, held: Tool): void => {
    if (slotOf(held) === slot) last = held;
    const { shown, others } = slotView(slot, held, last, view);
    const left = shown ? leftOf(shown, view) : 0;
    drawShown(shown);
    setPressed(button, shown === held);
    button.classList.toggle("none", shown !== null && left === 0);
    setText(count, shown ? String(left) : "");
    setLabel(button, shown ? labelFor(shown, view) : onEmpty);
    drawOthers(others.map((tool) => ({ item: tool, count: leftOf(tool, view), label: labelFor(tool, view) })));
  };
}

const seedLabel = (crop: CropId, count: number): string => `${CROP_NAMES[crop].one} seeds, ${count} left`;

function createSeedSlot({ onPickSlot, onPickCrop }: Options) {
  const button = element("#tool-seeds", HTMLButtonElement);
  const picture = element("#tool-seeds img", HTMLImageElement);
  const count = element("#tool-seeds output", HTMLElement);
  onGameClick(button, () => {
    onPickSlot("seeds");
  });
  const drawCrop = onChange<CropId>((crop) => (picture.src = iconOf(`seeds-${crop}`)));
  const drawOthers = createOthers("#other-seeds", CROP_IDS, (crop) => [icon(`seeds-${crop}`)], onPickCrop);
  return ({ seeds }: View, held: Tool, crop: CropId): void => {
    drawCrop(crop);
    setPressed(button, held === "seeds");
    button.classList.toggle("none", seeds[crop] === 0);
    setText(count, String(seeds[crop]));
    setLabel(button, seedLabel(crop, seeds[crop]));
    const next = nextCrop(crop, seeds);
    const others = [...new Set([next, ...CROP_IDS])].filter((other) => other !== crop);
    drawOthers(others.map((item) => ({ item, count: seeds[item], label: seedLabel(item, seeds[item]) })));
  };
}

function createCanSlot({ onPickSlot }: Options) {
  const button = element("#tool-can", HTMLButtonElement);
  const count = element("#tool-can output", HTMLElement);
  onGameClick(button, () => {
    onPickSlot("can");
  });
  return ({ water }: Player, held: Tool): void => {
    setPressed(button, held === "can");
    button.classList.toggle("none", water === 0);
    setText(count, String(water));
    setLabel(button, `Watering can, ${water} left`);
  };
}

const NOTHING_TO_BUILD = "Nothing to place yet. Make walls at the workbench, or buy machines in the morning";

/** The four keys. */
export function createHotbar(options: Options) {
  const drawSeeds = createSeedSlot(options);
  const drawCan = createCanSlot(options);
  const drawWeapon = createToolSlot("weapon", WEAPONS, "", options);
  const drawBuild = createToolSlot("build", BUILDABLES, NOTHING_TO_BUILD, options);
  for (const [index, slot] of TOOL_SLOTS.entries()) setText(element(`#tool-${slot} kbd`, HTMLElement), String(index + 1));

  return (view: View, self: Player, held: Tool, crop: CropId): void => {
    drawSeeds(view, held, crop);
    drawCan(self, held);
    drawWeapon(view, held);
    drawBuild(view, held);
  };
}
