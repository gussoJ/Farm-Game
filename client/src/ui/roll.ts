import type { Player } from "../../../shared/state";
import { STAMINA } from "../../../shared/tuning";
import { onChange } from "./draw";
import { element } from "./elements";

/** How much stamina a player has, from 0 to 1. Null while it is full. */
export function rollRecovery({ stamina }: Pick<Player, "stamina">): number | null {
  return stamina < STAMINA.max ? stamina / STAMINA.max : null;
}

/** A small dial next to the health bar. It is there only while the next roll is not. */
export function createRollSign() {
  const sign = element("#roll", HTMLElement);
  const level = element("#roll .level", SVGElement);
  const drawLevel = onChange<string>((share) => {
    level.setAttribute("stroke-dasharray", `${share} 1`);
  });
  return (self: Player): void => {
    const recovered = self.hp > 0 ? rollRecovery(self) : null;
    sign.classList.toggle("shown", recovered !== null);
    drawLevel((recovered ?? 1).toFixed(2));
  };
}
