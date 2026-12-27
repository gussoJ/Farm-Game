// The words of the book's farm page: every counter as a plain sentence, the bests, and last night's stars.
import { type BestName, BESTS, type Book, starsOf, sum, withSkill } from "../../../shared/book";
import type { EliteId } from "../../../shared/state";
import { CROP_NAMES, DISH_NAMES } from "../names";
import { MEETINGS } from "./lessons";

export interface BookLine {
  /** One of the game's icons, by its file's name. */
  readonly icon: string;
  readonly text: string;
}

/** "1 pest", "412 pests". */
export const some = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

export const capital = (words: string): string => words.replace(/^./, (first) => first.toUpperCase());

/** "once", "twice", "5 times". */
export const times = (count: number): string => (count === 1 ? "once" : count === 2 ? "twice" : `${count} times`);

export const ELITE_ICONS: Readonly<Record<EliteId, string>> = { ironback: "ironback", queen: "magpie" };

const line = (icon: string, text: string): BookLine => ({ icon, text });

/** The lines that stand even on a new farm, so the page is never empty. */
function always(book: Book, pests: number, picked: number, fine: number, dishes: number): readonly (BookLine | null)[] {
  return [
    line("slug", pests === 0 ? "No pests beaten yet" : `${some(pests, "pest")} beaten, ${withSkill(book)} of them with skill`),
    ...(Object.keys(ELITE_ICONS) as EliteId[]).map((elite) => {
      const beaten = book.elites[elite] ?? 0;
      return beaten > 0 ? line(ELITE_ICONS[elite], `${capital(MEETINGS[elite].name)} beaten ${times(beaten)}`) : null;
    }),
    line("clock", book.nights === 0 ? "No night lived through yet" : `${some(book.nights, "night")} lived through, ${book.standingNights} with nobody down`),
    book.nights > 0 ? line("field", `${some(book.cleanNights, "night")} with the Field star, ${book.threeStarNights} with all three stars`) : null,
    line("carrot", picked === 0 ? "No crops picked yet" : `${some(picked, "crop")} picked, ${fine} of them good or golden`),
    book.lost > 0 ? line("crow", `${some(book.lost, "crop")} lost to pests`) : null,
    line("soup", dishes === 0 ? "No dishes sold yet" : `${some(dishes, "dish", "dishes")} sold`),
  ];
}

/** Every counter in a sentence. One that has counted nothing yet is left out, but for the four a farm begins with. */
export function farmLines(book: Book): readonly BookLine[] {
  const qualities = Object.values(book.picked);
  const picked = qualities.reduce((all, each) => all + sum(each), 0);
  const fine = qualities.reduce((all, each) => all + (each.good ?? 0) + (each.golden ?? 0), 0);
  const built = sum(book.built);
  return [
    ...always(book, sum(book.beaten), picked, fine, sum(book.served)),
    book.orders > 0 ? line("crate", `${some(book.orders, "full order")}, ${book.tipped} of them ready when the van came`) : null,
    book.earned > 0 ? line("coin", `${Math.round(book.earned)} paid by the van, tips included`) : null,
    built > 0 ? line("wall", `${some(built, "thing")} built, ${sum(book.wrecked)} broken`) : null,
    book.perfectDodges > 0 ? line("boots-grippy", some(book.perfectDodges, "perfect dodge")) : null,
    book.flipped > 0 ? line("beetle", `${some(book.flipped, "beetle")} turned over`) : null,
    book.revives > 0 ? line("belt-medic", `${some(book.revives, "time")} helped back up`) : null,
  ].filter((each) => each !== null);
}

export interface BestLine {
  readonly name: BestName;
  readonly label: string;
  /** Null until the best is set. */
  readonly value: string | null;
  readonly day: string | null;
  /** For a best that is a run: where the run stands today. Null for the others, and before the run was ever begun. */
  readonly now: string | null;
}

const BEST_LABELS: Readonly<Record<BestName, string>> = {
  van: "Most from one van",
  orderStreak: "Full orders in a row",
  pests: "Pests in one night",
  cleanRun: "Field stars in a row",
  threeStarRun: "Three stars in a row",
  dish: "Dearest dish",
  crop: "Dearest crop",
};

/** "pumpkin.golden" as the book writes it: Golden pumpkin. A plain crop has no quality to name. */
function cropNamed(what = ""): string {
  const [crop = "", quality = "normal"] = what.split(".");
  const name = (CROP_NAMES as Readonly<Record<string, { readonly one: string }>>)[crop]?.one ?? "crop";
  return capital(quality === "normal" ? name : `${quality} ${name}`);
}

/** The bests that are runs, each with the run that is still going. */
const RUNS: Readonly<Partial<Record<BestName, keyof Book["runs"]>>> = { orderStreak: "orders", cleanRun: "clean", threeStarRun: "threeStar" };

const dishNamed = (what = ""): string => (DISH_NAMES as Readonly<Record<string, string>>)[what] ?? "Dish";

/** All seven bests in the book's order, each with its number and day once it is set, and a run with where it stands now: the record to chase. */
export function bestLines({ bests, runs }: Pick<Book, "bests" | "runs">): readonly BestLine[] {
  return BESTS.map((name) => {
    const best = bests[name];
    const label = BEST_LABELS[name];
    if (!best) return { name, label, value: null, day: null, now: null };
    const amount = String(Math.round(best.value));
    // A crop's worth is its seed's price, which says nothing to a player: its name does.
    const value = name === "crop" ? cropNamed(best.what) : name === "dish" ? `${dishNamed(best.what)}, ${amount}` : amount;
    const run = RUNS[name];
    const going = run ? runs[run] : null;
    const now = going === null ? null : `now ${going}${going > 0 && going === best.value ? ", your best" : ""}`;
    return { name, label, value, day: `Day ${best.day}`, now };
  });
}

export interface StarLine {
  readonly name: "Field" | "Standing" | "Craft";
  readonly earned: boolean;
}

/** The stars of the night that ended this morning. Null before the first night. */
export function starsLastNight({ lastNight }: Pick<Book, "lastNight">): readonly StarLine[] | null {
  if (!lastNight) return null;
  const { field, standing, craft } = starsOf(lastNight);
  return [
    { name: "Field", earned: field.earned },
    { name: "Standing", earned: standing.earned },
    { name: "Craft", earned: craft.earned },
  ];
}
