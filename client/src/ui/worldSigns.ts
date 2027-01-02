import type { View } from "../../../shared/snapshot";
import type { GameEvent, Player, Point, Slot, Tool } from "../../../shared/state";
import type { Pixel } from "../scene/stage";
import { ELITE_ICONS } from "./bookWords";
import { iconOf, onChange } from "./draw";
import { frameNow } from "./frame";
import { element, setText } from "./elements";
import { lessonMemory } from "./learned";
import { type LessonLine, lessonFor, TELLING, lessonIn, meetingFor } from "./lessons";

/** How far a sign stays from the window's sides, in pixels. */
const MARGIN = 16;
/** How high above a spot on the ground a sign floats, as a share of the window's height: over a head, or over a thing. */
export const OVER_HEAD = 0.17;
export const OVER_THING = 0.08;
/** How long a first meeting with an enemy is named, in milliseconds. */
const MEETING_MS = 4000;
/** How long no card stands between two of them, in milliseconds: without it the second takes the first one's place with no slide. */
const BETWEEN_MS = 350;
/** Having gone this far, in meters, a player knows how to walk. */
const WALKED = 1;
/** A lesson shown this long without being done goes away, in milliseconds. */
const LESSON_MS = 20_000;
/** How long this lesson stands. Crossfire only tells something, in the middle of a night, so no longer than a first meeting. */
export const standsFor = (lesson: string): number => (lesson === "crossfire" ? MEETING_MS : LESSON_MS);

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

const isInWindow = ({ x, y }: Pixel): boolean => x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight;

/** A key cap, a mouse for a click, or nothing for a line that asks for no key. */
function drawKey(key: HTMLElement, name: string): void {
  key.hidden = name === "";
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

/** Whether the card shown until `until` still stands, and whether the next one may come. */
export const meetingAt = (until: number | null, now: number): { readonly standing: boolean; readonly free: boolean } => ({
  standing: until !== null && now <= until,
  free: until === null || now > until + BETWEEN_MS,
});

/**
 * A pest met for the first time, by picture and name, and what to watch out for, for a few seconds. It has a place of its own in
 * the corner: beside the pest it lay over the fight it was about.
 */
function createMeetingSign() {
  const sign = element("#meeting", HTMLElement);
  const picture = element("#meeting img", HTMLImageElement);
  const name = element("#meeting strong", HTMLElement);
  const warning = element("#meeting span", HTMLElement);
  let until: number | null = null;
  /** Returns what was met just now, if anything, and whether a meeting is on screen. */
  return (learned: ReadonlySet<string>, { view, screenAt }: WorldSignState): { readonly met: string | null; readonly showing: boolean } => {
    const now = performance.now();
    if (view.phase !== "night" || meetingAt(until, now).free) until = null;
    const fresh = until === null && view.phase === "night" ? meetingFor(view, (spot) => isInWindow(screenAt(spot)), learned) : null;
    if (fresh) {
      until = now + MEETING_MS;
      picture.src = iconOf(fresh.enemy === "queen" ? ELITE_ICONS.queen : fresh.enemy);
      setText(name, fresh.name);
      setText(warning, fresh.warning);
    }
    sign.classList.toggle("shown", meetingAt(until, now).standing);
    // A lesson waits through the gap too, or it would flash up between two cards.
    return { met: fresh ? `met-${fresh.enemy}` : null, showing: until !== null };
  };
}

/** Lessons and first meetings: the only teaching on screen, one line at a time. A lesson stands next to what it is about. */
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
    if (shown && (shown.phase !== view.phase || shown.ms > standsFor(shown.lesson))) {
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
