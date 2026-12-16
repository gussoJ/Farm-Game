import { element } from "./elements";

/** The credits live in index.html. Closing, Escape and returning focus are built into the dialog element. */
export function createCredits(): void {
  const dialog = element("#credits", HTMLDialogElement);
  element("#open-credits", HTMLButtonElement).addEventListener("click", () => {
    dialog.showModal();
  });
}
