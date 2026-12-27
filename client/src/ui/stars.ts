// Last night's three stars on the morning sign, each with the one line that says why.
import { type NightTally, starsOf } from "../../../shared/book";
import type { View } from "../../../shared/snapshot";
import { payOf, STAR_NAMES, type StarName } from "../../../shared/stars";
import type { Material } from "../../../shared/state";
import { iconOf, onChange } from "./draw";
import { element, setText } from "./elements";

export interface StarLine {
  readonly name: StarName;
  readonly title: string;
  readonly earned: boolean;
  readonly why: string;
}

const TITLES: Readonly<Record<StarName, string>> = { field: "Field", standing: "Standing", craft: "Craft" };
const crops = (count: number): string => (count === 1 ? "1 crop" : `${count} crops`);

function fieldWhy({ crops: stood, lost }: NightTally, allowed: number): string {
  if (stood === 0 && lost === 0) return "No crop stood in the field.";
  if (lost === 0) return "No crop lost.";
  if (lost <= allowed) return `Only ${lost} of ${crops(stood)} lost.`;
  // A small field may lose nothing, and "0 at most" would only puzzle.
  return `${lost} of ${crops(stood)} lost.${allowed > 0 ? ` ${allowed} at most.` : ""}`;
}

function standingWhy(downs: number): string {
  if (downs === 0) return "Nobody went down.";
  return downs === 1 ? "One of you went down." : `You went down ${downs} times.`;
}

function craftWhy({ byPlayers, skilled, swarm }: NightTally, earned: boolean, needed: number): string {
  // A pair that shot thirty of a swarm's slugs must not read that it beat no pest.
  if (byPlayers === 0) return swarm ? "A swarm's slugs do not count." : "You beat no pest yourselves.";
  // "Finished" is the word of the prompt that offers the boot, "Finish it".
  return `${swarm ? "Slugs aside, " : ""}${skilled} of ${byPlayers} pests finished or hit on a weak point.${earned ? "" : ` ${needed} needed.`}`;
}

/** The three stars in the order they are shown, each with its reason. */
export function starLines(tally: NightTally): readonly StarLine[] {
  const stars = starsOf(tally);
  const { field, standing, craft } = stars;
  const why: Readonly<Record<StarName, string>> = {
    field: fieldWhy(tally, field.allowed),
    standing: standingWhy(standing.downs),
    craft: craftWhy(tally, craft.earned, craft.needed),
  };
  return STAR_NAMES.map((name) => ({ name, title: TITLES[name], earned: stars[name].earned, why: why[name] }));
}

/** One piece of each material, as it is said. */
const ONE: Readonly<Record<Material, string>> = { slime: "1 slime", feathers: "1 feather", shell: "1 shell" };

/** What the stars paid this morning, or what there is to earn. The icon is the game's own picture of it. */
export function payLine(tally: NightTally): { readonly text: string; readonly icon: string | null } {
  const { find, material } = payOf(tally);
  if (material) return { text: `Three stars: a find and ${ONE[material]}.`, icon: material };
  if (find) return { text: "Two stars: one more find today.", icon: "crate" };
  return { text: "Two stars bring a find, three a material too.", icon: null };
}

/** Draws the stars of the night that ended this morning. Hidden until a night has been counted. */
export function createStars() {
  const section = element("#night-stars", HTMLElement);
  const pay = element("#stars-pay", HTMLElement);
  const payIcon = element("img", HTMLImageElement, pay);
  const rows = STAR_NAMES.map((name) => element(`[data-star="${name}"]`, HTMLElement, section));

  const draw = onChange<string>((json) => {
    const tally = JSON.parse(json) as NightTally | null;
    section.hidden = tally === null;
    if (!tally) return;
    starLines(tally).forEach(({ earned, why }, index) => {
      const row = rows[index];
      if (!row) return;
      row.dataset["earned"] = String(earned);
      setText(element(".why", HTMLElement, row), why);
      setText(element(".got", HTMLElement, row), earned ? "earned" : "missed");
    });
    const { text, icon } = payLine(tally);
    setText(element("span", HTMLElement, pay), text);
    pay.classList.toggle("paid", icon !== null);
    payIcon.hidden = icon === null;
    if (icon) payIcon.src = iconOf(icon);
  });
  return ({ book }: Pick<View, "book">): void => {
    // The sign is drawn every second, and the tally only changes at dawn.
    draw(JSON.stringify(book.lastNight));
  };
}
