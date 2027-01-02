// The book's entries: what the unlock table lists, as a page for each thing met and a shape for the next few that are not.
import { type Book, type FirstName, isPageFinished, sum, withSkill } from "../../../shared/book";
import { type RareId, RARES } from "../../../shared/looks";
import type { BlueprintId, Buildable, CraftedWeapon, CropId, DefenseId, DishId, EliteId, EnemyKind, FlaggedKind, GearId, LandId, Quality, TechId } from "../../../shared/state";
import { BLUEPRINTS, BOOK_PAGE, COMES, CROPS, DISHES, ELITE_REWARD, GEAR, LIKES, WOBBLER } from "../../../shared/tuning";
import { TURRET_ITEMS, type TurretItem } from "../../../shared/turrets";
import { type Unlock, type UnlockKind, UNLOCKS, isMet } from "../../../shared/unlocks";
import { MATERIAL_OF } from "../../../shared/workshop";
import { BLUEPRINT_NAMES, BUILD_NAMES, CROP_NAMES, DISH_NAMES, GEAR_NAMES, GUARD_NAMES, HOLDER_NAMES, ingredients, LAND_NAMES, MATERIAL_NAMES, RARE_NAMES, TECH_NAMES, WEAPON_NAMES } from "../names";
import { capital, ELITE_ICONS, times } from "./bookWords";
import { BLUEPRINT_DOES, GEAR_DOES } from "./does";
import { MEETINGS } from "./lessons";
import { aboutOf, PICTURES } from "./shop";

/** How many things not met yet each list shows as shapes. */
export const NEXT_SHOWN = 3;

export type Row = Unlock;

export interface Entry {
  /** One of the game's icons, by its file's name. Drawn as a grey shape while `name` is null. */
  readonly icon: string;
  /** Null: not met yet. */
  readonly name: string | null;
  readonly lines: readonly string[];
  readonly stamp: string | null;
  readonly opened: string | null;
}

type Page = Pick<Entry, "icon" | "name" | "lines"> & { readonly stamp?: string };

const WEAK_POINTS: Readonly<Record<EnemyKind | EliteId | FlaggedKind, string>> = {
  slug: "flat on the ground after a lunge",
  crow: "on the ground, pecking or carrying a crop",
  beetle: "its back, and its belly once it is flipped",
  spitter: "its throat while it swells",
  ironback: "its back, and its belly once it is flipped",
  queen: "when she comes down for a crop",
  mole: "above ground, while it blinks",
  harvester: "bent over the crop it is taking",
  loaded: "none, it never stops",
  bloated: "none, a few seeds pop it",
};

/** What a page still asks for, in its last line. */
function toFinish(beaten: number, skilled: number): string {
  const more = Math.max(0, BOOK_PAGE.beaten - beaten);
  if (skilled >= BOOK_PAGE.skilled) return `${more} more ${more === 1 ? "finishes" : "finish"} the page`;
  return more === 0 ? "One beaten with skill finishes the page" : `${more} more, one of them with skill, finish the page`;
}

/** What a gold sack and a bloated slug leave, for their pages. They are counted as a harvester and a slug, so theirs have no count and no stamp. */
const FLAGGED: Readonly<Record<FlaggedKind, string>> = {
  loaded: "Turrets leave it to you. It holds 2 of what you have least of",
  bloated: "Shot or kicked, its burst hurts only pests",
};
const isFlagged = (pest: EnemyKind | FlaggedKind): pest is FlaggedKind => pest in FLAGGED;

function flaggedPage(pest: FlaggedKind, { firsts }: Book): Page {
  return { icon: pest, name: MEETINGS[pest].name, lines: [MEETINGS[pest].warning, `Weak point: ${WEAK_POINTS[pest]}`, FLAGGED[pest], `First beaten on day ${firsts[`beaten.${pest}`] ?? 1}`] };
}

function pestPage(pest: EnemyKind | FlaggedKind, book: Book): Page {
  if (isFlagged(pest)) return flaggedPage(pest, book);
  const beaten = book.beaten[pest] ?? 0;
  const skilled = withSkill(book, pest);
  const isFinished = isPageFinished(book, pest);
  const lines = [
    // Its card tells of the mound, so the page keeps the other answer.
    pest === "mole" ? "Hit it when it blinks" : MEETINGS[pest].warning,
    `Weak point: ${WEAK_POINTS[pest]}`,
    `Leaves ${MATERIAL_NAMES[MATERIAL_OF[pest]]} when beaten with skill`,
    `${beaten} beaten, ${skilled} of them with skill`,
    ...(isFinished ? [] : [toFinish(beaten, skilled)]),
  ];
  return { icon: pest, name: MEETINGS[pest].name, lines, ...(isFinished && { stamp: "Finished" }) };
}

