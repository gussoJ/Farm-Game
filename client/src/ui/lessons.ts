import { canAfford } from "../../../shared/crafting";
import { isOrderMet, vanIsHere } from "../../../shared/economy";
import { isReady, tileCenter } from "../../../shared/field";
import { hasCropsFor, stoveStage } from "../../../shared/kitchen";
import { isUp } from "../../../shared/moles";
import type { View } from "../../../shared/snapshot";
import { type DefenseId, distance, type EliteId, type EnemyKind as Kind, type FlaggedKind, type GameEvent, nearest, type Player, type Point, type Slot, type Tile, type Tool } from "../../../shared/state";
import { inStock } from "../../../shared/structures";
import { DEFENSES, KITCHEN, LAND, PLAYER_SLOTS, WELL, WORKBENCH } from "../../../shared/tuning";
import { isWeapon } from "../../../shared/weapons";
import { canMakeGadget, CRAFTED, owedChoices } from "../../../shared/workshop";
import { isOpen, LAND_IDS } from "../../../shared/world";
import { BUILD_NAMES, DISH_NAMES, LAND_NAMES, SEED_NAMES } from "../names";
import { GADGETS, suggestRecipe, underWay } from "../recipe";
import { stovesOf } from "./showing";
import { BUILDABLES, isBuildable } from "../toolbelt";

/** Every mechanic a lesson teaches, in the order a new player meets them on day 1. */
export const LESSONS = ["walk", "sprint", "plant", "water", "harvest", "chop", "cook", "deliver", "bell", "craft", "build", "shoot", "dodge", "ping", "revive", "finds", "guards", "land", "clear", "materials", "gadget", "toss", "crossfire"] as const;
export type Lesson = (typeof LESSONS)[number];

/** One short line with one key, or "" for none, next to what it is about. `at` is null for the player's own spot. */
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

/**
 * Lessons that wait for a later day. What must be learned in the moment is a lesson; farming's finer points
 * (soil, neighbors, compost) are a morning's tip, in ../tips.ts.
 */
const FROM_DAY: Partial<Record<Lesson, number>> = { guards: 4 };
/** Lessons that only tell something. Shown once to the end, they count as learned. */
export const TELLING: readonly Lesson[] = ["guards", "materials", "land", "gadget", "toss", "crossfire"];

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
const AT_NIGHT: readonly Lesson[] = ["revive", "dodge", "shoot", "ping", "build", "toss", "crossfire"];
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
      const free = stovesOf(view.land).find((_, index) => !view.stoves[index]);
      return free ? line("cook", "E", "Put it on a stove", spot(free)) : null;
    }
    const done = view.stoves.findIndex((pot) => pot !== null && stoveStage(pot.seconds) !== "cooking");
    const stove = stovesOf(view.land)[done];
    return !self.carrying && stove ? line("cook", "E", "Take the dish off", spot(stove)) : null;
  },
  deliver: (_view, self) => (self.carrying?.cooked ? line("deliver", "E", "Put the dish in the crate", spot(KITCHEN.crate)) : null),
  craft: (view) => (view.phase === "dusk" && owedChoices(view).length === 0 && canAfford(view, suggestRecipe(view)) ? line("craft", "E", "Make a weapon here", spot(WORKBENCH)) : null),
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
  // Taught once the van has paid for the whole order, when there is nothing left to wait for.
  bell: (view, self) => (vanIsHere(view) && isOrderMet(view) && !self.ready ? line("bell", "N", "Ready for night. Or ring the bell", spot(WELL)) : null),
  ping: (view) => (view.phase === "night" && view.day > 1 ? line("ping", "F", "Point things out") : null),
  toss: (view) => (view.pocket > 0 ? line("toss", "G", "Throw a mushroom to your partner") : null),
  crossfire(view) {
    const hasTwo = CRAFTED.some((weapon) => view.weapons[weapon] > 0);
    return hasTwo && (view.phase === "dusk" || view.phase === "night") ? line("crossfire", "", "You and your partner: two different weapons stun sooner") : null;
  },
  finds(view, self) {
    const find = nearest(self, view.finds);
    return view.phase === "day" && find ? line("finds", "E", "Something lies here today", spot(find)) : null;
  },
  guards(view) {
    const guard = (Object.keys(DEFENSES) as DefenseId[]).find((kind) => view.seeds[kind] > 0);
    return view.phase === "day" && guard ? line("guards", "1", `${SEED_NAMES[guard]} seeds are behind key 1 too`) : null;
  },
  land(view) {
    const land = LAND_IDS.find((id) => !view.land[id] && view.money >= LAND[id].price);
    return view.phase === "day" && land ? line("land", "E", `Buy the ${LAND_NAMES[land]} at its sign`, spot(LAND[land].sign)) : null;
  },
  clear(view, self) {
    const weeds = nearestTile(view, self, (tile) => tile.overgrown);
    return view.phase === "day" && view.land.east && weeds ? line("clear", "E", "Hold to clear the weeds", weeds) : null;
  },
  materials(view) {
    const some = Object.values(view.materials).some((count) => count > 0);
    return view.phase === "day" && some ? line("materials", "E", "The shop takes slime, feathers and shell", spot(KITCHEN.crate)) : null;
  },
  gadget(view) {
    const gadget = GADGETS.find((each) => canMakeGadget(view, each));
    return view.phase !== "night" && gadget ? line("gadget", "Click", `Make a ${BUILD_NAMES[gadget]} here`, spot(WORKBENCH)) : null;
  },
  revive(view, self) {
    const down = view.players.find(({ slot, hp }) => slot !== self.slot && hp === 0);
    return down ? line("revive", "E", `Hold by ${down.name} to help`, spot(down)) : null;
  },
};

