import { canAfford } from "../../../shared/crafting";
import { vanHasLeft } from "../../../shared/bell";
import { isOrderMet } from "../../../shared/economy";
import { isReady, tileCenter } from "../../../shared/field";
import { hasCropsFor, stoveStage } from "../../../shared/kitchen";
import type { View } from "../../../shared/snapshot";
import { type CropId, type DefenseId, distance, type GameEvent, nearest, type Player, type Point, type Slot, type Tile, type Tool } from "../../../shared/state";
import { inStock } from "../../../shared/structures";
import { COMPOST, COMPOST_HEAP, DEFENSES, KITCHEN, LIKES, PLAYER_SLOTS, WELL, WORKBENCH } from "../../../shared/tuning";
import { isWeapon } from "../../../shared/weapons";
import { BUILD_NAMES, CROP_NAMES, DISH_NAMES, GUARD_NAMES, SEED_NAMES } from "../names";
import { suggestRecipe, underWay } from "../recipe";
import { BUILDABLES, isBuildable } from "../toolbelt";

/** Every mechanic a lesson teaches, in the order a new player meets them on day 1. */
export const LESSONS = ["walk", "sprint", "plant", "water", "harvest", "chop", "cook", "deliver", "bell", "craft", "build", "shoot", "dodge", "ping", "revive", "finds", "compost", "guards", "soil", "neighbors"] as const;
export type Lesson = (typeof LESSONS)[number];

/** One short line with one key, next to what it is about. `at` is null for the player's own spot. */
export interface LessonLine {
  readonly lesson: Lesson;
  readonly key: string;
  readonly text: string;
  readonly at: Point | null;
}

export interface LessonContext {
  readonly tool: Tool;
  /** Lessons done, and enemies met as `met-slug` and `met-crow`. */
  readonly learned: ReadonlySet<string>;
}

/** Phase 3's lessons, one new one a day from day 2, and each only once it matters. */
const FROM_DAY: Partial<Record<Lesson, number>> = { finds: 2, compost: 3, guards: 4, soil: 5, neighbors: 6 };
/** Lessons that only tell something. Shown once to the end, they count as learned. */
export const TELLING: readonly Lesson[] = ["guards", "neighbors"];

const cropsName = (crop: CropId): string => CROP_NAMES[crop].many.replace(/^./, (first) => first.toUpperCase());

/** A crop and the neighbor it likes, both with seeds at hand. */
function likedPair({ seeds }: View): readonly [CropId, CropId | DefenseId] | null {
  return (Object.entries(LIKES) as [CropId, CropId | DefenseId][]).find(([crop, liked]) => seeds[crop] > 0 && seeds[liked] > 0) ?? null;
}

/** Closer than this, an enemy is worth dodging, in meters. */
const DODGE_CLOSE = 3;

type Rule = (view: View, self: Player, tool: Tool) => LessonLine | null;
const line = (lesson: Lesson, key: string, text: string, at: Point | null = null): LessonLine => ({ lesson, key, text, at });
const spot = ({ x, z }: Point): Point => ({ x, z });

function nearestTile({ tiles }: View, self: Player, fits: (tile: Tile) => boolean): Point | undefined {
  return nearest(self, tiles.flatMap((tile, index) => (fits(tile) ? [tileCenter(index)] : [])));
}

/** With a hungry enemy this close, only the fight is worth a lesson. */
const FIGHT_NEAR = 8;
const AT_NIGHT: readonly Lesson[] = ["revive", "dodge", "shoot", "ping", "build"];
const IN_A_FIGHT: readonly Lesson[] = ["revive", "dodge", "shoot"];

/** Enemies still after something: all but slugs and crows that have eaten and are leaving. */
function hungry(view: View): readonly Point[] {
  const leaving = new Set([...view.slugs, ...view.crows].filter(({ full }) => full).map(({ id }) => id));
  return sightedEnemies(view).filter(({ id }) => !leaving.has(id));
}

/** A hungry enemy is close enough that only the fight matters. */
export const isInAFight = (view: View, self: Point): boolean => hungry(view).some((enemy) => distance(enemy, self) < FIGHT_NEAR);

