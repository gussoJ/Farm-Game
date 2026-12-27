import type { Prompt } from "../prompts";
import { onChange } from "./draw";
import { element, setText } from "./elements";

/** What the interact key does here. A hold has a ring around the key; an explanation has no key at all. */
export function createPromptSign() {
  const sign = element("#prompt", HTMLElement);
  const how = element("#prompt-how", HTMLElement);
  const text = element("#prompt-text", HTMLElement);
  const detail = element("#prompt-detail", HTMLElement);
  const stock = element("#prompt-left", HTMLElement);
  const left = element("#prompt-left span", HTMLElement);
  const level = element("#prompt .level", SVGElement);
  const drawProgress = onChange<string>((progress) => {
    level.setAttribute("stroke-dasharray", `${progress} 1`);
  });
  const drawKind = onChange<string>((kind) => (sign.dataset["kind"] = kind));

  return (prompt: Prompt | null): void => {
    // The last words stay while the sign fades away.
    sign.classList.toggle("shown", prompt !== null);
    if (!prompt) return;
    const { hold, usable, progress } = prompt;
    drawKind(!usable ? "hint" : prompt.urgent ? "now" : hold ? "hold" : "tap");
    setText(how, usable ? (hold ? "Hold E: " : "E: ") : "");
    setText(text, prompt.text);
    detail.hidden = prompt.detail === undefined;
    setText(detail, prompt.detail ?? "");
    stock.hidden = prompt.left === undefined;
    setText(left, prompt.left === undefined ? "" : `${prompt.left} left`);
    drawProgress(Math.min(1, progress).toFixed(3));
  };
}
