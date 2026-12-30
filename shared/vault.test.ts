// Vault (docs/SKILLS.md, section 3) bends one rule: walls are solid to a dodge. Nobody may ever end inside one, off open land or shut in.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { squareAt, squareCenter } from "./field";
import { isInside, stepPlayer, walk } from "./movement";
import { nextRandom } from "./random";
import { bodyOf, EMPTY_TREE, type Tree } from "./skills";
import type { Farm, GearId, MoveInput, Player, Point, Structure, World } from "./state";
import { boxOf, canPickUp, solidsOf } from "./structures";
import { aStructure, playerIn, run, testWorld } from "./testWorld";
import { BLUEPRINT_EFFECTS, PLAYER_RADIUS, PLAYER_SPEED, ROLL, TICK_HZ, TILE_SIZE } from "./tuning";
import { isOpen } from "./world";

const VAULT: Tree = { ...EMPTY_TREE, knacks: ["vault"] };
const skills: Pick<Farm, "skills"> = { skills: [VAULT, EMPTY_TREE] };
const EAST = { x: 1, z: 0 } as const;
const squareOf = (spot: Point): number => squareAt(spot) ?? -1;
/** A square on open ground with room all round, and its middle. */
const SQUARE = squareOf({ x: 0, z: -4 });
const MIDDLE = squareCenter(SQUARE);
/** Meters from the middle of a wall to someone who leans on it. */
const TOUCHING = TILE_SIZE / 2 + PLAYER_RADIUS;
const isOverWall = (spot: Point, structures: readonly Structure[]): boolean => structures.some((each) => each.kind === "wall" && isInside(spot, boxOf(each), PLAYER_RADIUS));

/** Someone who dodges one way from `gap` meters west of leaning on the wall's square. */
function dodge(gap: number, structures: readonly Structure[], farm: Partial<Farm> = skills, way: MoveInput = EAST): { readonly start: World; readonly player: Player } {
  const world = testWorld({ farm: { structures, ...farm }, one: { x: MIDDLE.x - TOUCHING - gap, z: MIDDLE.z }, two: { x: 11, z: 11 } });
  const start = applyAction(world, 0, { type: "roll", ...way, seq: 1 });
  return { start, player: playerIn(run(start, ROLL.ticks / TICK_HZ), 0) };
}

const wall = aStructure({ square: SQUARE });
const shellWall = aStructure({ square: SQUARE, shell: true });