function elitePage(elite: EliteId, book: Book): Page {
  const lines = [MEETINGS[elite].warning, `Weak point: ${WEAK_POINTS[elite]}`, `Pays ${ELITE_REWARD.money} when beaten`, `Beaten ${times(book.elites[elite] ?? 0)}`];
  return { icon: ELITE_ICONS[elite], name: MEETINGS[elite].name, lines };
}

const likedName = (liked: CropId | DefenseId): string => (liked in GUARD_NAMES ? GUARD_NAMES[liked as DefenseId] : CROP_NAMES[liked as CropId].many);

/** "14 picked, 4 good and 1 golden". */
function pickedWords(picked: Readonly<Partial<Record<Quality, number>>> = {}): string {
  const all = sum(picked);
  if (all === 0) return "None picked yet";
  const fine = (["good", "golden"] as const).flatMap((quality) => (picked[quality] ? [`${picked[quality]} ${quality}`] : []));
  return fine.length > 0 ? `${all} picked, ${fine.join(" and ")}` : `${all} picked`;
}

function cropPage(crop: CropId, book: Book): Page {
  return { icon: crop, name: capital(CROP_NAMES[crop].many), lines: [`Ripe in ${CROPS[crop].days} days`, `Like ${likedName(LIKES[crop])} beside them`, pickedWords(book.picked[crop])] };
}

function dishPage(dish: DishId, book: Book): Page {
  return { icon: dish, name: DISH_NAMES[dish], lines: [`Takes ${ingredients(dish)}`, `Pays ${DISHES[dish].price}`, `${book.served[dish] ?? 0} sold`] };
}

const since = (book: Book, first: FirstName): string => `Yours since day ${book.firsts[first] ?? 1}`;

function blueprintPage(id: BlueprintId, book: Book): Page {
  return { icon: `blueprint-${id}`, name: BLUEPRINT_NAMES[id], lines: [`For the ${HOLDER_NAMES[BLUEPRINTS[id].holder]}`, BLUEPRINT_DOES[id], since(book, `blueprint.${id}`)] };
}

function gearPage(id: GearId, book: Book): Page {
  return { icon: `${GEAR[id].slot}-${id}`, name: GEAR_NAMES[id], lines: [GEAR_DOES[id], since(book, `gear.${id}`)] };
}

/** A kind of turret: its one job, what it leaves open, and how many the pair has set down. */
function turretPage(id: TurretItem, book: Book): Page {
  const built = book.built[id] ?? 0;
  return { icon: PICTURES[id], name: TECH_NAMES[id], lines: [...aboutOf(id), built > 0 ? `${built} built` : "None built yet", since(book, `tech.${id}`)] };
}

/** The kinds of row the book has pages for. The table lists more, which other pages of later phases show. */
const PAGES = {
  tech: turretPage,
  pest: pestPage,
  elite: elitePage,
  crop: cropPage,
  dish: dishPage,
  blueprint: blueprintPage,
  gear: gearPage,
} as const satisfies Partial<Record<UnlockKind, unknown>>;
export type PageKind = keyof typeof PAGES;

/** The book's three tabs, by the middle of their buttons' ids. */
export type BookTab = "farm" | "pests" | "field";
const TAB_OF: Readonly<Record<PageKind, BookTab>> = { pest: "pests", elite: "pests", crop: "field", dish: "field", tech: "field", blueprint: "field", gear: "field" };

/** A row's own name in the rules: what follows its kind and the dot. */
const nameOf = ({ id, kind }: Row): string => id.slice(kind.length + 1);

const TURRETS: ReadonlySet<string> = new Set(Object.values(TURRET_ITEMS));
/** Of what the farm shelf sells only the turrets have pages: each kind has one job, and its page says which. */
const hasPage = (row: Row): boolean => row.kind in PAGES && (row.kind !== "tech" || TURRETS.has(nameOf(row)));

/** Whether the game has it yet: a pest of phase 8 that no night brings has no picture either. */
const isInGame = (row: Row): boolean => !(nameOf(row) in COMES) || COMES[nameOf(row) as keyof typeof COMES];
/** The table as the book shows it. */
export const LISTED = UNLOCKS.filter(isInGame);

/** The day either player first had the Pink Wobbler. It is no row of the unlock table, because nothing dates it. */
const RARE_FIRST = "weapon.wobbler" satisfies FirstName;
/** What stands under its grey shape until then. */
export const RARE_WORDS = "Something rare. Pests drop it, now and then.";

