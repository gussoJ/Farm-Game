import { isReady } from "../../../shared/field";
import { neighborsOf, qualityPoints } from "../../../shared/soil";
import type { CropId, DefenseId, Sowable, Tile } from "../../../shared/state";
import { LIKES, QUALITY, SOIL } from "../../../shared/tuning";
import type { Pixel } from "../scene/stage";
import { CROP_NAMES, GUARD_NAMES } from "../names";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import { placeAbove } from "./worldSigns";

/** How far below the tile's middle the line sits, in pixels. Below, so it never meets the signs over heads. */
const UNDER_TILE = 44;
const SOIL_WORDS = ["Tired soil", "Plain soil", "Dark soil", "Rich soil"] as const;
/** Without seeds in hand the words wait, as a hover card does, until the pointer rests on one tile this long, in milliseconds. */
const REST_MS = 500;

export interface TileLine {
  /** From 0 (tired) to 3 (rich). */
  readonly soil: number;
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
}

const isCrop = (sowable: Sowable): sowable is CropId => sowable in LIKES;

/** What is worth knowing about a tile: of the crop on it, else of the seeds in hand, if any. */
export function tileLine(tiles: readonly Tile[], tile: number, inHand: Sowable | null): TileLine | null {
  const here = tiles[tile];
  if (!here) return null;
  const crop = here.crop ?? (here.guard === null && inHand !== null && isCrop(inHand) ? inHand : null);
  const growing = here.crop !== null && !isReady(here);
  const good = growing && qualityPoints(tiles, tile) >= QUALITY.good;
  const richer = growing && !good && qualityPoints(tiles.with(tile, { ...here, soil: SOIL.most }), tile) >= QUALITY.good;
  if (!crop) return { soil: here.soil, neighbors: null, tires: false, dry: false, good, richer };
  const wants: CropId | DefenseId = LIKES[crop];
  const liked = neighborsOf(tile).some((side) => tiles[side]?.crop === wants || tiles[side]?.guard?.kind === wants);
  return { soil: here.soil, neighbors: { liked, wants }, tires: here.last === crop, dry: growing && here.dry, good, richer };
}

export const plural = (kind: CropId | DefenseId): string => (isCrop(kind) ? CROP_NAMES[kind].many : GUARD_NAMES[kind]);

/** The words after the clods. Soil is said by the clods, and in words only for screen readers. */
export function lineWords({ neighbors, tires, dry, richer }: TileLine): string {
  const parts = [
    neighbors && (neighbors.liked ? `Likes the ${plural(neighbors.wants)}` : `Wants ${plural(neighbors.wants)} beside it`),
    dry && "Missed a watering",
    richer && "Rich soil would make it good",
    tires && "Same as last time, tires the soil",
  ];
  return parts.filter((part): part is string => typeof part === "string").join(". ");
}

/** One small line by the tile under the pointer: the clods at once, the words while sowing or once the pointer rests. */
export function createTileLine() {
  const sign = element("#tile-line", HTMLElement);
  const clods = element("#tile-line .clods", HTMLElement);
  const words = element("#tile-line .words", HTMLElement);
  const draw = onChange<string>((key) => {
    const [soil = "0", liked = "", good = "", text = ""] = key.split("|");
    clods.dataset["soil"] = soil;
    sign.dataset["good"] = good;
    clods.setAttribute("aria-label", `${SOIL_WORDS[Number(soil)] ?? ""}${good === "true" ? ", set to ripen good" : ""}`);
    sign.dataset["liked"] = liked;
    setText(words, text);
  });
  let restingOn: number | null = null;
  let restingSince = 0;
  return (line: TileLine | null, at: Pixel | null, tile: number | null, isSowing: boolean): void => {
    sign.classList.toggle("shown", line !== null && at !== null);
    const now = performance.now();
    if (tile !== restingOn) [restingOn, restingSince] = [tile, now];
    sign.classList.toggle("rested", isSowing || now - restingSince >= REST_MS);
    if (!line || !at) return;
    draw(`${line.soil}|${Boolean(line.neighbors?.liked && !line.tires)}|${line.good}|${lineWords(line)}`);
    placeAbove(sign, { x: at.x, y: at.y + UNDER_TILE + sign.offsetHeight }, 0);
  };
}
