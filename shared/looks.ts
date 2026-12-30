// What a farmer looks like. A look belongs to the person: their browser keeps it, the farm never saves it.
import type { FirstName, Firsts } from "./book";
import type { Slot } from "./state";

/**
 * Nine places in the lists below, always in this order. It can grow at its end: whoever reads a look skips what they do not know. The
 * ninth, the one small thing worn over the rest, came last: a client from before it sends eight and wears none.
 */
export type Look = readonly [body: number, head: number, top: number, trousers: number, skin: number, hair: number, topColor: number, trousersColor: number, extra: number];
const EXTRA = 8;

/** The silly things to wear that only come out of crates pests leave. Each seat has its own, kept by these names in every save for good. */
export const RARES = [
  ...(["chickenSuit", "gimpSuit", "figLeaf", "fallenTrousers", "tomatoBikini"] as const),
  ...(["unicornHorn", "pegLeg", "plunger", "haloWings", "underpantsHat", "whoopee"] as const),
] as const;
export type RareId = (typeof RARES)[number];

/** One row of a list: a name for the code, and the words a player reads. */
export interface Choice {
  readonly id: string;
  readonly name: string;
}

/** A piece of a farmer. An earned one names the first that opens it, and a rare one the thing its wearer's own seat must have found. */
export interface Part extends Choice {
  readonly first: FirstName | null;
  readonly rare?: RareId;
}

/** What opens rows on a farm: its firsts for everybody, and what one seat found for that seat alone. Left out: nothing. */
export interface Opened {
  readonly firsts?: Firsts;
  readonly found?: readonly RareId[] | undefined;
}

/** A head, a top or trousers never go from one body to the other: the two are different skeletons. */
export interface Body extends Choice {
  readonly heads: readonly Part[];
  readonly tops: readonly Part[];
  readonly trousers: readonly Part[];
}

const free = (id: string, name: string): Part => ({ id, name, first: null });

/** Funny things for both bodies, put together from models the game has. A row's id is its part's name in the farmer's files, which tools/models/wardrobe.mjs makes. */
const FUNNY = {
  heads: [free("pumpkin", "Pumpkin head"), free("pot", "Cooking pot"), free("slug", "Slug on the hat"), free("sack", "Scarecrow's sack"), free("king", "Crown")],
  tops: [free("crow", "Crow on the shoulder"), free("king", "King's robe"), free("knight", "Knight's armor")],
} as const;

const found = <Id extends RareId>(id: Id, name: string) => ({ id, name, first: null, rare: id });

/** The rare suits, for both bodies. A suit is found whole and worn piece by piece. Its shapes are in rare.glb, which tools/models/rare.js makes. */
const SUITS = {
  heads: [found("chickenSuit", "Chicken's hood"), found("gimpSuit", "Gimp mask")],
  tops: [found("chickenSuit", "Chicken's body"), found("gimpSuit", "Gimp suit"), found("figLeaf", "Bare chest"), found("tomatoBikini", "Tomato bikini")],
  trousers: [found("chickenSuit", "Chicken's legs"), found("gimpSuit", "Gimp trousers"), found("figLeaf", "Fig leaf"), found("fallenTrousers", "Fallen trousers")],
} as const;

const MAN = {
  id: "man",
  name: "Man",
  heads: [
    ...[free("farmer", "Straw hat"), free("worker", "Hard hat"), free("punk", "Mohawk"), free("adventurer", "Long hair and beard")],
    ...[free("beach", "Spiky hair"), free("casual", "Ponytail"), free("hoodie", "Curly hair"), free("suit", "Side parting")],
    ...FUNNY.heads,
    ...SUITS.heads,
  ],
  tops: [
    ...[free("farmer", "Shirt and bib"), free("worker", "Safety vest"), free("punk", "Open vest"), free("adventurer", "Open shirt")],
    ...[free("beach", "Tank top"), free("casual", "T-shirt"), free("hoodie", "Hoodie"), free("suit", "Suit and tie")],
    ...FUNNY.tops,
    ...SUITS.tops,
  ],
  trousers: [
    ...[free("farmer", "Dungarees"), free("worker", "Work trousers"), free("punk", "Ripped jeans"), free("adventurer", "Cargo trousers")],
    ...[free("beach", "Beach shorts"), free("casual", "Jeans"), free("hoodie", "Shorts"), free("suit", "Suit trousers")],
    ...SUITS.trousers,
  ],
} as const satisfies Body;

