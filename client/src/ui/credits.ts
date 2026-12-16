import { element } from "./elements";
import { openScreen } from "./screen";

/** The text of the credits is in index.html. */
export function createCredits(): void {
  const dialog = element("#credits", HTMLDialogElement);
  element("#open-credits", HTMLButtonElement).addEventListener("click", () => {
    openScreen(dialog);
  });
}