describe("Vault", () => {
  test.each([["a pumpkin wall", wall], ["a shell wall", shellWall]])("a dodge passes over %s and goes as far as on open ground", (_name, built) => {
    const { player } = dodge(0.5, [built]);

    expect(player.roll).toBe(0);
    expect(player.x).toBeCloseTo(dodge(0.5, []).player.x, 9);
    expect(isOverWall(player, [built])).toBe(false);
  });

  test("without the knack, or in the partner's seat, the same dodge stops at the wall", () => {
    for (const farm of [{}, { skills: [EMPTY_TREE, VAULT] as const }]) {
      expect(dodge(0.5, [wall], farm).player.x).toBeCloseTo(MIDDLE.x - TOUCHING, 2);
    }
  });

  test("walking does not pass over a wall, and neither does the throw of a spring stock", () => {
    const from = testWorld({ farm: { structures: [wall], ...skills }, one: { x: MIDDLE.x - TOUCHING - 0.5, z: MIDDLE.z }, two: { x: 11, z: 11 } });
    const walked = run(applyAction(from, 0, { type: "move", ...EAST, seq: 1, sprint: true }), 1);
    const thrown: Player = { ...playerIn(from, 0), roll: 1, thrown: true, input: EAST };
    const flung = run({ ...from, players: [thrown, playerIn(from, 1)] }, 0.5);

    expect(playerIn(walked, 0).x).toBeCloseTo(MIDDLE.x - TOUCHING, 2);
    expect(playerIn(flung, 0).x).toBeCloseTo(MIDDLE.x - TOUCHING, 2);
    expect(BLUEPRINT_EFFECTS.springStockMeters).toBeGreaterThan(2 * TOUCHING);
  });

  test("a turret stays solid", () => {
    const turret = aStructure({ kind: "turret", square: SQUARE });

    expect(dodge(0.3, [turret]).player.x).toBe(dodge(0.3, [turret], {}).player.x);
    expect(dodge(0.3, [turret]).player.x).toBeLessThan(MIDDLE.x);
  });

  const EAST_OF = (squares: number) => SQUARE + squares;
  test.each<[string, number, readonly Structure[]]>([
    ["the dodge would come down on the wall itself", 2, [wall]],
    ["there is a second row behind it", 1, [wall, aStructure({ id: 4, square: EAST_OF(1) }), aStructure({ id: 5, square: EAST_OF(2) })]],
    ["a turret stands right behind it", 0.5, [wall, aStructure({ id: 4, kind: "turret", square: EAST_OF(1) })]],
  ])("the dodge stops before the wall, as without the knack, when %s", (_when, gap, structures) => {
    expect(dodge(gap, structures).player).toMatchObject({ x: dodge(gap, structures, {}).player.x, z: MIDDLE.z });
    expect(dodge(gap, structures).player.x).toBeCloseTo(MIDDLE.x - TOUCHING, 2);
  });

  test("the edge of what the farm owns stops a dodge over a wall, and one that leaves no room behind the wall is not passed", () => {
    // The south edge of the home farm is at z 15, and the paddock beyond it is not bought.
    const dodgeSouth = (row: number, x: number) => {
      const square = squareOf({ x, z: row });
      const middle = squareCenter(square);
      const world = testWorld({ farm: { structures: [aStructure({ square })], ...skills }, one: { x: middle.x, z: middle.z - TOUCHING - 0.2 }, two: { x: 11, z: -5 } });
      return { middle, player: playerIn(run(applyAction(world, 0, { type: "roll", x: 0, z: 1, seq: 1 }), 0.6), 0) };
    };
    const near = dodgeSouth(14.2, 2);
    const room = dodgeSouth(12.6, 2);

    expect(near.player.z).toBeCloseTo(near.middle.z - TOUCHING, 2);
    expect(room.player.z).toBeCloseTo(15, 1);
    expect(isOpen(room.player)).toBe(true);
  });

  test("a hit over the wall pushes only once the player stands behind it, so it never leaves them on it", () => {
    const { start } = dodge(0.2, [wall]);
    let world = run(start, 3 / TICK_HZ);
    expect(isOverWall(playerIn(world, 0), [wall])).toBe(true);

    world = { ...world, players: world.players.map((each) => (each.slot === 0 ? { ...each, knock: { x: -1, z: 0 } } : each)) };
    const waiting = playerIn(run(world, 1 / TICK_HZ), 0);
    const after = playerIn(run(world, 1), 0);

    expect(waiting.knock).toEqual({ x: -1, z: 0 });
    expect(after.knock).toEqual({ x: 0, z: 0 });
    expect(after.x).toBeGreaterThan(MIDDLE.x + TOUCHING);
    expect(after.x).toBeLessThan(dodge(0.2, [wall]).player.x);
  });

  test("nobody sets anything solid down where a dodge over a wall is about to end, and a tick later they may", () => {
    const { start, player } = dodge(0.2, [wall]);
    const landing = squareOf(player);
    const beside = { x: squareCenter(landing).x, z: MIDDLE.z + 2.5 };
    const over = run({ ...start, farm: { ...start.farm, walls: 1 }, players: start.players.map((each) => (each.slot === 1 ? { ...each, ...beside } : each)) }, 3 / TICK_HZ);
    const build = (world: World) => applyAction(world, 1, { type: "place", item: "wall", square: landing }).farm.structures.length;

    expect(isOverWall(playerIn(over, 0), [wall])).toBe(true);
    expect(build(over)).toBe(1);
    // Someone who dodges off to the other side leaves the square free.
    const gone = { ...over, players: over.players.map((each) => (each.slot === 0 ? { ...each, x: -8, roll: 0 } : each)) };
    expect(build(gone)).toBe(2);
  });
});

