// Puts the rare things to wear together: a part of the packs in other colors, and shapes from a file of their own, made by tools/models/rare.js.
import { BufferAttribute, type BufferGeometry, Triangle, Vector3 } from "three";
import type { ExtraId, LOOKS } from "../../../shared/looks";
import type { Piece } from "./farmerParts";

export type BodyId = (typeof LOOKS.bodies)[number]["id"];

/** A part of the body's own file that a rare part is made over. */
interface Under {
  readonly part: string;
  /** What each of its colors becomes. Null leaves that color's triangles out; a color not named stays. */
  readonly colors: Readonly<Record<string, string | null>>;
  /** What hangs on these bones is left out, because something else is worn there. */
  readonly without?: RegExp;
}

/** Black rubber, as light as black can be, so that nobody is lost in the dark corners of a night. No color of the palette is near it. */
export const RUBBER = "#39323f";
const FEET = /^(Foot|PT)/;
const TRUNK = /^(Hips|Abdomen|Torso)$/;
const inRubber = (part: string, ...colors: readonly string[]): Under => ({ part, colors: Object.fromEntries(colors.map((color) => [color, RUBBER])) });
const inSkin = (part: string, ...colors: readonly string[]): Under => ({ part, colors: Object.fromEntries(colors.map((color) => [color, "Skin"])) });

/** Both bodies have the same shorts, cut from the men's beach. */
const SHORTS = {
  "trousers-chickenSuit": { part: "trousers-beach", colors: { Trousers: "cream", cream: "cream", Skin: "gold", red: null }, without: FEET },
  "trousers-fallenTrousers": { part: "trousers-beach", colors: { Trousers: "#ffffff", cream: "red", red: null }, without: FEET },
} as const satisfies Readonly<Record<string, Under>>;

/** By the name of the part as in the looks' lists. What is not here is all in the file of shapes. */
export const OVER: Readonly<Record<BodyId, Readonly<Record<string, Under>>>> = {
  man: {
    ...SHORTS,
    "head-chickenSuit": { part: "head-farmer", colors: { Hat: null, Band: null, Hair: null } },
    "top-chickenSuit": { part: "top-hoodie", colors: { Top: "cream" }, without: TRUNK },
    "top-gimpSuit": inRubber("top-beach", "Skin", "Top"),
    "trousers-gimpSuit": inRubber("trousers-suit", "Trousers", "Ink"),
    "top-figLeaf": inSkin("top-beach", "Top"),
    "top-tomatoBikini": inSkin("top-beach", "Top"),
  },
  woman: {
    ...SHORTS,
    "head-chickenSuit": { part: "head-adventurer", colors: { Hair: null } },
    "top-chickenSuit": { part: "top-suit", colors: { Top: "cream", cream: "cream" }, without: TRUNK },
    "top-gimpSuit": inRubber("top-formal", "Skin", "Top", "gold"),
    "trousers-gimpSuit": inRubber("trousers-suit", "Trousers", "Skin", "Ink"),
    "top-figLeaf": inSkin("top-formal", "Top", "gold"),
    "top-tomatoBikini": inSkin("top-formal", "Top", "gold"),
  },
};

/** The bone that holds each corner the most, by its place in the skeleton. */
function heldBy({ attributes: { skinIndex, skinWeight } }: BufferGeometry, corner: number): number {
  let most = 0;
  for (const slot of [1, 2, 3]) if ((skinWeight?.getComponent(corner, slot) ?? 0) > (skinWeight?.getComponent(corner, most) ?? 0)) most = slot;
  return skinIndex?.getComponent(corner, most) ?? 0;
}

/** The same pieces without the triangles that hang on these bones. A piece's triangles share no corners. */
export function withoutBones(pieces: readonly Piece[], isGone: (bone: number) => boolean): readonly Piece[] {
  return pieces.map(({ color, geometry }) => {
    const kept = Array.from({ length: geometry.getAttribute("position").count / 3 }, (_, triangle) => triangle * 3).filter((first) => ![0, 1, 2].every((corner) => isGone(heldBy(geometry, first + corner))));
    const rest = geometry.clone();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const { array, itemSize, normalized } = attribute as BufferAttribute;
      const values = kept.flatMap((first) => Array.from(array.subarray(first * itemSize, (first + 3) * itemSize)));
      rest.setAttribute(name, new BufferAttribute(new (array.constructor as new (values: readonly number[]) => typeof array)(values), itemSize, normalized));
    }
    return { color, geometry: rest };
  });
}

/** What of a pack's part shows under a rare one. */
function under(own: (part: string) => readonly Piece[], bones: readonly string[], { part, colors, without }: Under): readonly Piece[] {
  const painted = own(part).flatMap(({ color, geometry }) => {
    const now = colors[color];
    return now === null ? [] : [{ color: now ?? color, geometry }];
  });
  return without ? withoutBones(painted, (bone) => without.test(bones[bone] ?? "")) : painted;
}

