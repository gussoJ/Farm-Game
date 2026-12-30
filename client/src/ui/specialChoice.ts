import type { BlueprintId } from "../../../shared/state";
import type { SpecialChoice } from "../controls";
import { BLUEPRINT_NAMES, RECIPE_NAMES } from "../names";
import { BLUEPRINT_DOES } from "./does";
import { copyOf, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";
import { onGameClick } from "./hotbar";

export interface ChoiceSign {
  readonly title: string;
  /** The weapon's own picture, beside the title. */
  readonly picture: string;
  readonly cards: readonly { readonly id: BlueprintId; readonly name: string; readonly does: string; readonly picture: string; readonly picked: boolean }[];
  /** What the button says: it names the one it takes. */
  readonly take: string;
  readonly canTake: boolean;
  /** What Q does now. */
  readonly hint: string;
}

/** Everything the sign for a free special says. */
export function choiceSign({ weapon, options, picked }: SpecialChoice): ChoiceSign {
  return {
    title: `Pick a special for the ${RECIPE_NAMES[weapon]}`,
    picture: iconOf(weapon),
    cards: options.map((id) => ({ id, name: BLUEPRINT_NAMES[id], does: BLUEPRINT_DOES[id], picture: iconOf(`blueprint-${id}`), picked: id === picked })),
    take: picked ? `Take ${BLUEPRINT_NAMES[picked]}` : "Take one",
    canTake: picked !== null,
    hint: picked ? "Look at the other" : "Look at one",
  };
}

/** One of the two cards: its picture, its name and one line. A click only looks at it. */
function createCard(id: BlueprintId, onPick: (special: BlueprintId) => void) {
  const card = copyOf("#special-card");
  const button = element("button", HTMLButtonElement, card);
  onGameClick(button, () => {
    onPick(id);
  });
  return { card, button };
}

/**
 * Two cards side by side, and one button under them. A card is only looked at, by a click or by Q; the button, or E, takes it.
 * There is nothing to close: walking away puts it down, and it is back at the next visit.
 */
export function createSpecialChoice(onPick: (special: BlueprintId) => void, onTake: () => void) {
  const sign = element("#special-choice", HTMLElement);
  const list = element("#choice-cards", HTMLElement);
  const take = element("#choice-take", HTMLButtonElement);
  let buttons: readonly HTMLButtonElement[] = [];
  onGameClick(take, onTake);
  // The cards are kept while one weapon is chosen for, so the one looked at can lift, not jump.
  const deal = onChange<string>((ids) => {
    const cards = (ids.split(",") as BlueprintId[]).map((id) => createCard(id, onPick));
    buttons = cards.map(({ button }) => button);
    list.replaceChildren(...cards.map(({ card }) => card));
  });
  const draw = onChange<string>((json) => {
    const { title, picture, cards, take: words, canTake, hint } = JSON.parse(json) as ChoiceSign;
    setText(element("#choice-title span", HTMLElement), title);
    element("#choice-title img", HTMLImageElement).src = picture;
    setText(element("#choice-hint", HTMLElement), hint);
    setText(element("span", HTMLElement, take), words);
    take.disabled = !canTake;
    sign.classList.toggle("looking", canTake);
    cards.forEach(({ name, does, picture: blueprint, picked }, index) => {
      const button = buttons[index];
      if (!button) return;
      element("img", HTMLImageElement, button).src = blueprint;
      setText(element(".special-name", HTMLElement, button), name);
      setText(element(".special-does", HTMLElement, button), does);
      button.ariaPressed = String(picked);
    });
  });
  return (choice: SpecialChoice): void => {
    deal(choice.options.join(","));
    draw(JSON.stringify(choiceSign(choice)));
  };
}
