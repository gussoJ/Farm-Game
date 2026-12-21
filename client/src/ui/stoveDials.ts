import { stoveStage, type StoveStage } from "../../../shared/kitchen";
import { type DishId, type Phase, type Pot, STOVES } from "../../../shared/state";
import { COOK_SECONDS, DONE_SECONDS, KITCHEN, WARNING_SECONDS } from "../../../shared/tuning";
import { DISH_NAMES } from "../names";
import { copyOf, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";

/** How long a burnt dish keeps smoking on its dial. */
const SMOKE_MS = 8000;
const SAFE_SECONDS = DONE_SECONDS + WARNING_SECONDS;

export interface Dial {
  readonly stage: StoveStage | "empty";
  /** From 0 to 1. Fills while cooking, then empties toward the moment the dish burns. */
  readonly ring: number;
  readonly label: string;
}

export function dialFor(pot: Pot | null, justBurnt: boolean): Dial {
  if (!pot) return justBurnt ? { stage: "burnt", ring: 0, label: "Burnt" } : { stage: "empty", ring: 0, label: "Free" };
  const stage = stoveStage(pot.seconds);
  const beforeItBurns = (COOK_SECONDS + SAFE_SECONDS - pot.seconds) / SAFE_SECONDS;
  switch (stage) {
    case "cooking":
      return { stage, ring: pot.seconds / COOK_SECONDS, label: `${Math.ceil(COOK_SECONDS - pot.seconds)} s` };
    case "done":
      return { stage, ring: beforeItBurns, label: "Done" };
    case "warning":
      return { stage, ring: beforeItBurns, label: "Take it off!" };
    case "burnt":
      return { stage, ring: 0, label: "Burnt" };
  }
}

/** For anything on a stove that cannot be seen. A stove in plain view has its own ring over the pot. */
export function showDials(dials: readonly Dial[], inPlainView: boolean): boolean {
  return !inPlainView && dials.some(({ stage }) => stage !== "empty");
}

/** Stoves that stand together, by number: the kitchen's two, then the barn's one. Each group's dials come and go together. */
const GROUPS: readonly (readonly number[])[] = [KITCHEN.stoves.map((_, index) => index), [KITCHEN.stoves.length]];

/** Which groups show their dials. `sees` says whether a group's stoves are in plain view. */
export function shownGroups(dials: readonly (Dial | undefined)[], sees: (stoves: readonly number[]) => boolean): readonly boolean[] {
  return GROUPS.map((group) => showDials(group.flatMap((stove) => dials[stove] ?? []), sees(group)));
}

/** What to say out loud about every dish that is burning or burnt. */
export function alarmFor(stoves: readonly { readonly dish: DishId | null; readonly dial: Dial }[]): string {
  return stoves
    .flatMap(({ dish, dial: { stage } }) => {
      if (!dish || (stage !== "warning" && stage !== "burnt")) return [];
      return `${DISH_NAMES[dish]} ${stage === "burnt" ? "burnt" : "is about to burn"}.`;
    })
    .join(" ");
}

/** The words behind a dial, for its hover card. */
export function cardFor(dish: DishId | null, { stage, label }: Dial): string {
  const name = dish ? DISH_NAMES[dish] : "The dish";
  switch (stage) {
    case "empty":
      return "This stove is free";
    case "cooking":
      return `${name} is cooking, done in ${label}`;
    case "done":
      return `${name} is done. Take it off before it burns`;
    case "warning":
      return `${name} is about to burn. Take it off now`;
    case "burnt":
      return `${name} burnt. The stove is free again`;
  }
}

function createDial(list: HTMLElement, where: string) {
  const dial = copyOf("#stove-dial");
  const dish = element("img", HTMLImageElement, dial);
  const label = element(".label", HTMLElement, dial);
  const level = element(".level", SVGElement, dial);
  setText(element(".where", HTMLElement, dial), where);
  list.append(dial);
  const drawDish = onChange<DishId>((id) => Object.assign(dish, { src: iconOf(id), alt: DISH_NAMES[id] }));
  const drawRing = onChange<string>((ring) => {
    level.setAttribute("stroke-dasharray", `${ring} 1`);
  });
  const drawStage = onChange<string>((stage) => (dial.dataset["stage"] = stage));
  const drawCard = onChange<string>((words) => (dial.dataset["card"] = words));
  return {
    item: dial,
    draw(id: DishId | null, shown: Dial): void {
      if (id) drawDish(id);
      drawStage(shown.stage);
      drawRing(shown.ring.toFixed(3));
      setText(label, shown.label);
      drawCard(cardFor(id, shown));
    },
  };
}

export function createStoveDials() {
  const list = element("#stoves", HTMLElement);
  const alarm = element("#alarm", HTMLElement);
  const stoves = STOVES.map((_, index) => ({ ...createDial(list, index < KITCHEN.stoves.length ? "" : "Barn"), dish: null as DishId | null, smokesUntil: 0 }));

  return {
    /** The server empties the stove in the same message that says the dish burnt, so the smoke is remembered here. */
    burn(index: number): void {
      const stove = stoves[index];
      if (stove) stove.smokesUntil = performance.now() + SMOKE_MS;
    },
    /** `sees` says whether the stoves with these numbers are all in plain view. */
    update(pots: readonly (Pot | null)[], sees: (stoves: readonly number[]) => boolean, phase: Phase): void {
      const now = performance.now();
      const dials = stoves.map((stove, index) => {
        const pot = pots[index] ?? null;
        stove.dish = pot?.dish ?? stove.dish;
        if (pot) stove.smokesUntil = 0;
        const dial = dialFor(pot, now < stove.smokesUntil);
        stove.draw(stove.dish, dial);
        return dial;
      });
      const shown = phase === "day" ? shownGroups(dials, sees) : [];
      const any = shown.some(Boolean);
      list.classList.toggle("shown", any);
      setText(alarm, alarmFor(stoves.flatMap(({ dish }, index) => (dials[index] ? [{ dish, dial: dials[index] }] : []))));
      // With none left to show, the last ones stay while the row fades away.
      if (!any) return;
      for (const [at, group] of GROUPS.entries()) for (const stove of group) stoves[stove]?.item.toggleAttribute("hidden", shown[at] !== true);
    },
  };
}
