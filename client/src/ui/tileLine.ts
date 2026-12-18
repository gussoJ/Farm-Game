import { neighborsOf } from "../../../shared/soil";
import type { CropId, DefenseId, Sowable, Tile } from "../../../shared/state";
import { LIKES } from "../../../shared/tuning";
import type { Pixel } from "../scene/stage";
import { CROP_NAMES, GUARD_NAMES } from "../names";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import { placeAbove } from "./worldSigns";

/** How far below the tile's middle the line sits, in pixels. Below, so it never meets the signs over heads. */
const UNDER_TILE = 44;
const SOIL_WORDS = ["Tired soil", "Plain soil", "Good soil", "Rich soil"] as const;

export interface TileLine {
  /** From 0 (tired) to 3 (rich). */
  readonly soil: number;
  /** Only for crops: the neighbor the crop likes, and whether one is there. */
  readonly neighbors: { readonly liked: boolean; readonly wants: CropId | DefenseId } | null;
  /** The same crop grew here last time, so picking it again tires the soil. */
  readonly tires: boolean;
}

const isCrop = (sowable: Sowable): sowable is CropId => sowable in LIKES;

/** What is worth knowing about a tile before putting `what` on it. */
export function tileLine(tiles: readonly Tile[], tile: number, what: Sowable): TileLine | null {
  const here = tiles[tile];
  if (!here) return null;
  if (!isCrop(what)) return { soil: here.soil, neighbors: null, tires: false };
  const wants: CropId | DefenseId = LIKES[what];
  const liked = neighborsOf(tile).some((side) => tiles[side]?.crop === wants || tiles[side]?.guard?.kind === wants);
  return { soil: here.soil, neighbors: { liked, wants }, tires: here.last === what };
}

const plural = (kind: CropId | DefenseId): string => (isCrop(kind) ? CROP_NAMES[kind].many : GUARD_NAMES[kind]);

/** The words after the clods. Soil is said by the clods, and in words only for screen readers. */
export function lineWords({ neighbors, tires }: TileLine): string {
  const parts = [
    neighbors && (neighbors.liked ? `Likes the ${plural(neighbors.wants)}` : `Wants ${plural(neighbors.wants)} beside it`),
    tires && "Same as last time, tires the soil",
  ];
  return parts.filter((part): part is string => typeof part === "string").join(". ");
}

/** One small line by the tile pointed at, only while seeds or compost are in hand. */
export function createTileLine() {
  const sign = element("#tile-line", HTMLElement);
  const clods = element("#tile-line .clods", HTMLElement);
  const words = element("#tile-line .words", HTMLElement);
  const draw = onChange<string>((key) => {
    const [soil = "0", liked = "", text = ""] = key.split("|");
    clods.dataset["soil"] = soil;
    clods.setAttribute("aria-label", SOIL_WORDS[Number(soil)] ?? "");
    sign.dataset["liked"] = liked;
    setText(words, text);
  });
  return (line: TileLine | null, at: Pixel | null): void => {
    sign.classList.toggle("shown", line !== null && at !== null);
    if (!line || !at) return;
    draw(`${line.soil}|${Boolean(line.neighbors?.liked && !line.tires)}|${lineWords(line)}`);
    placeAbove(sign, { x: at.x, y: at.y + UNDER_TILE + sign.offsetHeight }, 0);
  };
}