const RULES: Readonly<Record<Lesson, Rule>> = {
  walk: () => line("walk", "WASD", "Walk around"),
  sprint: (view) => (view.phase === "day" ? line("sprint", "Shift", "Hold to run") : null),
  plant(view, self, tool) {
    const soil = nearestTile(view, self, (tile) => tile.crop === null);
    if (view.phase !== "day" || !soil || Object.values(view.seeds).every((count) => count === 0)) return null;
    return tool === "seeds" ? line("plant", "Click", "Plant seeds on bare soil", soil) : line("plant", "1", "Take the seeds");
  },
  water(view, self, tool) {
    const dry = nearestTile(view, self, (tile) => tile.crop !== null && !tile.watered && !isReady(tile));
    if (view.phase !== "day" || !dry) return null;
    if (self.water === 0) return line("water", "E", "Fill the can at the well", spot(WELL));
    return tool === "can" ? line("water", "Click", "Water the dry plant", dry) : line("water", "2", "Take the watering can");
  },
  harvest(view, self) {
    const ripe = nearestTile(view, self, isReady);
    return view.phase === "day" && ripe ? line("harvest", "E", "Harvest the ripe crop", ripe) : null;
  },
  chop(view, self) {
    const missing = Object.keys(DISH_NAMES).some((dish) => {
      const id = dish as keyof typeof DISH_NAMES;
      return underWay(view, id) < view.order[id] && hasCropsFor(view.crops, id);
    });
    if (view.phase !== "day" || self.carrying || !missing || isOrderMet(view)) return null;
    return line("chop", "E", "Hold at the board to chop", spot(KITCHEN.board));
  },
  cook(view, self) {
    if (view.phase !== "day") return null;
    if (self.carrying && !self.carrying.cooked) {
      const free = KITCHEN.stoves.find((_, index) => !view.stoves[index]);
      return free ? line("cook", "E", "Put it on a stove", spot(free)) : null;
    }
    const done = view.stoves.findIndex((pot) => pot !== null && stoveStage(pot.seconds) !== "cooking");
    const stove = KITCHEN.stoves[done];
    return !self.carrying && stove ? line("cook", "E", "Take the dish off", spot(stove)) : null;
  },
  deliver: (_view, self) => (self.carrying?.cooked ? line("deliver", "E", "Put the dish in the crate", spot(KITCHEN.crate)) : null),
  craft: (view) => (view.phase === "dusk" && canAfford(view, suggestRecipe(view)) ? line("craft", "E", "Make a weapon here", spot(WORKBENCH)) : null),
  build(view, _self, tool) {
    const item = BUILDABLES.find((each) => inStock(view, each) > 0 && (view.phase !== "night" || each === "wall"));
    if (!item) return null;
    return isBuildable(tool) ? line("build", "Click", `Place the ${BUILD_NAMES[tool]}`) : line("build", "4", `Take the ${BUILD_NAMES[item]}`);
  },
  shoot(view, _self, tool) {
    if (view.phase !== "night" || hungry(view).length === 0) return null;
    return isWeapon(tool) ? line("shoot", "Click", "Hold to shoot") : line("shoot", "3", "Take the Seed Shooter");
  },
  dodge: (view, self) => (hungry(view).some((enemy) => distance(enemy, self) < DODGE_CLOSE) ? line("dodge", "Space", "Dodge out of the way") : null),
  bell: (view) => (vanHasLeft(view) ? line("bell", "E", "Ring for the evening", spot(WELL)) : null),
  ping: (view) => (view.phase === "night" && view.day > 1 ? line("ping", "F", "Point things out") : null),
  finds(view, self) {
    const find = nearest(self, view.finds);
    return view.phase === "day" && find ? line("finds", "E", "Something lies here today", spot(find)) : null;
  },
  compost: (view) =>
    view.phase === "day" && Object.values(view.byproducts).some((count) => count >= COMPOST.byproducts)
      ? line("compost", "E", "Turn spare tops into compost here", spot(COMPOST_HEAP))
      : null,
  guards(view) {
    const guard = (Object.keys(DEFENSES) as DefenseId[]).find((kind) => view.seeds[kind] > 0);
    return view.phase === "day" && guard ? line("guards", "1", `${SEED_NAMES[guard]} seeds are behind key 1 too`) : null;
  },
  soil(view, self) {
    const tired = nearestTile(view, self, (tile) => tile.soil === 0 && tile.crop === null && !tile.guard);
    return view.phase === "day" && tired ? line("soil", "1", "Tired soil. Compost it, or plant something else", tired) : null;
  },
  neighbors(view) {
    const pair = likedPair(view);
    return view.phase === "day" && pair ? line("neighbors", "1", `${cropsName(pair[0])} grow better beside ${pair[1] in GUARD_NAMES ? GUARD_NAMES[pair[1] as DefenseId] : CROP_NAMES[pair[1] as CropId].many}`) : null;
  },
  revive(view, self) {
    const down = view.players.find(({ slot, hp }) => slot !== self.slot && hp === 0);
    return down ? line("revive", "E", `Hold by ${down.name} to help`, spot(down)) : null;
  },
};