/** The same random choices for the same seed. */
function createDice(seed: number) {
  let state = seed;
  const value = (): number => {
    const [result, next] = nextRandom(state);
    state = next;
    return result;
  };
  return { value, below: (limit: number): number => Math.floor(value() * limit), chance: (share: number): boolean => value() < share };
}

const WAYS: readonly MoveInput[] = ([-1, 0, 1] as const).flatMap((x) => ([-1, 0, 1] as const).map((z) => ({ x, z }))).filter(({ x, z }) => x !== 0 || z !== 0);
const BOOTS: readonly (GearId | null)[] = [null, "light", "grippy", "muddy"];
/** Where the random walls go: open ground, the fields, the well and the kitchen, a corner with an oak, and the farm's edge. */
const PLACES: readonly Point[] = [{ x: 0, z: -4 }, { x: -1.5, z: -9 }, { x: 8, z: -11 }, { x: -13.5, z: 9.5 }, { x: 14, z: 12 }, { x: 0, z: 13 }, { x: -16, z: 0 }, { x: 12.6, z: 3 }];

test("4000 dodges among random walls: never inside one, off open land or shut in, whatever the boots, the ranks and a hit on the way", () => {
  const dice = createDice(16);
  let vaults = 0;
  let stops = 0;
  for (let round = 0; round < 4000; round += 1) {
    const place = PLACES[round % PLACES.length] ?? MIDDLE;
    const near = Array.from({ length: 49 }, (_, index) => squareOf({ x: place.x + ((index % 7) - 3) * TILE_SIZE, z: place.z + (Math.floor(index / 7) - 3) * TILE_SIZE }));
    const share = 0.1 + dice.value() * 0.5;
    const structures = near.flatMap((square, id): Structure[] => (dice.chance(share) ? [aStructure({ id, square, kind: dice.chance(0.1) ? "turret" : "wall", shell: dice.chance(0.3) })] : []));
    const farm = { ...testWorld().farm, structures };
    const solids = solidsOf(farm);
    const isFree = (spot: Point) => isOpen(spot, farm.land) && !solids.some((box) => isInside(spot, box, PLAYER_RADIUS));
    const from = { x: place.x + dice.value() * 7 - 3.5, z: place.z + dice.value() * 7 - 3.5 };
    if (!isFree(from)) continue;
    const body = bodyOf({ worn: { boots: BOOTS[dice.below(4)] ?? null, belt: null } }, { ...VAULT, ranks: { ...EMPTY_TREE.ranks, spring: dice.below(5) } });
    const way = WAYS[dice.below(8)] ?? EAST;
    const hitOn = dice.below(20);
    const turn = dice.value() * 7;
    // A push may still be under way when the dodge begins, from a hit or from a shot.
    const pushed = dice.chance(0.3) ? { x: Math.cos(turn) * 1.5, z: Math.sin(turn) * 1.5 } : { x: 0, z: 0 };
    let player: Player = { ...playerIn(testWorld(), 0), ...from, input: way, roll: 1, knock: pushed };
    let isOver = false;
    while (player.roll > 0) {
      if (player.roll === hitOn) player = { ...player, knock: { x: Math.cos(turn), z: Math.sin(turn) } };
      player = stepPlayer(player, solids, [], false, body);
      isOver ||= isOverWall(player, structures);
      if (!isOpen(player, farm.land)) throw new Error(`round ${round}: off open land at ${player.x}, ${player.z} from ${from.x}, ${from.z} way ${way.x} ${way.z}`);
    }
    if (!isFree(player)) throw new Error(`round ${round}: ended inside something at ${player.x}, ${player.z}`);
    if (isOver) vaults += 1;
    else stops += 1;
    const walks = WAYS.some((each) => {
      const to = walk(player, each, PLAYER_SPEED, 0.5, solids);
      return Math.hypot(to.x - player.x, to.z - player.z) > 0.2;
    });
    if (!walks && !structures.some(({ square }) => canPickUp({ ...testWorld(), farm: { ...farm, phase: "night" } }, player, square))) throw new Error(`round ${round}: shut in`);
  }
  // Proof that both happened often.
  expect(vaults).toBeGreaterThan(500);
  expect(stops).toBeGreaterThan(500);
});
