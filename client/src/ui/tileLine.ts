import { isReady } from "../../../shared/field";
import { neighborsOf, qualityPoints } from "../../../shared/soil";
import type { CropId, DefenseId, Sowable, Tile } from "../../../shared/state";
import { LIKES, QUALITY, SOIL } from "../../../shared/tuning";
import type { Pixel } from "../scene/stage";
import { CROP_NAMES, GUARD_NAMES } from "../names";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import { type Advice, type TipMemory, tipMemory } from "./tipMemory";
import { placeAbove } from "./worldSigns";

/** How far below the tile's middle the line sits, in pixels. Below, so it never meets the signs over heads. */
const UNDER_TILE = 44;
const SOIL_WORDS = ["Tired soil", "Plain soil", "Dark soil", "Rich soil"] as const;
/** The words wait, as a hover card does, until the pointer rests on one tile this long, in milliseconds. */
const REST_MS = 500;
/** While planting, an advice is said in words this many times. After that it is a small mark, with the words behind it. */
export const ADVICE_TIMES = 3;
/** Words that were up this long were there to be read, in milliseconds. A glance in passing is no meeting. */
export const READ_MS = 800;

export interface TileLine {
  /** From 0 (tired) to 3 (rich). */
  readonly soil: number;
  /** The crop the line speaks of: the one growing here, else the one in hand. */
  readonly crop: CropId | null;
  /** Only for crops: the neighbor the crop likes, and whether one is there. */
  readonly neighbors: { readonly liked: boolean; readonly wants: CropId | DefenseId } | null;
  /** The same crop grew here last time, so picking it again tires the soil. */
  readonly tires: boolean;
  /** The crop here went a night without water, so it misses the watering point. */
  readonly dry: boolean;
  /** The crop here is still growing, and as things stand it will ripen good or better. */
  readonly good: boolean;
  /** The crop here is still growing and is not set to ripen good, but would be on rich soil. */
  readonly richer: boolean;
  /** The crop here comes from a golden seed, or the next one planted will. */
  readonly golden: boolean;
}

const isCrop = (sowable: Sowable): sowable is CropId => sowable in LIKES;

/** What is worth knowing about a tile: of the crop on it, else of the seeds in hand, if any. `isGolden`: the next of those is a golden one. */
export function tileLine(tiles: readonly Tile[], tile: number, inHand: Sowable | null, isGolden = false): TileLine | null {
  const here = tiles[tile];
  if (!here) return null;
  const crop = here.crop ?? (here.guard === null && inHand !== null && isCrop(inHand) ? inHand : null);
  const growing = here.crop !== null && !isReady(here);
  const golden = here.crop ? growing && here.golden === true : isGolden && crop !== null;
  const good = growing && (golden || qualityPoints(tiles, tile) >= QUALITY.good);
  const richer = growing && !good && qualityPoints(tiles.with(tile, { ...here, soil: SOIL.most }), tile) >= QUALITY.good;
  if (!crop) return { soil: here.soil, crop: null, neighbors: null, tires: false, dry: false, good, richer, golden };
  const wants: CropId | DefenseId = LIKES[crop];
  const liked = neighborsOf(tile).some((side) => tiles[side]?.crop === wants || tiles[side]?.guard?.kind === wants);
  return { soil: here.soil, crop, neighbors: { liked, wants }, tires: here.last === crop, dry: growing && here.dry, good, richer, golden };
}

export const plural = (kind: CropId | DefenseId): string => (isCrop(kind) ? CROP_NAMES[kind].many : GUARD_NAMES[kind]);

/** The one thing the line says: a warning, or one of the advices. `icon` is the game's picture for its mark. */
export interface Said {
  readonly kind: "dry" | "golden" | Advice;
  readonly words: string;
  readonly icon: string;
}

/**
 * What is said after the clods: one sentence, the most pressing one. A warning that can still be mended today first,
 * then a mistake about to be made, then what would help, and last what is already well.
 */