/** Urgent ones first, then the story of day 1. */
const PRIORITY: readonly Lesson[] = ["walk", "revive", "dodge", "shoot", "deliver", "cook", "bell", "sprint", "plant", "water", "harvest", "chop", "craft", "build", "ping", "finds", "compost", "guards", "soil", "neighbors"];

/** The one lesson worth showing now, or null. Never two at once. */
export function lessonFor(view: View, self: Player, { tool, learned }: LessonContext): LessonLine | null {
  if (view.phase === "morning") return null;
  if (self.hp === 0) return learned.has("ping") ? null : line("ping", "F", "Call your partner for help");
  const open = PRIORITY.filter((lesson) => !learned.has(lesson) && view.day >= (FROM_DAY[lesson] ?? 1));
  const fitting = isInAFight(view, self) ? IN_A_FIGHT : view.phase === "night" ? AT_NIGHT : PRIORITY;
  const allowed = view.players.length < PLAYER_SLOTS.length ? open.filter((lesson) => lesson === "walk") : open.filter((lesson) => fitting.includes(lesson));
  for (const lesson of allowed) {
    const found = RULES[lesson](view, self, tool);
    if (found) return found;
  }
  return null;
}

const BY_ME: Partial<Record<GameEvent["type"], Lesson>> = {
  planted: "plant",
  watered: "water",
  harvested: "harvest",
  chopped: "chop",
  taken: "cook",
  delivered: "deliver",
  shot: "shoot",
  rolled: "dodge",
  pinged: "ping",
  composted: "compost",
  found: "finds",
  fed: "soil",
};

/** What an event shows this player has learned. The farm's crafting and building count for both. */
export function lessonIn(event: GameEvent, self: Slot): Lesson | null {
  if (event.type === "crafted") return "craft";
  if (event.type === "placed") return "build";
  if (event.type === "bellRung") return "bell";
  // `slot` is the one who got up, so the other one did the helping.
  if (event.type === "revived") return event.slot === self ? null : "revive";
  return "slot" in event && event.slot === self ? (BY_ME[event.type] ?? null) : null;
}

/** Every kind worth a first meeting. The elites are kinds of their own here, because they fight differently. */
export type EnemyKind = "slug" | "crow" | "beetle" | "spitter" | "ironback" | "queen";
export interface Meeting {
  readonly enemy: EnemyKind;
  readonly id: number;
  readonly name: string;
  readonly warning: string;
}

const MEETINGS: Readonly<Record<EnemyKind, Pick<Meeting, "name" | "warning">>> = {
  slug: { name: "Slug", warning: "Lunges when it rears up" },
  crow: { name: "Crow", warning: "Dives at the red ring" },
  beetle: { name: "Beetle", warning: "Its back is soft" },
  spitter: { name: "Spitter", warning: "Keep moving" },
  ironback: { name: "Old Ironback", warning: "Charges three times. Its back is soft" },
  queen: { name: "The Magpie Queen", warning: "Shoot her down while she calls" },
};

interface Sighted extends Point {
  readonly id: number;
  readonly enemy: EnemyKind;
}

// shortcut: beetles, spitters and the queen's flag come with the p2-enemies snapshot; read loosely until that branch is merged, then drop the cast.
type PhaseTwo = Partial<{ readonly beetles: readonly (Point & { readonly id: number; readonly elite: boolean })[]; readonly spitters: readonly (Point & { readonly id: number })[] }>;

/** Every enemy on the farm, as the kind it is met as. */
export function sightedEnemies(view: View): readonly Sighted[] {
  const { beetles = [], spitters = [] } = view as View & PhaseTwo;
  return [
    ...view.slugs.map(({ id, x, z }) => ({ id, x, z, enemy: "slug" as const })),
    ...view.crows.map((crow) => ({ id: crow.id, x: crow.x, z: crow.z, enemy: (crow as Partial<{ readonly queen: boolean }>).queen ? ("queen" as const) : ("crow" as const) })),
    ...beetles.map(({ id, x, z, elite }) => ({ id, x, z, enemy: elite ? ("ironback" as const) : ("beetle" as const) })),
    ...spitters.map(({ id, x, z }) => ({ id, x, z, enemy: "spitter" as const })),
  ];
}

/** The first enemy of a kind not met before, once it is in sight. */
export function meetingFor(view: View, isInView: (spot: Point) => boolean, learned: ReadonlySet<string>): Meeting | null {
  const found = sightedEnemies(view).find(({ enemy, ...at }) => !learned.has(`met-${enemy}`) && isInView(at));
  return found ? { enemy: found.enemy, id: found.id, ...MEETINGS[found.enemy] } : null;
}
