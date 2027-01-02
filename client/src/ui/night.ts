import { type Drop, isDrop, isWanted } from "../../../shared/rare";
import type { NightView, View } from "../../../shared/snapshot";
import { entranceById, type EntranceId, isOpen } from "../../../shared/world";
import { DROP_ICONS } from "../names";
import type { Pixel } from "../scene/stage";
import { distance, type EliteId, nearest, type NightKind, type Phase, type Player, type Point } from "../../../shared/state";
import { CROW, MOLE, SLUG } from "../../../shared/tuning";
import { capital } from "./bookWords";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import type { Pointer } from "./partnerArrow";
import { apart, createPointers } from "./pointers";

/** Names and screen directions of the ways in, in degrees clockwise from the right. Up on the screen is north. */
const WAYS_IN: Readonly<Record<EntranceId, { readonly name: string; readonly angle: number }>> = {
  west: { name: "west", angle: 180 },
  southWest: { name: "south west", angle: 135 },
  south: { name: "south", angle: 90 },
  gate: { name: "east gate", angle: 0 },
  east: { name: "east", angle: 0 },
  north: { name: "north", angle: -90 },
  paddockWest: { name: "west of the paddock", angle: 90 },
  paddockEast: { name: "east of the paddock", angle: 90 },
  road: { name: "road", angle: 0 },
  plough: { name: "old plough", angle: 0 },
  fieldEast: { name: "far end of the east field", angle: 0 },
  woods: { name: "woods", angle: 180 },
  woodsNorth: { name: "north of the woods", angle: 180 },
  barn: { name: "barn", angle: -90 },
  mill: { name: "windmill", angle: -90 },
};
const KIND_NAMES: Readonly<Record<NightKind, string>> = { swarm: "A swarm", pincer: "A pincer", raid: "A raid", hunt: "A hunt", siege: "A siege", dig: "A dig night" };
const ELITE_NAMES: Readonly<Record<EliteId, string>> = { ironback: "Old Ironback", queen: "The Magpie Queen" };
const and = (words: readonly string[]): string => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}` : (words[0] ?? ""));

export interface WaveLine {
  readonly text: string;
  /** Where the enemies come in, while that is news. */
  readonly from: string | null;
  /** Which way to point for `from`, in degrees clockwise from the right. */
  readonly angle: number | null;
  readonly loud: boolean;
}

/** With more than one way in, the marks at the screen's edges show where, so the line has no arrow. At dusk it names whoever comes besides slugs and crows too, and who comes by another way. */
function fromWords(ways: readonly EntranceId[], brings: readonly string[] = [], elsewhere?: string): Pick<WaveLine, "from" | "angle"> {
  const here = brings.filter((each) => each !== elsewhere);
  const coming = here.length > 0 ? `: ${and(here)}` : "";
  const others = elsewhere ? `. ${capital(elsewhere)} from elsewhere` : "";
  return { from: `From the ${and(ways.map(wayName))}${coming}${others}`, angle: ways.length === 1 && ways[0] ? WAYS_IN[ways[0]].angle : null };
}

const wayName = (way: EntranceId): string => WAYS_IN[way].name;
/** How far above a way in that can be seen its mark floats, in pixels. */
const MARK_LIFT = 56;

/** One line under the clock: the kind of night at dusk, then which wave of how many, louder with its way in just before it comes. */
export function waveLine(phase: Phase, tonight: NightView | null): WaveLine | null {
  if (!tonight || (phase !== "dusk" && phase !== "night")) return null;
  const { waves, next, from, ways, warning, kind, elite, brings, elsewhere } = tonight;
  const text = elite ? `${KIND_NAMES[kind]}, and ${ELITE_NAMES[elite]} comes tonight` : `${KIND_NAMES[kind]} tonight`;
  if (phase === "dusk") return { text, ...fromWords(ways, brings, elsewhere), loud: true };
  if (warning) return { text: `Wave ${next + 1} of ${waves}`, ...fromWords(from), loud: true };
  return { text: `Wave ${Math.max(1, next)} of ${waves}`, from: null, angle: null, loud: false };
}

/** A night comes in by two ways at most, and one more is room to spare. */
const MOST_WAYS = 3;
/** With more enemies than this, there is always one to find without help. */
const FEW = 3;
/** Closer than this to the partner, and the partner sees it. In meters. */
const PARTNER_SEES = 6;

export interface NightNews {
  readonly kind: "left" | "leaving" | "dawn";
  readonly text: string;
}

const count = (many: number, name: string): string => `${many} ${name}${many === 1 ? "" : "s"}`;

/** Where the night stands, when that cannot be seen on the farm: how it is ending. A lull between two waves has nothing to say. */
export function nightNews(view: View): NightNews | null {
  const { phase, slugs, crows, beetles, spitters, moles, harvesters, slugsToCome, crowsToCome } = view;
  if (phase !== "night") return null;
  const enemies = [...slugs, ...crows, ...beetles, ...spitters, ...moles, ...harvesters];
  // The others never leave full: they are here until they are gone.
  const isClear = [...slugs, ...crows].every(({ full }) => full) && beetles.length + spitters.length + moles.length + harvesters.length === 0;
  if (slugsToCome + crowsToCome > 0) return null;
  if (enemies.length === 0) return { kind: "dawn", text: "All clear. Dawn is near" };
  if (isClear) return { kind: "leaving", text: enemies.length === 1 ? "The last one is leaving" : "The last ones are leaving" };
  const groups: readonly (readonly [number, string])[] = [[slugs.length, "slug"], [crows.length, "crow"], [beetles.length, "beetle"], [spitters.length, "spitter"], [moles.length, "mole"], [harvesters.length, "harvester"]];
  return { kind: "left", text: `${and(groups.filter(([many]) => many > 0).map(([many, name]) => count(many, name)))} left` };
}

export interface Lost extends Point {
  readonly id: number;
  readonly enemy: "slug" | "crow" | "mole" | "harvester" | "loaded";
  /** At a crop right now, where its ring cannot be seen, or a harvester pest wherever it is. */
  readonly thief?: true;
}

/** The last few enemies, as far as the partner does not see them. Whoever has eaten leaves by itself and is not worth a walk. */
export function lastEnemies(view: View, partner: Point | undefined): readonly Lost[] {
  if (nightNews(view)?.kind !== "left") return [];
  const enemies = [...view.slugs.map((slug) => ({ ...slug, enemy: "slug" as const })), ...view.crows.map((crow) => ({ ...crow, enemy: "crow" as const }))];
  const hungry = [...enemies.filter(({ full }) => !full), ...view.moles.map((mole) => ({ ...mole, enemy: "mole" as const }))];
  if (hungry.length > FEW) return [];
  return hungry.filter((enemy) => isAlone(enemy, partner)).map(({ id, enemy, x, z }) => ({ id, enemy, x, z }));
}

const isAlone = (enemy: Point, partner: Point | undefined): boolean => !partner || distance(enemy, partner) > PARTNER_SEES;

/** Every mole on the farm that nobody sees, while it digs too: it blinks for a second, too short to walk there then. */
function mounds({ moles, land }: View, partner: Point | undefined, isInView: (spot: Point) => boolean): readonly Lost[] {
  return moles.filter((each) => isOpen(each, land) && isAlone(each, partner) && !isInView(each)).map(({ id, x, z }) => ({ id, enemy: "mole", x, z }));
}

/** The closest crow with a crop marked that `isInView` does not see. It steals within seconds, so it is worth an arrow even if the partner is near it. */
function closestCrow(view: View, self: Point, isInView: (spot: Point) => boolean): readonly Lost[] {
  const crow = nearest(self, view.crows.filter((each) => each.target !== null && !each.full && each.act !== "flee" && !isInView(each)));
  return crow ? [{ id: crow.id, enemy: "crow", x: crow.x, z: crow.z }] : [];
}

/** Every pest taking a crop that `isInView` does not see, the one nearest done first: its ring is off the screen, so an arrow stands in. */
function thieves(view: View, isInView: (spot: Point) => boolean): readonly Lost[] {
  const eating = view.slugs.filter(({ act }) => act === "eat").map(({ id, x, z, meal, since }) => ({ id, enemy: "slug" as const, x, z, share: Math.max(meal, since) / SLUG.eatSeconds }));
  const pecking = view.crows.filter(({ act }) => act === "peck").map(({ id, x, z, since }) => ({ id, enemy: "crow" as const, x, z, share: since / CROW.peckSeconds }));
  const blinking = view.moles.filter(({ act, goal }) => act === "blink" && goal !== null && "tile" in goal).map(({ id, x, z, since }) => ({ id, enemy: "mole" as const, x, z, share: since / MOLE.blinkSeconds }));
  return [...eating, ...pecking, ...blinking].filter((each) => !isInView(each)).sort((a, b) => b.share - a.share).map(({ id, enemy, x, z }) => ({ id, enemy, x, z, thief: true }));
}

/** Every harvester pest that `isInView` does not see, from the moment it comes until it is gone: the one thing to drop everything for. */
function runners({ harvesters }: View, isInView: (spot: Point) => boolean): readonly Lost[] {
  return harvesters.filter((each) => !isInView(each)).map(({ id, x, z, loaded }) => ({ id, enemy: loaded ? "loaded" : "harvester", x, z, thief: true }));
}

/** Every enemy worth an arrow right now, harvester pests and then other thieves first, each once. */
export function toPointAt(view: View, self: Point, partner: Point | undefined, isInView: (spot: Point) => boolean): readonly Lost[] {
  const others = [...closestCrow(view, self, isInView), ...mounds(view, partner, isInView), ...lastEnemies(view, partner).filter((each) => !isInView(each))];
  return others.reduce<readonly Lost[]>((all, each) => (all.some(({ id }) => id === each.id) ? all : [...all, each]), [...runners(view, isInView), ...thieves(view, isInView)]);
}

/** What pests dropped that `isInView` does not see: a crate, and the weapon while it would still make this player's better. The view is the player's own. */
export function dropsUnseen(view: View, isInView: (spot: Point) => boolean): readonly Drop[] {
  return view.finds.filter(isDrop).filter((drop) => (drop.kind === "ribbonCrate" || isWanted(view)) && !isInView(drop));
}

/** What the line under the clock says: the wave line, or how the night ends once every wave has come. */
function lineFor(view: View): WaveLine | null {
  const news = nightNews(view);
  if (news) return { text: news.text, from: null, angle: null, loud: false };
  return waveLine(view.phase, view.night);
}

/** A line under the clock, and arrows to enemies that cannot be seen, so nothing is eaten unnoticed and no night ends in a search. */
export function createNight() {
  const sign = element("#night-note", HTMLElement);
  const wave = element("#night-note .wave", HTMLElement);
  const from = element("#night-note .from", HTMLElement);
  const fromWords = element("#night-note .from span", HTMLElement);
  const arrow = element("#night-note .from svg", SVGElement);
  const said = element("#night-said", HTMLElement);
  const arrows = createPointers("#enemy-arrow", FEW);
  // A weapon and a crate may lie there at once.
  const toDrop = createPointers("#rare-arrow", 2);
  const marks = createPointers("#way-mark", MOST_WAYS);
  // Said once per change, because counting down every kill would talk over the fight.
  const say = onChange<string>((words) => {
    setText(said, words);
  });
  return (view: View, self: Player, partner: Player | undefined, pointAt: (spot: Point, isUrgent?: boolean) => Pointer | null, screenAt: (spot: Point) => Pixel): void => {
    const ways = view.phase === "dusk" ? (view.night?.ways ?? []) : [];
    marks(ways.map((way) => {
      const at = entranceById(way);
      const seen = screenAt(at);
      return { pointer: pointAt(at) ?? { x: seen.x, y: seen.y - MARK_LIFT, turn: 90 }, text: wayName(way) };
    }));
    const line = lineFor(view);
    sign.classList.toggle("shown", line !== null);
    sign.classList.toggle("loud", line?.loud === true);
    if (line) {
      setText(wave, line.text);
      setText(fromWords, line.from ?? "");
      from.hidden = line.from === null;
      arrow.style.display = line.angle === null ? "none" : "";
      if (line.angle !== null) arrow.style.rotate = `${line.angle}deg`;
    }
    say(line?.loud ? `${line.text}. ${line.from ?? ""}` : "");
    const isUp = view.phase === "night" && self.hp > 0;
    const isInView = (spot: Point) => pointAt(spot) === null;
    toDrop((isUp ? dropsUnseen(view, isInView) : []).flatMap((drop) => {
      const pointer = pointAt(drop);
      return pointer ? [{ pointer, icon: DROP_ICONS[drop.kind] }] : [];
    }));
    const marked = isUp ? toPointAt(view, self, partner, isInView) : [];
    arrows(apart(marked.flatMap(({ enemy, thief, ...spot }) => {
      const pointer = pointAt(spot, thief);
      return pointer ? [{ pointer, icon: enemy, danger: thief === true }] : [];
    })));
  };
}