export function said({ crop, neighbors, tires, dry, richer, golden }: TileLine): Said | null {
  // Nothing the others say can change how it ripens.
  if (golden) return { kind: "golden", words: "Golden seed. It ripens golden anywhere", icon: "quality-golden.png" };
  if (dry) return { kind: "dry", words: "Missed a watering", icon: "water.svg" };
  if (tires && crop) return { kind: "tires", words: "Same as last time, tires the soil", icon: `${crop}.png` };
  if (neighbors && !neighbors.liked) return { kind: "wants", words: `Wants ${plural(neighbors.wants)} beside it`, icon: `${neighbors.wants}.png` };
  if (richer) return { kind: "richer", words: "Rich soil would make it good", icon: "compost.png" };
  return neighbors ? { kind: "likes", words: `Likes the ${plural(neighbors.wants)}`, icon: `${neighbors.wants}.png` } : null;
}

const isAdvice = (kind: Said["kind"]): kind is Advice => kind !== "dry" && kind !== "golden";

/**
 * How the sentence shows. With seeds in hand a warning is always in words, and an advice until it was met ADVICE_TIMES
 * times; after that it is a mark, and its words come when the pointer rests. Without seeds everything waits for the rest.
 */
export function showAs(kind: Said["kind"], isSowing: boolean, rested: boolean, met: number): "words" | "mark" | "none" {
  if (!isSowing) return rested ? "words" : "none";
  return kind === "dry" || kind === "golden" || met < ADVICE_TIMES || rested ? "words" : "mark";
}

/**
 * Counts how often each advice was met. Call it every frame with the advice now up in words, or null, and the time in
 * milliseconds. One showing is one meeting however long it lasts, so a row planted under the same advice counts once.
 */
export function createMeetings(memory: Pick<TipMemory, "meet">) {
  let reading: { readonly advice: Advice; readonly since: number } | null = null;
  return (advice: Advice | null, now: number): void => {
    if (reading?.advice === advice) return;
    if (reading && now - reading.since >= READ_MS) memory.meet(reading.advice);
    reading = advice ? { advice, since: now } : null;
  };
}

/** One small line by the tile under the pointer: the clods at once, then one sentence, or the mark it became. */
export function createTileLine(memory: TipMemory = tipMemory()) {
  const sign = element("#tile-line", HTMLElement);
  const clods = element("#tile-line .clods", HTMLElement);
  const mark = element("#tile-line .mark img", HTMLImageElement);
  const words = element("#tile-line .words", HTMLElement);
  const meet = createMeetings(memory);
  const draw = onChange<string>((key) => {
    const [soil = "0", good = "", kind = "", shows = "", icon = "", text = ""] = key.split("|");
    clods.dataset["soil"] = soil;
    sign.dataset["good"] = good;
    clods.setAttribute("aria-label", `${SOIL_WORDS[Number(soil)] ?? ""}${good === "true" ? ", set to ripen good" : ""}`);
    sign.dataset["says"] = kind;
    sign.dataset["shows"] = shows;
    // The mark stands for the words, so a screen reader still gets them.
    if (icon) Object.assign(mark, { src: `/assets/icons/${icon}`, alt: text });
    setText(words, shows === "words" ? text : "");
  });
  let restingOn: number | null = null;
  let restingSince = 0;
  return (line: TileLine | null, at: Pixel | null, tile: number | null, isSowing: boolean): void => {
    sign.classList.toggle("shown", line !== null && at !== null);
    const now = performance.now();
    if (tile !== restingOn) [restingOn, restingSince] = [tile, now];
    const say = line && at ? said(line) : null;
    const met = say && isAdvice(say.kind) ? memory.met(say.kind) : 0;
    const shows = say ? showAs(say.kind, isSowing, now - restingSince >= REST_MS, met) : "none";
    // Only words the line put up unasked count: the ones a player waited for were wanted.
    meet(say && isAdvice(say.kind) && isSowing && met < ADVICE_TIMES ? say.kind : null, now);
    if (!line || !at) return;
    draw(`${line.soil}|${line.good}|${say?.kind ?? ""}|${shows}|${say?.icon ?? ""}|${say?.words ?? ""}`);
    placeAbove(sign, { x: at.x, y: at.y + UNDER_TILE + sign.offsetHeight }, 0);
  };
}