const WOMAN = {
  id: "woman",
  name: "Woman",
  heads: [
    ...[free("casual", "Bob"), free("worker", "Hard hat"), free("punk", "Mohawk"), free("adventurer", "Cropped hair")],
    ...[free("formal", "Tied-back hair"), free("soldier", "Long hair"), free("medieval", "Hood"), free("witch", "Witch's hat")],
    ...[free("farmer", "Straw hat"), ...FUNNY.heads],
    ...SUITS.heads,
  ],
  tops: [
    ...[free("casual", "T-shirt"), free("worker", "Safety vest"), free("punk", "Cropped jacket"), free("sciFi", "Padded jacket")],
    ...[free("formal", "Summer top"), free("suit", "Suit jacket"), free("medieval", "Jerkin"), free("witch", "Witch's blouse")],
    ...FUNNY.tops,
    ...SUITS.tops,
  ],
  trousers: [
    ...[free("casual", "Slim trousers"), free("worker", "Work trousers"), free("punk", "Ripped jeans"), free("adventurer", "Shorts and boots")],
    ...[free("formal", "Skirt"), free("suit", "Suit trousers"), free("medieval", "Baggy trousers"), free("witch", "Short skirt and boots")],
    free("beach", "Beach shorts"),
    ...SUITS.trousers,
  ],
} as const satisfies Body;

/** The palette without grass and soil, which a farmer would vanish on. */
const CLOTHES = [
  ...[{ id: "carrot", name: "Orange" }, { id: "red", name: "Red" }, { id: "gold", name: "Yellow" }, { id: "leaf", name: "Leaf green" }, { id: "pine", name: "Dark green" }],
  ...[{ id: "blue", name: "Blue" }, { id: "slate", name: "Grey" }, { id: "cream", name: "Cream" }, { id: "wood", name: "Brown" }, { id: "mud", name: "Dark brown" }],
] as const satisfies readonly Choice[];

/**
 * Everything there is to choose from. A look is places in these lists and lives in browsers, so rows are only ever added at the
 * end. A color's id is its name in the client's palette.
 */
export const LOOKS = {
  bodies: [MAN, WOMAN],
  skins: [
    ...[{ id: "fair", name: "Fair" }, { id: "peach", name: "Peach" }, { id: "tan", name: "Tan" }],
    ...[{ id: "bronze", name: "Bronze" }, { id: "brown", name: "Brown" }, { id: "deep", name: "Deep brown" }],
  ],
  hairs: [
    ...[{ id: "ink", name: "Black" }, { id: "mud", name: "Dark brown" }, { id: "wood", name: "Brown" }],
    ...[{ id: "carrot", name: "Ginger" }, { id: "gold", name: "Blond" }, { id: "cream", name: "White" }],
  ],
  topColors: CLOTHES,
  trousersColors: CLOTHES,
  /** One small rare thing over any outfit. */
  extras: [
    { id: "none", name: "Nothing", first: null },
    ...([found("unicornHorn", "Unicorn horn"), found("pegLeg", "Pink peg leg"), found("plunger", "Plunger")] as const),
    ...([found("haloWings", "Halo and wings"), found("underpantsHat", "Underpants hat"), found("whoopee", "Whoopee cushion")] as const),
  ],
} as const satisfies { readonly bodies: readonly [Body, Body]; readonly extras: readonly Part[] } & Readonly<Record<"skins" | "hairs" | "topColors" | "trousersColors", readonly Choice[]>>;
export type ExtraId = Exclude<(typeof LOOKS.extras)[number]["id"], "none">;