/** The page of the thing that only drops: a grey shape from the first day. */
export function rareEntry({ firsts }: Pick<Book, "firsts">): Entry {
  const day = firsts[RARE_FIRST];
  const entry = { icon: "wobbler", stamp: null, opened: null };
  if (day === undefined) return { ...entry, name: null, lines: [] };
  const lines = ["Swing it, and it hits everything close in front.", `Another makes its finder's better, up to level ${WOBBLER.levels.length}.`, `First found on day ${day}`];
  return { ...entry, name: WEAPON_NAMES.wobbler, lines };
}

/** The rare things to wear that either player has found, in the order they were. No row of the unlock table, for the same reason. */
export function rareThings({ firsts }: Pick<Book, "firsts">): readonly Entry[] {
  return Object.entries(firsts).flatMap(([first, day]) => {
    const id = RARES.find((each) => first === `found.${each}`);
    return id ? [{ icon: id, name: capital(RARE_NAMES[id]), lines: [`First found on day ${day}`], stamp: null, opened: null }] : [];
  });
}

/** The firsts that bring a page to the book, each with the tab its page stands on. A first for anything else is no news in it. */
export const PAGE_FIRSTS: ReadonlyMap<string, BookTab> = new Map<string, BookTab>([
  ...UNLOCKS.flatMap((row) => (hasPage(row) && row.first ? [[row.first, TAB_OF[row.kind as PageKind]] as const] : [])),
  [RARE_FIRST, "field"],
  ...RARES.map((id) => [`found.${id}`, "field"] as const),
]);

/** What the pair did to open something, said to whoever has not done it yet. */
const OPENERS: { readonly [Prefix in FirstName as Prefix extends `${infer Kind}.${string}` ? Kind : never]: (name: string) => string } = {
  beaten: (pest) => `beating a ${MEETINGS[pest as EnemyKind | FlaggedKind].name.toLowerCase()}`,
  // "The Magpie Queen" is written small inside a sentence, as her own page's lines do.
  elite: (elite) => `beating ${MEETINGS[elite as EliteId].name.replace(/^The /, "the ")}`,
  served: (dish) => `selling a ${DISH_NAMES[dish as DishId]}`,
  picked: (quality) => `picking a ${quality} crop`,
  land: (land) => `buying the ${LAND_NAMES[land as LandId]}`,
  blueprint: (id) => `buying ${BLUEPRINT_NAMES[id as BlueprintId]}`,
  built: (thing) => `building a ${BUILD_NAMES[thing as Buildable]}`,
  weapon: (weapon) => `making a ${WEAPON_NAMES[weapon as CraftedWeapon]}`,
  tech: (tech) => `buying a ${TECH_NAMES[tech as TechId]}`,
  gear: (gear) => `buying ${GEAR_NAMES[gear as GearId]}`,
  found: (thing) => `finding the ${RARE_NAMES[thing as RareId]}`,
};

export function openedBy(first: FirstName): string {
  const [kind = "", name = ""] = first.split(".");
  return `Opened by ${OPENERS[kind as keyof typeof OPENERS](name)}`;
}

function entryOf(row: Row, book: Book, met: boolean): Entry {
  // The table's own tests hold each row's name to the rules, so it is taken at its word here.
  const page = (PAGES[row.kind as PageKind] as (name: never, book: Book) => Page)(nameOf(row) as never, book);
  const opened = row.openedBy ? openedBy(row.openedBy) : null;
  return met ? { stamp: null, ...page, opened } : { icon: page.icon, name: null, lines: [], stamp: null, opened };
}

/** Everything of these kinds the pair has met, in the table's order, then the next few it has not, the soonest first. */
export function entriesOf(kinds: readonly PageKind[], book: Book, day: number, rows: readonly Row[] = LISTED, next = NEXT_SHOWN): readonly Entry[] {
  const listed = rows.filter((row) => (kinds as readonly string[]).includes(row.kind) && hasPage(row));
  const met = listed.filter((row) => isMet(row, book, day));
  const unmet = listed.filter((row) => !met.includes(row));
  // Of things that can be met from the same day, one of each kind comes before a second of any, so the shapes differ.
  const turn = (row: Row): number => unmet.filter(({ kind }) => kind === row.kind).indexOf(row);
  const coming = unmet.toSorted((a, b) => a.day - b.day || turn(a) - turn(b)).slice(0, next);
  return [...met.map((row) => entryOf(row, book, true)), ...coming.map((row) => entryOf(row, book, false))];
}
