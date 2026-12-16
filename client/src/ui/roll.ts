import type { Player } from "../../../shared/state";
import { ROLL } from "../../../shared/tuning";
import { onChange } from "./draw";
import { element } from "./elements";

/** How far a player has recovered from a roll, from 0 to 1. Null once the next one is possible. */
export function rollRecovery({ rollCooldown }: Pick<Player, "rollCooldown">): number | null {
  return rollCooldown > 0 ? 1 - Math.min(1, rollCooldown / ROLL.cooldown) : null;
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
