// The player's hands: real keys and a real mouse, slowed and spread like a person's.
import type { Page } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { routeTo } from "../../shared/route";
import { boxOf, solidsOf } from "../../shared/structures";
import { distance, type MoveInput, nearest, type Point, type Sowable, type Tool } from "../../shared/state";
import { isInside } from "../../shared/movement";
import { PLAYER_RADIUS } from "../../shared/tuning";
import { FENCE, isOpen } from "../../shared/world";
import { CAMERA_OFFSET, cameraGoal } from "../../client/src/scene/view";
import { SEED_NAMES } from "../../client/src/names";
import { SOWABLES } from "../../client/src/recipe";
import type { View } from "../../shared/snapshot";
import { createWatch, wayOutOf } from "./danger";
import type { Eyes } from "./eyes";
import { strafe } from "./night";
import type { Notes } from "./notes";
import { type Skill, SWEEP_SECONDS, TURNS } from "./options";

/** Close enough to a goal to stop walking, in meters. */
const ARRIVED = 0.6;
/** Longest a key is held before looking again, in ms. */
const STEP_MS = 280;
/** Aim this far off, in meters, is worth a second look and a nudge. */
const AIM_CHECK = 0.4;
/** How often the player looks for danger while its hands are busy, in ms. */
const GLANCE_MS = 50;
/** A player seen where they set off is looked at again after this long, in ms. One who only turned round is passing that spot at full speed. */
const LOOK_AGAIN_MS = 100;
/** Less than this between two looks is standing still, in meters. */
const STILL_WITHIN = 0.05;
/** Something this close counts as seen in the way, in meters. */
const SEEN_WITHIN = 0.7;
const KEYS = { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" } as const;
const SLOT_KEY: Readonly<Record<string, string>> = { seeds: "Digit1", can: "Digit2", weapon: "Digit3", build: "Digit4" };

export const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

const axis = (gap: number) => (Math.abs(gap) < 0.25 ? 0 : gap > 0 ? 1 : -1);

/** The eight ways the keys can walk a player. */
const WAYS: readonly MoveInput[] = ([-1, 0, 1] as const).flatMap((x) => ([-1, 0, 1] as const).map((z) => ({ x, z }))).filter(({ x, z }) => x !== 0 || z !== 0);
/** How far ahead a walking player looks for something the pair has built, in meters: two looks, so a turret does not fall between them. */
const PACES = [0.4, 0.8];
/** Someone who walked up to a thing may walk along it, in meters. */
const TOUCHING = 0.05;

/** The keys toward `next`, or past what the pair has built there: a route knows nothing of walls and turrets. */
export function wayPast({ structures }: Pick<View, "structures">, me: Point, next: Point): MoveInput {
  const built = structures.filter(({ kind }) => kind === "turret" || kind === "wall").map(boxOf);
  const after = ({ x, z }: MoveInput, meters: number): Point => {
    const pace = Math.min(meters, distance(me, next)) / (Math.hypot(x, z) || 1);
    return { x: me.x + x * pace, z: me.z + z * pace };
  };
  const isFree = (way: MoveInput) => !PACES.some((meters) => built.some((box) => isInside(after(way, meters), box, PLAYER_RADIUS - TOUCHING)));
  const straight: MoveInput = { x: axis(next.x - me.x), z: axis(next.z - me.z) };
  if (isFree(straight)) return straight;
  return nearest(next, WAYS.filter(isFree).map((way) => ({ ...after(way, 1), way })))?.way ?? straight;
}

function keysFor(way: MoveInput): readonly string[] {
  return [way.x < 0 && KEYS.left, way.x > 0 && KEYS.right, way.z < 0 && KEYS.up, way.z > 0 && KEYS.down].filter((key) => key !== false);
}

export function createHands(page: Page, eyes: Eyes, notes: Notes, skill: Skill, dice: () => number) {
  let held: readonly string[] = [];
  let mouse: Point | null = null;
  let side: 1 | -1 = 1;
  const watch = createWatch(skill, dice);
  const size = page.viewportSize() ?? { width: 1280, height: 720 };
  const camera = new PerspectiveCamera(45, size.width / size.height, 1, 90);
  const spread = () => (dice() + dice() + dice() - 1.5) * skill.aimError;

  /** Where a spot on the ground shows on screen, with the camera where it will settle. */
  function screenOf(spot: Point, aim: Point | null): Point {
    const view = eyes.view();
    const me = eyes.me();
    if (!view || !me) return { x: size.width / 2, z: size.height / 2 };
    const goal = cameraGoal(view.phase, me, aim, eyes.partner() ?? null);
    camera.position.set(0, CAMERA_OFFSET.y, CAMERA_OFFSET.z).multiplyScalar(goal.zoom).add(new Vector3(goal.focus.x, 0, goal.focus.z));
    camera.lookAt(goal.focus.x, 0, goal.focus.z);
    camera.updateMatrixWorld();
    const at = new Vector3(spot.x, 0, spot.z).project(camera);
    return { x: ((at.x + 1) / 2) * size.width, z: ((1 - at.y) / 2) * size.height };
  }

  /** Where the game took the mouse to point, from what it told the server. */
  function pointed(): Point | null {
    const me = eyes.me();
    return me ? { x: me.x + Math.cos(me.angle) * me.aimDistance, z: me.z + Math.sin(me.angle) * me.aimDistance } : null;
  }

  async function press(keys: readonly string[]): Promise<void> {
    for (const key of held) if (!keys.includes(key)) await page.keyboard.up(key);
    for (const key of keys) if (!held.includes(key)) await page.keyboard.down(key);
    held = keys;
  }

  /** Moves the mouse onto a spot, a little off as a person would be, then nudges it once if the game read it far off. */
  async function aim(spot: Point, careful = false): Promise<void> {
    const meant = careful ? spot : { x: spot.x + spread(), z: spot.z + spread() };
    const first = screenOf(meant, meant);
    await page.mouse.move(first.x, first.z, { steps: 3 });
    mouse = meant;
    await sleep(140);
    const read = pointed();
    if (!read || distance(read, meant) < AIM_CHECK) return;
    const off = { x: meant.x + (meant.x - read.x), z: meant.z + (meant.z - read.z) };
    const nudged = screenOf(off, meant);
    const fixed = { x: first.x + nudged.x - screenOf(meant, meant).x, z: first.z + nudged.z - screenOf(meant, meant).z };
    await page.mouse.move(fixed.x, fixed.z, { steps: 2 });
  }

  /** The way out of an attack this player knows of and stands in. */
  function danger(): MoveInput | null {
    const view = eyes.view();
    const me = eyes.me();
    return view && me ? wayOutOf(watch(view), me) : null;
  }

  /** Waits, but not for longer than nothing has to be dodged. */
  async function rest(ms: number): Promise<void> {
    const until = Date.now() + ms;
    while (Date.now() < until && !danger()) await sleep(Math.min(GLANCE_MS, until - Date.now()));
  }

  /** A moving player with the trigger down: goes round what hunts them with the mouse on `follow`, until it is gone, time is up or something has to be dodged. */
  async function sweep(spot: Point, follow: (view: View) => Point | undefined): Promise<void> {
    if (dice() < TURNS) side = side === 1 ? -1 : 1;
    const until = Date.now() + SWEEP_SECONDS * 1000;
    let isDown = false;
    let at: Point | undefined = spot;
    while (at && Date.now() < until) {
      const view = eyes.view();
      const me = eyes.me();
      const known = view ? watch(view) : [];
      if (!view || !me || me.hp === 0 || wayOutOf(known, me)) break;
      await press(keysFor(strafe(view, me, at, side, known)));
      await aim(at);
      if (!isDown) await page.mouse.down();
      isDown = true;
      at = follow(eyes.view() ?? view);
    }
    if (isDown) await page.mouse.up();
  }

  return {
    reaction: () => sleep(1000 * (skill.reaction[0] + dice() * (skill.reaction[1] - skill.reaction[0]))),
    stop: () => press([]),
    /** One step toward `goal`, around what stands in the way. True once there. */
    async walkTo(goal: Point, near = ARRIVED): Promise<boolean> {
      const me = eyes.me();
      const view = eyes.view();
      if (!me || !view) return false;
      if (distance(me, goal) <= near) {
        await press([]);
        return true;
      }
      const corner = routeTo(me, goal).next;
      const next = distance(me, corner) < 0.3 ? goal : corner;
      await press(keysFor(wayPast(view, me, next)));
      const from = { x: me.x, z: me.z };
      await sleep(Math.min(STEP_MS, (distance(me, goal) / 4) * 1000 + 60));
      await this.checkBlocked(from);
      return false;
    },
    /** Walking keys down but standing still, with nothing seen in the way. */
    async checkBlocked(from: Point): Promise<void> {
      const isHeldAt = (spot: Point): boolean => distance(eyes.me() ?? from, spot) <= STILL_WITHIN;
      if (held.length === 0 || !isHeldAt(from)) return;
      const first = eyes.me() ?? from;
      await sleep(LOOK_AGAIN_MS);
      if (!isHeldAt(first)) return;
      const me = eyes.me();
      const view = eyes.view();
      const partner = eyes.partner();
      if (!me || !view || me.hp === 0 || me.chopping) return;
      const atEdge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x = 0, z = 0]) => !isOpen({ x: me.x + x * SEEN_WITHIN, z: me.z + z * SEEN_WITHIN }));
      const solids = [...solidsOf(view), ...FENCE];
      const seen = atEdge || solids.some((box) => isInside(me, box, SEEN_WITHIN)) || (partner && distance(partner, me) < 1.4);
      if (!seen) notes.blocked(Date.now() / 1000, me);
    },
    walk: (way: MoveInput) => press(keysFor(way)),
    aim,
    aimedAt: () => mouse,
    async click(spot: Point, holdMs = 60): Promise<void> {
      await aim(spot, true);
      await page.mouse.down();
      await sleep(holdMs);
      await page.mouse.up();
    },
    danger,
    rest,
    /** Shoots at a spot for a while, standing. A player who keeps moving does it on the way round, with the aim on `follow`. */
    async fire(spot: Point, holdMs: number, follow?: (view: View) => Point | undefined): Promise<void> {
      if (skill.strafes && follow) return sweep(spot, follow);
      await aim(spot);
      await page.mouse.down();
      await rest(holdMs);
      await page.mouse.up();
    },
    async key(code: string, holdMs = 60): Promise<void> {
      await page.keyboard.down(code);
      await sleep(holdMs);
      await page.keyboard.up(code);
    },
    /** Presses the tool's key until it is in hand. False if it never comes. */
    async take(tool: Tool, slot: "seeds" | "can" | "weapon" | "build"): Promise<boolean> {
      for (let tries = 0; tries < 5; tries += 1) {
        if (eyes.me()?.tool === tool) return true;
        await this.key(SLOT_KEY[slot] ?? "Digit1");
        await sleep(220);
      }
      return eyes.me()?.tool === tool;
    },
    /** Takes the seeds and presses 1 until the hotbar shows this seed or compost, as a person reads it. False if it never comes. */
    async choose(sowable: Sowable): Promise<boolean> {
      if (!(await this.take("seeds", "seeds"))) return false;
      const name = sowable === "compost" ? "Compost" : `${SEED_NAMES[sowable]} seeds`;
      for (let tries = 0; tries < SOWABLES.length; tries += 1) {
        if ((await page.locator("#tool-seeds").getAttribute("aria-label"))?.startsWith(name)) return true;
        await this.key("Digit1");
        await sleep(220);
      }
      return false;
    },
  };
}

export type Hands = ReturnType<typeof createHands>;
