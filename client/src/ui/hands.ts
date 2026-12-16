import type { Carried, CropId } from "../../../shared/state";
import { DISHES } from "../../../shared/tuning";
import { DISH_NAMES } from "../names";
import { icon, onChange } from "./draw";
import { element, setText } from "./elements";

/** What is being carried and where it goes. Takes the hotbar's place, because full hands cannot use tools. */
export function createHands() {
  const icons = element("#hands-icons", HTMLElement);
  const name = element("#hands-name", HTMLElement);
  const next = element("#hands-next", HTMLElement);
  const draw = onChange<string>((json) => {
    const { dish, cooked } = JSON.parse(json) as Carried;
    const chopped = (Object.entries(DISHES[dish].needs) as [CropId, number][]).flatMap(([crop, count]) => Array.from({ length: count }, () => crop));
    icons.replaceChildren(...(cooked ? [dish] : chopped).map((each) => icon(each)));
    icons.classList.toggle("chopped", !cooked);
    setText(name, cooked ? DISH_NAMES[dish] : `Chopped for ${DISH_NAMES[dish]}`);
    setText(next, cooked ? "Take it to the crate" : "Put it on a stove");
  });
  return ({ dish, cooked }: Carried): void => {
    draw(JSON.stringify({ dish, cooked }));
  };
}
