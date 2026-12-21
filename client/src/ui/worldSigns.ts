import type { View } from "../../../shared/snapshot";
import type { GameEvent, Player, Point, Slot, Tool } from "../../../shared/state";
import type { Pixel } from "../scene/stage";
import { onChange } from "./draw";
import { frameNow } from "./frame";
import { element, setText } from "./elements";
import { lessonMemory } from "./learned";
import { type LessonLine, lessonFor, TELLING, lessonIn, type Meeting, meetingFor, sightedEnemies } from "./lessons";

/** How far a sign stays from the window's sides, in pixels. */
const MARGIN = 16;
/** How far a first-meeting card stands beside its enemy, in pixels. */
const BESIDE = 40;
/** How high above a spot on the ground a sign floats, as a share of the window's height: over a head, or over a thing. */
export const OVER_HEAD = 0.17;
export const OVER_THING = 0.08;
/** How long a first meeting with an enemy is named, in milliseconds. */
const MEETING_MS = 4000;
/** Having gone this far, in meters, a player knows how to walk. */
const WALKED = 1;
/** A lesson shown this long without being done goes away, in milliseconds. */
const LESSON_MS = 20_000;

/** Puts a sign just above a spot, kept inside the window. Returns how far it had to be moved to stay in, in pixels. */
export function placeAbove(sign: HTMLElement, at: Pixel, lift: number): Pixel {
  const { offsetWidth: width, offsetHeight: height } = sign;
  const wanted = { x: at.x - width / 2, y: at.y - lift * window.innerHeight - height };
  const { x, y } = keptIn(wanted, width, height);
  sign.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  return { x: x - wanted.x, y: y - wanted.y };
}

/** A sign's top left corner, moved inside the window and between the bands at the top and bottom. */
function keptIn(wanted: Pixel, width: number, height: number): Pixel {
  const { top, bottom } = frameNow();
  return {
    x: Math.min(Math.max(wanted.x, MARGIN), window.innerWidth - width - MARGIN),
    y: Math.min(Math.max(wanted.y, top), bottom - height),
  };
}

/** Puts a sign beside a spot, away from the player in the middle of the window if there is room, so it covers neither. */
function placeBeside(sign: HTMLElement, at: Pixel): void {
  const { offsetWidth: width, offsetHeight: height } = sign;
  const right = at.x + BESIDE;
  const left = at.x - BESIDE - width;
  const isRightBetter = at.x >= window.innerWidth / 2 ? right + width <= window.innerWidth - MARGIN : left < MARGIN;
  const x = isRightBetter ? right : left;
  const kept = keptIn({ x, y: at.y - height / 2 }, width, height);
  sign.style.translate = `${Math.round(kept.x)}px ${Math.round(kept.y)}px`;
}

const isInWindow = ({ x, y }: Pixel): boolean => x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight;

/** A key cap, or a mouse for a click. */
function drawKey(key: HTMLElement, name: string): void {
  key.dataset["key"] = name;
  setText(element("kbd", HTMLElement, key), name === "Click" ? "" : name);
}

export interface WorldSignState {
  readonly view: View;
  readonly self: Player;
  readonly tool: Tool;
  readonly screenAt: (spot: Point) => Pixel;
  /** Something else already talks next to the player. */
  readonly isBusy: boolean;
}

/** The one lesson for now, next to what it is about. Off screen, it waits at the edge and points the way. */
function createLessonSign() {
  const sign = element("#lesson", HTMLElement);
  const key = element("#lesson .key", HTMLElement);
  const words = element("#lesson .words", HTMLElement);
  const toward = element("#lesson .toward", SVGElement);
  const draw = onChange<string>((json) => {
    if (json === "null") return;
    const lesson = JSON.parse(json) as LessonLine;
    drawKey(key, lesson.key);
    setText(words, lesson.text);
  });
  return (lesson: LessonLine | null, { self, screenAt }: WorldSignState): void => {
    // The last words stay while the sign fades away.
    sign.classList.toggle("shown", lesson !== null);
    draw(JSON.stringify(lesson));
    if (!lesson) return;
    const at = screenAt(lesson.at ?? self);
    const moved = placeAbove(sign, at, lesson.at ? OVER_THING : OVER_HEAD);
    const isAway = !isInWindow(at) || Math.hypot(moved.x, moved.y) > window.innerHeight * OVER_HEAD;
    toward.classList.toggle("shown", isAway);
    if (isAway) toward.style.rotate = `${Math.atan2(-moved.y, -moved.x).toFixed(2)}rad`;
  };
}

