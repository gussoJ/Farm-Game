/** Finds a required element, or fails loudly if index.html and the code have drifted apart. */
export function element<T extends Element>(selector: string, type: new () => T, within: ParentNode = document): T {
  const found = within.querySelector(selector);
  if (!(found instanceof type)) throw new Error(`index.html is missing ${selector}`);
  return found;
}

/** Writes only real changes, so screen readers and layout are not disturbed every frame. */
export function setText(target: HTMLElement, text: string): void {
  if (target.textContent !== text) target.textContent = text;
}
