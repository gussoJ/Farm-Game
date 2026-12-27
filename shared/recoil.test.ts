import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { squareAt, squareCenter } from "./field";
import { NO_OUTFIT, type Player, type Weapon, type World } from "./state";
import { aStructure, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { hurtPlayers } from "./past";
import { BLUEPRINT_EFFECTS, BLUNDERBUSS, CROSSBOW, HIT, MORTAR, PLAYER_RADIUS, TICK_HZ, TILE_SIZE } from "./tuning";
import { recoil, recoilOf } from "./weapons";
import { isOpen, ZONES } from "./world";

const away = { x: 11, z: 11 };
const ammo = { carrot: 10, tomato: 10, pumpkin: 10, mushroom: 0 };
const origin = { x: 0, z: -2.5, angle: 0, aimDistance: 5 };
const armed = (one: Partial<Player>, farm: Partial<World["farm"]> = {}) =>
  testWorld({ farm: { ...QUIET_NIGHT, weapons: { crossbow: 1, mortar: 1, blunderbuss: 1 }, byproducts: ammo, ...farm }, one: { ...origin, ...one }, two: away });
const tap = (world: World) => applyAction(applyAction(world, 0, { type: "shoot", down: true }), 0, { type: "shoot", down: false });
/** One shot, and time enough for the step back to run out. */
const shotWith = (tool: Weapon, one: Partial<Player> = {}, farm: Partial<World["farm"]> = {}) => playerIn(run(tap(armed({ tool, ...one }, farm)), 0.6), 0);
const TICK = 1 / TICK_HZ;
/** Time on, with the events of before dropped. */
const step = (world: World, ticks: number) => run({ ...world, events: [] }, ticks * TICK);
const sprung = { outfit: { ...NO_OUTFIT, blueprints: ["springStock"], fitted: { ...NO_OUTFIT.fitted, blunderbuss: "springStock" } } } as const;

describe("a shot's recoil", () => {
  test.each<[Weapon, number]>([
    ["shooter", 0],
    ["crossbow", CROSSBOW.kick],
    ["mortar", MORTAR.kick],
    ["blunderbuss", BLUNDERBUSS.kick],
  ])("the %s throws its shooter %f m straight back from the aim", (weapon, meters) => {
    const after = shotWith(weapon);

    expect(origin.x - after.x).toBeCloseTo(meters);
    expect(after.z).toBeCloseTo(origin.z);
    expect(recoilOf(armed({}).farm, weapon)).toBe(meters);
  });

  test("is a nudge from the crossbow, more from the mortar, a real step from the blunderbuss, and the spring stock stays the biggest", () => {
    expect(CROSSBOW.kick).toBeGreaterThan(0);
    expect(MORTAR.kick).toBeGreaterThan(CROSSBOW.kick);
    expect(BLUNDERBUSS.kick).toBeGreaterThanOrEqual(1.5);
    expect(BLUEPRINT_EFFECTS.springStockMeters).toBeGreaterThan(BLUNDERBUSS.kick);
  });

  test("goes against the aim, whichever way that is", () => {
    const after = shotWith("blunderbuss", { angle: Math.PI / 2 });

    expect(after.x).toBeCloseTo(origin.x);
    expect(after.z).toBeCloseTo(origin.z - BLUNDERBUSS.kick);
    expect(recoil(armed({}).farm, "blunderbuss", Math.PI / 2).z).toBeCloseTo(-BLUNDERBUSS.kick);
  });

  test("with a wall behind, the blunderbuss buys no room: the step back stops at it", () => {
    const square = squareAt({ x: origin.x - TILE_SIZE, z: origin.z }) ?? -1;
    const wall = squareCenter(square);
    const front = wall.x + TILE_SIZE / 2 + PLAYER_RADIUS;

    const after = shotWith("blunderbuss", { x: front + 0.2, z: wall.z }, { structures: [aStructure({ square })] });

    expect(after.x).toBeGreaterThanOrEqual(front);
    expect(after.x).toBeLessThan(front + 0.2);
  });

  test("never throws its shooter off open land", () => {
    const home = ZONES.find(({ id }) => id === "home");
    if (!home) throw new Error("no home");

    const after = shotWith("blunderbuss", { x: home.minX + 0.4, z: 0 });

    expect(isOpen(after)).toBe(true);
    expect(after.x).toBeLessThan(home.minX + 0.4);
  });

  test("a spring stock throws by its own move, so its shot kicks nothing on top", () => {
    expect(recoilOf({ ...armed({}).farm, ...sprung }, "blunderbuss")).toBe(0);
    expect(recoil({ ...armed({}).farm, ...sprung }, "blunderbuss", 0)).toEqual({ x: 0, z: 0 });
  });

  test.each([0.25, 0.5, 0.99])("is no longer for a key pressed %f of a tick into it", (part) => {
    const kicked = step(tap(armed({ tool: "blunderbuss" })), 1);
    const before = playerIn(kicked, 0);

    const turned = applyAction(kicked, 0, { type: "move", seq: 1, x: 0, z: 1, after: before.moveTicks + part });

    expect(origin.x - playerIn(step(turned, 20), 0).x).toBeCloseTo(BLUNDERBUSS.kick);
  });

  test("a pest's shove is no longer for a key pressed in the middle of a tick of it either", () => {
    const calm = armed({ tool: "shooter" });
    const hit = hurtPlayers(calm, [{ ...playerIn(calm, 0), radius: 1, damage: 10, by: 1, angle: Math.PI }]);
    const before = playerIn(hit, 0);

    const turned = applyAction(hit, 0, { type: "move", seq: 1, x: 0, z: 1, after: before.moveTicks + 0.9 });

    expect(origin.x - playerIn(step(turned, 20), 0).x).toBeCloseTo(HIT.knock);
  });

  test("is not taken back by a key pressed just before the shot that reaches the server after it", () => {
    const walking = step(applyAction(armed({ tool: "blunderbuss" }), 0, { type: "move", seq: 1, x: 0, z: -1 }), 4);
    const fired = step(tap(walking), 1);
    const late = applyAction(step(fired, 1), 0, { type: "move", seq: 2, x: 0, z: 1, after: playerIn(fired, 0).moveTicks - 0.5 });

    expect(origin.x - playerIn(step(late, 20), 0).x).toBeCloseTo(BLUNDERBUSS.kick);
  });
});
