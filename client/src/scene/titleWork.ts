// What the two farmers do behind the title.
import type { Farm, Slot } from "../../../shared/state";
import type { Farmer } from "./farmer";

/** What the farmers do on the title screen. */
const TITLE_WORK = {
  idle: { tool: "can", downed: false, carrying: null, chopping: null, helping: null, bigCan: false, weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 }, emptyHanded: false, rolling: false },
  waterer: { x: -1.6, z: 0.9, angle: Math.PI },
  /** From the waterer to where the title is seen from. */
  toCamera: 0.85,
  carrier: { tool: "seeds", carrying: { dish: "soup", cooked: true } },
  from: { x: 0.6, z: -3.2 },
  to: { x: 4.4, z: -8.6 },
  toward: -0.95,
  walkMs: 2_600,
  waterMs: 2_200,
} as const;

/** On the title screen: one farmer waters a plot, the other carries soup to the kitchen and back. */
export function showFarmersAtWork(farmers: Readonly<Record<Slot, Farmer>>, skills: Farm["skills"] | undefined, now: number, seconds: number, isChoosing: boolean): void {
  const walked = (Math.sin(now / TITLE_WORK.walkMs) + 1) / 2;
  const shown = [
    { ...TITLE_WORK.waterer, x: TITLE_WORK.waterer.x, z: TITLE_WORK.waterer.z, ...(isChoosing && { angle: TITLE_WORK.toCamera }), skills },
    { ...TITLE_WORK.carrier, x: TITLE_WORK.from.x + (TITLE_WORK.to.x - TITLE_WORK.from.x) * walked, z: TITLE_WORK.from.z + (TITLE_WORK.to.z - TITLE_WORK.from.z) * walked, angle: Math.cos(now / TITLE_WORK.walkMs) > 0 ? TITLE_WORK.toward : TITLE_WORK.toward + Math.PI },
  ];
  shown.forEach((state, index) => {
    const slot: Slot = index === 0 ? 0 : 1;
    farmers[slot].root.visible = true;
    farmers[slot].update({ ...TITLE_WORK.idle, ...state }, () => farmers[slot].hands.at().clone(), seconds);
  });
  if (!isChoosing && Math.floor(now / TITLE_WORK.waterMs) !== Math.floor((now - seconds * 1000) / TITLE_WORK.waterMs)) farmers[0].gesture("Interact");
}
