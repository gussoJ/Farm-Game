import type { BlueprintId, GearId, Gadget, Gift, LandId, Wish } from "../../../shared/state";
import { BLUEPRINT_EFFECTS, GEAR_EFFECTS, GLUE_TRAP, PADDOCK_FASTER_DAYS, SHELL_WALL, WALL } from "../../../shared/tuning";
import { BLUEPRINT_NAMES, GUARD_NAMES } from "../names";

const percent = (share: number): number => Math.round(Math.abs(share - 1) * 100);
const { barbedBleed, grumpy, markerShare, slowCooker, springStockMeters } = BLUEPRINT_EFFECTS;

/** What each piece of land brings, in the one line its sign has room for. */
export const LAND_BRINGS: Readonly<Record<LandId, string>> = {
  south: `Two more plots. Thornbushes and puffballs grow ${PADDOCK_FASTER_DAYS} day faster there.`,
  east: "Three plots under weeds, cleared tile by tile.",
  west: "Mushroom beds that grow back by themselves.",
  north: "A barn with a second board and stove. The windmill makes compost.",
};

/** Where each land's sign stands, for the morning's line. */
export const LAND_SIGN_AT: Readonly<Record<LandId, string>> = {
  south: "at the south fence",
  east: "at the east fence",
  west: "at the west fence",
  north: "at the north fence",
};

/** How each blueprint changes the thing that holds it: a hover card, so one line of at most eight words each, like all below. */
export const BLUEPRINT_DOES: Readonly<Record<BlueprintId, string>> = {
  twinBolts: "Two bolts in a narrow fan.",
  barbed: `Hit enemies bleed for ${barbedBleed.seconds} s.`,
  sticky: "Sticks on and bursts inside the armor.",
  triple: "Three smaller bursts in a row.",
  slugShot: "One heavy ball, straight through armor.",
  springStock: `Each shot throws you back ${springStockMeters} m.`,
  rapid: "Twice as fast, half the reach.",
  marker: `Your partner hits marked enemies ${percent(markerShare)}% harder.`,
  watchman: "Marks crows so hits hurt more. Never shoots.",
  grumpy: `Short range, but shoves enemies back ${grumpy.push} m.`,
  bigPot: "A stove cooks two of a dish together.",
  slowCooker: `Nothing ever burns. Cooking takes ${percent(slowCooker)}% longer.`,
  rainBarrel: "Empty cans refill at any plot.",
  beehives: "Every tile counts as having one good neighbor.",
};

export const GEAR_DOES: Readonly<Record<GearId, string>> = {
  light: `Walk ${percent(GEAR_EFFECTS.lightSpeed)}% faster.`,
  grippy: `Dodge ${GEAR_EFFECTS.grippyDodge} m farther.`,
  muddy: "Puddles and pulp do not slow you.",
  medic: `Revive in ${GEAR_EFFECTS.medic.seconds} s, with ${GEAR_EFFECTS.medic.extraHp} health more.`,
  ammo: `${percent(GEAR_EFFECTS.ammoShare)}% more ammo from each harvest.`,
  // No seconds: Sharp knife changes them, and the belt works on what it leaves.
  chef: `Chop ${GEAR_EFFECTS.chefSpeed} times as fast.`,
  builder: "Mend walls for nothing.",
};

export const GADGET_DOES: Readonly<Record<Gadget, string>> = {
  glueTrap: `Slows whatever crosses it. ${GLUE_TRAP.uses} uses.`,
  shellWall: `A wall with ${SHELL_WALL.hp} health, not ${WALL.hp}.`,
};

/** A customer's wish, as it stands on the order. */
export const WISH_WORDS: Readonly<Record<Wish, string>> = {
  fine: "Every crop good or better",
  early: "All in the crate by noon",
  feast: "With a Harvest Feast",
};

/** For example "4 puffballs to plant" or "the Big Pot blueprint". */
export function giftWords(gift: Gift): string {
  return gift.kind === "blueprint" ? `the ${BLUEPRINT_NAMES[gift.blueprint]} blueprint` : `${gift.count} ${GUARD_NAMES[gift.seed]} to plant`;
}
