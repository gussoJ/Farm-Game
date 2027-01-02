import type { View } from "../../../shared/snapshot";
import { type CropCounts, type CropId, NO_CROPS, type Player, type Sowable, type Tool, type Weapon } from "../../../shared/state";
import { inStock } from "../../../shared/structures";
import { ammoFor, isWeapon } from "../../../shared/weapons";
import { BUILD_NAMES, BYPRODUCT_NAMES, SEED_NAMES, WEAPON_NAMES } from "../names";
import { CROP_IDS, goldenOf, SOWABLES, stockOf } from "../recipe";
import { BUILDABLES, isBuildable, nextTool, slotOf, TOOL_SLOTS, toolsIn, type ToolSlot, WEAPONS } from "../toolbelt";
import { icon, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";

interface Options {
  readonly onPick: (tool: Tool) => void;
  readonly onPickSlot: (slot: ToolSlot) => void;
  readonly onPickCrop: (crop: Sowable) => void;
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

const neverRunsOut = (weapon: Weapon): boolean => ammoFor(weapon, NO_CROPS) === Infinity;

/** The byproducts a weapon can shoot. Asks the real rule, so the two cannot disagree. */
export function ammoOf(weapon: Weapon): readonly CropId[] {
  return neverRunsOut(weapon) ? [] : CROP_IDS.filter((crop) => ammoFor(weapon, { ...NO_CROPS, [crop]: 1 }) > 0);
}

interface Stock {
  readonly crop: CropId;
  readonly count: number;
}

/**
 * What a weapon can shoot right now. The Seed Shooter gets each kind by itself and never a sum,
 * because it is the very ammo the other weapons live on.
 */
export function ammoIn(weapon: Weapon, byproducts: CropCounts): readonly Stock[] {
  const kinds = ammoOf(weapon).map((crop) => ({ crop, count: byproducts[crop] }));
  const some = kinds.filter(({ count }) => count > 0);
  return some.length > 0 ? some : kinds.slice(0, 1);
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
  if (tool === "shooter") return `${WEAPON_NAMES[tool]}. Never runs out`;
  if (tool === "wobbler") return `${WEAPON_NAMES[tool]}, level ${view.weapons.wobbler ?? 0}. Hits everything close in front`;
  if (isWeapon(tool)) return `${WEAPON_NAMES[tool]}, level ${view.weapons[tool]}. Shoots ${ammoName(tool)}, ${leftOf(tool, view)} left`;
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
  /** Null if a number would mislead. */
  readonly count: number | null;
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
      setText(count, String(other.count ?? ""));
      setLabel(button, other.label);
    }
  };
}

/** A weapon wears its ammo as a badge: one kind, or all of them in a bunch. */
function toolPictures(tool: Tool): readonly HTMLElement[] {
  if (!isWeapon(tool)) return [icon(tool)];
  const badges = ammoOf(tool).map((crop) => Object.assign(icon(`ammo-${crop}`), { className: "badge" }));
  return [icon(tool), ...badges];
}

/** The number on the plate of a weapon or a building. A weapon has one line for each kind of ammo it can shoot. */
function createPlate(slot: "weapon" | "build") {
  const plate = element(`#tool-${slot} output`, HTMLElement);
  const drawAmmo = onChange<string>((json) => {
    const stocks = JSON.parse(json) as readonly Stock[];
    plate.dataset["kinds"] = String(stocks.length);
    plate.replaceChildren(
      ...stocks.map(({ crop, count }) => {
        const line = document.createElement("span");
        line.append(icon(`ammo-${crop}`), String(count));
        return line;
      }),
    );
  });
  return (tool: Tool | null, view: View): void => {
    if (tool && isWeapon(tool)) drawAmmo(JSON.stringify(ammoIn(tool, view.byproducts)));
    else setText(plate, tool ? String(leftOf(tool, view)) : "");
  };
}