/** The name of an enemy met for the first time, and what to watch out for, over its head for a few seconds. */
function createMeetingSign() {
  const sign = element("#meeting", HTMLElement);
  const name = element("#meeting strong", HTMLElement);
  const warning = element("#meeting span", HTMLElement);
  let shown: { meeting: Meeting; until: number; at: Point } | null = null;
  /** Returns what was met just now, if anything, and whether a meeting is on screen. */
  return (learned: ReadonlySet<string>, { view, screenAt }: WorldSignState): { readonly met: string | null; readonly showing: boolean } => {
    const now = performance.now();
    if (shown && (now > shown.until || view.phase !== "night")) shown = null;
    const fresh = shown ? null : view.phase === "night" ? meetingFor(view, (spot) => isInWindow(screenAt(spot)), learned) : null;
    if (fresh) {
      shown = { meeting: fresh, until: now + MEETING_MS, at: { x: 0, z: 0 } };
      setText(name, fresh.name);
      setText(warning, fresh.warning);
    }
    sign.classList.toggle("shown", shown !== null);
    if (!shown) return { met: null, showing: false };
    const { id } = shown.meeting;
    const enemy = sightedEnemies(view).find((each) => each.id === id);
    if (enemy) shown.at = { x: enemy.x, z: enemy.z };
    placeBeside(sign, screenAt(shown.at));
    return { met: fresh ? `met-${fresh.enemy}` : null, showing: true };
  };
}

/** Lessons and first meetings: the only teaching on screen, one line at a time, always next to what it is about. */
export function createTeacher() {
  const memory = lessonMemory();
  const drawLesson = createLessonSign();
  const drawMeeting = createMeetingSign();
  let start: Point | null = null;
  /** The lesson on screen, since when, and in which phase it came. */
  let shown: { lesson: string; phase: string; ms: number; last: number } | null = null;
  /** Lessons leave after a while or with their phase, done or not, so none nags. */
  const pick = (lesson: LessonLine | null, view: View): LessonLine | null => {
    const now = performance.now();
    if (shown && (shown.phase !== view.phase || shown.ms > LESSON_MS)) {
      if (TELLING.some((each) => each === shown?.lesson)) memory.add(shown.lesson);
      else memory.skip(shown.lesson, view.day);
      shown = null;
      return null;
    }
    if (!lesson) {
      // Time off screen does not count.
      if (shown) shown.last = now;
      return null;
    }
    if (shown?.lesson !== lesson.lesson) shown = { lesson: lesson.lesson, phase: view.phase, ms: 0, last: now };
    shown.ms += now - shown.last;
    shown.last = now;
    return lesson;
  };
  return {
    react(event: GameEvent, self: Slot): void {
      const lesson = lessonIn(event, self);
      if (lesson) memory.add(lesson);
    },
    /** `sprinting` is true while the player runs. */
    update(state: WorldSignState, sprinting: boolean): void {
      const { view, self, tool, isBusy } = state;
      start ??= { x: self.x, z: self.z };
      if (Math.hypot(self.x - start.x, self.z - start.z) > WALKED || self.input.x !== 0 || self.input.z !== 0) memory.add("walk");
      if (sprinting) memory.add("sprint");
      const { met, showing } = drawMeeting(memory.get(), state);
      if (met) memory.add(met);
      const learned = new Set([...memory.get(), ...memory.resting(view.day)]);
      const lesson = isBusy || showing ? null : lessonFor(view, self, { tool, learned });
      drawLesson(pick(lesson, view), state);
    },
  };
}