/** Urgent ones first, then the story of day 1. The vote for night last, so it never cuts short what is left to learn today. */
const PRIORITY: readonly Lesson[] = ["walk", "revive", "dodge", "shoot", "deliver", "cook", "sprint", "plant", "water", "harvest", "chop", "craft", "build", "ping", "toss", "crossfire", "finds", "guards", "land", "clear", "materials", "gadget", "bell"];

/** The one lesson worth showing now, or null. Never two at once. */
export function lessonFor(view: View, self: Player, { tool, learned }: LessonContext): LessonLine | null {
  if (view.phase === "morning") return null;
  if (self.hp === 0) return learned.has("ping") || view.players.every(({ hp }) => hp === 0) ? null : line("ping", "F", "Call your partner for help");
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
  swung: "shoot",
  rolled: "dodge",
  pinged: "ping",
  found: "finds",
  pocketed: "finds",
  tossed: "toss",
  clearedTile: "clear",
  madeGadget: "gadget",
};

/** What an event shows this player has learned. The farm's walls and building count for both; a weapon only for its maker. */
export function lessonIn(event: GameEvent, self: Slot): Lesson | null {
  if (event.type === "crafted") return event.recipe === "wall" || event.slot === self ? "craft" : null;
  if (event.type === "placed") return "build";
  // Land and what the shop takes in payment are the farm's, so either player's purchase teaches both.
  if (event.type === "boughtLand") return "land";
  if (event.type === "boughtBlueprint" || event.type === "boughtGear") return "materials";
  if (event.type === "bellRung") return "bell";
  if (event.type === "hit" && event.crossed) return event.slot === self ? "crossfire" : null;
  // `slot` is the one who got up, so the other one did the helping.
  if (event.type === "revived") return event.slot === self ? null : "revive";
  return "slot" in event && event.slot === self ? (BY_ME[event.type] ?? null) : null;
}

/** Every kind worth a first meeting. The elites, a gold sack and a bloated slug are kinds of their own here, because they ask for something else. */
export type EnemyKind = Kind | EliteId | FlaggedKind;
export interface Meeting {
  readonly enemy: EnemyKind;
  readonly id: number;
  readonly name: string;
  readonly warning: string;
}

/** What each kind is called and the one thing to know about it. The book keeps these lines, and has one of its own for a mole. */
export const MEETINGS: Readonly<Record<EnemyKind, Pick<Meeting, "name" | "warning">>> = {
  slug: { name: "Slug", warning: "Lunges when it rears up" },
  crow: { name: "Crow", warning: "Dives at the red ring" },
  beetle: { name: "Beetle", warning: "Its back is soft" },
  spitter: { name: "Spitter", warning: "Keep moving" },
  ironback: { name: "Old Ironback", warning: "Charges three times. Its back is soft" },
  queen: { name: "The Magpie Queen", warning: "Shoot her down while she calls" },
  mole: { name: "Mole", warning: "Stand on the mound and press E" },
  harvester: { name: "Harvester", warning: "Stop it before it gets out" },
  loaded: { name: "Gold sack", warning: "Do not let it leave" },
  bloated: { name: "Bloated slug", warning: "Pop it among the others" },
};

interface Sighted extends Point {
  readonly id: number;
  readonly enemy: EnemyKind;
}

/** Every enemy on the farm, as the kind it is met as. */
export function sightedEnemies({ slugs, crows, beetles, spitters, moles, harvesters }: View): readonly Sighted[] {
  return [
    ...slugs.map(({ id, x, z, bloated }) => ({ id, x, z, enemy: bloated ? ("bloated" as const) : ("slug" as const) })),
    ...crows.map((crow) => ({ id: crow.id, x: crow.x, z: crow.z, enemy: crow.queen ? ("queen" as const) : ("crow" as const) })),
    ...beetles.map(({ id, x, z, elite }) => ({ id, x, z, enemy: elite ? ("ironback" as const) : ("beetle" as const) })),
    ...spitters.map(({ id, x, z }) => ({ id, x, z, enemy: "spitter" as const })),
    ...moles.map(({ id, x, z }) => ({ id, x, z, enemy: "mole" as const })),
    ...harvesters.map(({ id, x, z, loaded }) => ({ id, x, z, enemy: loaded ? ("loaded" as const) : ("harvester" as const) })),
  ];
}

/** The first enemy of a kind not met before, once it is in sight. A mole is met as a mound inside the farm: its card says to stand on that. */
export function meetingFor(view: View, isInView: (spot: Point) => boolean, learned: ReadonlySet<string>): Meeting | null {
  const mounds = view.moles.filter((mole) => !isUp(mole) && isOpen(mole, view.land));
  const found = sightedEnemies({ ...view, moles: mounds }).find(({ enemy, ...at }) => !learned.has(`met-${enemy}`) && isInView(at));
  return found ? { enemy: found.enemy, id: found.id, ...MEETINGS[found.enemy] } : null;
}
