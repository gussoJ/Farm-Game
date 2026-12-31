import { MUSHROOMS } from "../../../shared/tuning";
import { icon, onChange } from "./draw";
import { element } from "./elements";

/** The mushrooms this player carries, beside their health, with the key that throws one. Nothing at all while there are none. */
export function createPocket(): (count: number) => void {
  const sign = element("#pocket", HTMLElement);
  const pictures = Array.from({ length: MUSHROOMS.most }, () => icon("mushrooms"));
  sign.prepend(...pictures);
  return onChange<number>((count) => {
    sign.classList.toggle("shown", count > 0);
    sign.ariaLabel = `${count} ${count === 1 ? "mushroom" : "mushrooms"} in your pocket. G throws one`;
    pictures.forEach((picture, index) => (picture.hidden = index >= count));
  });
}