/** The carrot farmer on seat one and the blueberry farmer on seat two, as they were before anybody could choose. */
export const DEFAULT_LOOKS: Readonly<Record<Slot, Look>> = { 0: [0, 0, 0, 0, 1, 0, 0, 6, 0], 1: [0, 0, 0, 0, 1, 0, 5, 8, 0] };

/** What a player wears. A server from before looks tells none, and there everybody is their seat's farmer. */
export const lookOf = ({ look, slot }: { readonly look?: Look; readonly slot: Slot }): Look => look ?? DEFAULT_LOOKS[slot];

/** The body a look has. */
export const bodyIn = ([body]: Look): Body => LOOKS.bodies[body] ?? MAN;

/** The rows a look wears. Null for one that is not in its list. */
function partsIn(look: Look): readonly (Part | null)[] {
  const { heads, tops, trousers } = bodyIn(look);
  return [heads[look[1]] ?? null, tops[look[2]] ?? null, trousers[look[3]] ?? null, LOOKS.extras[look[EXTRA]] ?? null];
}

/** The small thing worn over the rest, or null. A look from before extras has none. */
export function extraOf(look: Look): ExtraId | null {
  const id = LOOKS.extras[look[EXTRA]]?.id ?? "none";
  return id === "none" ? null : id;
}

/** Whether anything in a look is a rare thing. */
export const needsRare = (look: Look): boolean => partsIn(look).some((part) => part?.rare !== undefined);

/** Whether a row may be chosen where these are opened. A body and a color need nothing. */
export function isOpen({ first, rare }: Partial<Part>, { firsts = {}, found: things = [] }: Opened): boolean {
  return (!first || first in firsts) && (!rare || things.includes(rare));
}

/**
 * An untrusted look, each number kept if it is in its list and open here. Any other becomes the seat's own default, which for a head, a
 * top or trousers is the first of that body's list and for an extra none, so nobody is refused for a look.
 */
export function cleanLook(value: unknown, slot: Slot, opened: Opened): Look {
  return readLook(value, slot, (row) => isOpen(row, opened));
}

/** A look as its player chose it, whatever is open where they are now: what the browser goes on keeping. */
export const wishedLook = (value: unknown, slot: Slot): Look => readLook(value, slot, () => true);

function readLook(value: unknown, slot: Slot, isAllowed: (row: Partial<Part>) => boolean): Look {
  const own = DEFAULT_LOOKS[slot];
  if (!Array.isArray(value) || value.length < EXTRA) return own;
  const [body, head, top, trousers, skin, hair, topColor, trousersColor, extra] = value as readonly unknown[];
  const pick = (place: unknown, rows: readonly Partial<Part>[], fallback: number): number => {
    const row = Number.isSafeInteger(place) ? rows[Number(place)] : undefined;
    return row && isAllowed(row) ? Number(place) : fallback;
  };
  const chosen = pick(body, LOOKS.bodies, own[0]);
  const { heads, tops, trousers: legs } = LOOKS.bodies[chosen] ?? MAN;
  return [
    chosen,
    ...([pick(head, heads, own[1]), pick(top, tops, own[2]), pick(trousers, legs, own[3])] as const),
    ...([pick(skin, LOOKS.skins, own[4]), pick(hair, LOOKS.hairs, own[5])] as const),
    ...([pick(topColor, LOOKS.topColors, own[6]), pick(trousersColor, LOOKS.trousersColors, own[7])] as const),
    pick(extra, LOOKS.extras, own[EXTRA]),
  ];
}

/** The same look without its rare things, to be worn until their shapes are loaded. */
export const plainLook = (look: Look): Look => cleanLook(look, 0, {});

/**
 * Whether two farmers would be mixed up from above, where the head, the top and its color are what shows. By name, because both bodies
 * have a hard hat. A rare top keeps its own colors, so there the numbers say nothing.
 */
export function looksAlike(one: Look, other: Look): boolean {
  const [[headA, topA], [headB, topB]] = [partsIn(one), partsIn(other)];
  return headA?.id === headB?.id && topA?.id === topB?.id && (topA?.rare !== undefined || one[6] === other[6]);
}