/** The file of rare shapes: its pieces by name, none for a name it does not have. */
export type RareShapes = (name: string) => readonly Piece[];
/** What one body brings: its own parts, and the names of its bones in order. */
export interface Wearer {
  readonly id: BodyId;
  readonly pieces: (part: string) => readonly Piece[];
  readonly bones: readonly string[];
  /** How high its legs begin, in meters. */
  readonly hips: number;
}

/** One rare head, top or pair of trousers, named as in the looks' lists. */
export function rarePieces(wearer: Wearer, shapes: RareShapes, name: string): readonly Piece[] {
  const base = OVER[wearer.id][name];
  return [...(base ? under(wearer.pieces, wearer.bones, base) : []), ...shapes(name), ...shapes(`${wearer.id}-${name}`)];
}

/** Everything a look puts on before its extra, by list. */
export type Dressed = Readonly<Record<"head" | "top" | "trousers", readonly Piece[]>>;

const triangle = new Triangle();
const probe = new Vector3();
/** Where a line along one axis last leaves what is worn: along +y the top of a head, along -z a back. `across` are the line's two other places, in the order x, y, z. */
function leaves(pieces: readonly Piece[], axis: "y" | "z", sign: 1 | -1, [a, b]: readonly [number, number]): number | null {
  let furthest: number | null = null;
  for (const { geometry } of pieces) {
    const { count } = geometry.getAttribute("position");
    for (let corner = 0; corner < count; corner += 3) {
      const places = [triangle.a, triangle.b, triangle.c].map((point, index) => point.fromBufferAttribute(geometry.getAttribute("position"), corner + index));
      const heights = places.map((point) => point[axis]);
      // Laid flat along the axis, the triangle either holds the line or does not.
      for (const point of places) point[axis] = 0;
      const shares = triangle.getBarycoord(axis === "y" ? probe.set(a, 0, b) : probe.set(a, b, 0), probe);
      if (!shares || Math.min(shares.x, shares.y, shares.z) < -1e-6) continue;
      const at = shares.x * (heights[0] ?? 0) + shares.y * (heights[1] ?? 0) + shares.z * (heights[2] ?? 0);
      if (furthest === null || sign * at > sign * furthest) furthest = at;
    }
  }
  return furthest;
}

/** A hair beside the middle, where the two halves of most parts meet. */
const MIDDLE = 0.003;
const topOf = ({ head }: Dressed, z: number): Vector3 => new Vector3(0, leaves(head, "y", 1, [MIDDLE, z]) ?? 1.85, z);
const backAt = (pieces: readonly Piece[], y: number): Vector3 => new Vector3(0, y, leaves(pieces, "z", -1, [MIDDLE, y]) ?? -0.08);
/** The highest there is, however thin: a halo clears a witch's hat. */
function peakOf({ head }: Dressed): Vector3 {
  const heights = head.flatMap(({ geometry }) => Array.from({ length: geometry.getAttribute("position").count }, (_, corner) => geometry.getAttribute("position").getY(corner)));
  return new Vector3(0, heights.reduce((most, height) => Math.max(most, height), 0), 0.045);
}

const SHOULDER_BLADES = 1.36;
/** The shapes each extra is, and where on this outfit each goes. A shape stands at the origin and hangs on its own bone. */
const PLACED: Readonly<Record<ExtraId, readonly { readonly shape: string; readonly at: (worn: Dressed, wearer: Wearer) => Vector3 }[]>> = {
  unicornHorn: [{ shape: "unicornHorn", at: (worn) => topOf(worn, 0.12) }],
  // Made where it goes: a leg's length is the body's, and nothing is worn there.
  pegLeg: [{ shape: "pegLeg", at: () => new Vector3() }],
  plunger: [{ shape: "plunger", at: (worn) => topOf(worn, 0.045) }],
  haloWings: [
    { shape: "halo", at: peakOf },
    { shape: "wings", at: ({ top }) => backAt(top, SHOULDER_BLADES) },
  ],
  underpantsHat: [{ shape: "underpantsHat", at: (worn) => topOf(worn, 0.045) }],
  // On the seat and no lower, so that nothing of it shows between the legs from the front.
  whoopee: [{ shape: "whoopee", at: ({ top, trousers }, { hips }) => backAt([...top, ...trousers], hips + 0.02) }],
};
/** The left leg from the knee down gives way to the peg leg. */
const PEGGED = /^(LowerLegL|FootL|PTL)$/;

/** Everything worn, with the one small thing over it, if there is one. */
export function withExtra(worn: Dressed, extra: ExtraId | null, wearer: Wearer, shapes: RareShapes): readonly Piece[] {
  const { bones, id } = wearer;
  const all = [...worn.head, ...worn.top, ...worn.trousers];
  if (extra === null) return all;
  const left = extra === "pegLeg" ? withoutBones(all, (bone) => PEGGED.test(bones[bone] ?? "")) : all;
  const added = PLACED[extra].flatMap(({ shape, at }) => {
    const spot = at(worn, wearer);
    return [...shapes(`extra-${shape}`), ...shapes(`${id}-extra-${shape}`)].map(({ color, geometry }) => ({ color, geometry: geometry.clone().translate(spot.x, spot.y, spot.z) }));
  });
  return [...left, ...added];
}
