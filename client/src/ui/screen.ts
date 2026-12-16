/**
 * Opens a full sign such as the settings, scrolled to its top. The dialog element itself keeps focus inside,
 * closes on Escape and the Done button, and gives focus back to whatever had it.
 */
export function openScreen(dialog: HTMLDialogElement): void {
  dialog.showModal();
  const contents = dialog.querySelector(".scroll");
  if (contents) contents.scrollTop = 0;
}