/** Key 3 or 4: one thing large, with how much is left of it, and the others beside it. */
function createToolSlot(slot: "weapon" | "build", tools: readonly Tool[], onEmpty: string, { onPick, onPickSlot }: Options) {
  const button = element(`#tool-${slot}`, HTMLButtonElement);
  const picture = element(`#tool-${slot} > img`, HTMLImageElement);
  const drawPlate = createPlate(slot);
  onGameClick(button, () => {
    onPickSlot(slot);
  });
  const drawOthers = createOthers(`#other-${slot}s`, tools, toolPictures, onPick);
  const drawShown = onChange<Tool | null>((tool) => {
    button.disabled = tool === null;
    picture.hidden = tool === null;
    if (tool) picture.src = iconOf(tool);
  });
  // A weapon that never runs out has no stock to count.
  const countOf = (tool: Tool, view: View) => (isWeapon(tool) && neverRunsOut(tool) ? null : leftOf(tool, view));
  let last: Tool | null = null;
  return (view: View, held: Tool): void => {
    if (slotOf(held) === slot) last = held;
    const { shown, others } = slotView(slot, held, last, view);
    drawShown(shown);
    drawPlate(shown, view);
    setPressed(button, shown === held);
    button.classList.toggle("none", shown !== null && leftOf(shown, view) === 0);
    setLabel(button, shown ? labelFor(shown, view) : onEmpty);
    drawOthers(others.map((tool) => ({ item: tool, count: countOf(tool, view), label: labelFor(tool, view) })));
  };
}

/** What a seed packet or the compost says to a pointer and to a screen reader. */
export function seedLabel(crop: Sowable, view: Pick<View, "seeds" | "compost" | "goldenSeeds">): string {
  const count = stockOf(crop, view);
  if (crop === "compost") return `Compost, ${count} baskets`;
  const golden = goldenOf(crop, view);
  return `${SEED_NAMES[crop]} seeds, ${count} left${golden > 0 ? `, ${golden} golden. Golden ones go first` : ""}`;
}
/** The picture of a seed packet, or of a compost basket. */
export const sowablePicture = (crop: Sowable): string => (crop === "compost" ? "compost" : `seeds-${crop}`);
/** How long the choices stay up above key 1 after the last change, in milliseconds. */
const CHOOSING_MS = 1500;

function createSeedSlot({ onPickSlot, onPickCrop }: Options) {
  const button = element("#tool-seeds", HTMLButtonElement);
  const slot = button.parentElement;
  const picture = element("#tool-seeds img", HTMLImageElement);
  const count = element("#tool-seeds output", HTMLElement);
  const golden = element("#tool-seeds .golden", HTMLElement);
  onGameClick(button, () => {
    onPickSlot("seeds");
  });
  let choosingUntil = 0;
  const drawCrop = onChange<Sowable>((crop) => {
    picture.src = iconOf(sowablePicture(crop));
    choosingUntil = performance.now() + CHOOSING_MS;
  });
  const drawOthers = createOthers("#other-seeds", SOWABLES, (crop) => [icon(sowablePicture(crop))], onPickCrop);
  return (view: View, held: Tool, crop: Sowable): void => {
    drawCrop(crop);
    const left = stockOf(crop, view);
    setPressed(button, held === "seeds");
    button.classList.toggle("none", left === 0);
    setText(count, String(left));
    const best = goldenOf(crop, view);
    setText(golden, best > 0 ? String(best) : "");
    setLabel(button, seedLabel(crop, view));
    // While choosing, the rest stand above the key in the order pressing 1 goes through them.
    slot?.classList.toggle("choosing", held === "seeds" && performance.now() < choosingUntil);
    const ahead = SOWABLES.map((_, step) => SOWABLES[(SOWABLES.indexOf(crop) + step + 1) % SOWABLES.length] ?? crop);
    const others = ahead.filter((other) => other !== crop && stockOf(other, view) > 0);
    drawOthers(others.map((item) => ({ item, count: stockOf(item, view), label: seedLabel(item, view) })));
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
  const weapon = element("#tool-weapon", HTMLButtonElement);
  // After a perfect dodge the next shot hits twice as hard, for a moment.
  const drawEmpowered = onChange<boolean>((isEmpowered) => weapon.classList.toggle("empowered", isEmpowered));

  return (view: View, self: Player, held: Tool, crop: Sowable): void => {
    drawEmpowered(self.empowered > 0);
    drawSeeds(view, held, crop);
    drawCan(self, held);
    drawWeapon(view, held);
    drawBuild(view, held);
  };
}
