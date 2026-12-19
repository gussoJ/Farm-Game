import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Euler, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3 } from "three";
import { KITCHEN, WELL, WORKBENCH } from "../../../shared/tuning";
import { merge, type Models } from "../art/models";
import { hash } from "../art/noise";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import type { Outlined } from "./glow";

const COUNTER_TOP = 0.92;
/** Fills the space the rules keep free for the crate. */
const CRATE_SCALE = 1.07;

/** Torches stand just behind the ends of the counter, at the posts of the gateway, and against the well and the workbench, where nobody can walk. */
// The van's gateway has lanterns of its own (scene/gates.ts), so it needs no torches.
export const TORCHES = [
  // Either end of the counter, just in front, so the flags hang over the cooks and not across the path.
  { x: KITCHEN.board.x - 1.1, z: KITCHEN.board.z + 0.75 },
  { x: KITCHEN.stoves[1].x + 1.2, z: KITCHEN.board.z + 0.75 },
  { x: WELL.x + 0.82, z: WELL.z + 0.82 },
  { x: WORKBENCH.x + 1.18, z: WORKBENCH.z - 0.3 },
] as const;

/** A string of little flags between the two kitchen torches. */
const FLAGS = { count: 13, high: 1.62, sag: 0.34, width: 0.3, drop: 0.34, colors: [PALETTE.red, PALETTE.gold, PALETTE.cream, PALETTE.blue] } as const;
const STRING_THICKNESS = 0.025;

interface Placement {
  readonly x: number;
  readonly y?: number;
  readonly z: number;
  readonly turn?: number;
  readonly tip?: number;
  readonly scale?: number;
}

const matrixOf = ({ x, y = 0, z, turn = 0, tip = 0, scale = 1 }: Placement): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, turn, tip)), new Vector3(scale, scale, scale));

function flags(): BufferGeometry {
  const [from, to] = TORCHES;
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new Color();
  const triangle = (corners: readonly (readonly [number, number])[], z: number, hex: number) => {
    color.setHex(hex);
    for (const [x, y] of corners) {
      positions.push(x, y, z);
      colors.push(...color.toArray());
    }
  };
  const spot = (share: number): readonly [number, number] => [from.x + (to.x - from.x) * share, FLAGS.high - FLAGS.sag * (1 - (share * 2 - 1) ** 2)];
  for (let index = 0; index < FLAGS.count; index += 1) {
    const [left, right] = [spot(index / FLAGS.count), spot((index + 1) / FLAGS.count)];
    const below = ([x, y]: readonly [number, number]): readonly [number, number] => [x, y - STRING_THICKNESS];
    triangle([left, below(left), right], from.z, PALETTE.wood);
    triangle([right, below(left), below(right)], from.z, PALETTE.wood);
    const [x, y] = spot((index + 0.5) / FLAGS.count);
    const swing = (hash(index, 33) - 0.5) * 0.1;
    const hex = FLAGS.colors[index % FLAGS.colors.length] ?? PALETTE.red;
    triangle([[x - FLAGS.width / 2, y], [x + swing, y - FLAGS.drop], [x + FLAGS.width / 2, y]], from.z + 0.01, hex);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(positions.map((_, index) => [0, 0.5, 0.87][index % 3] ?? 0)), 3));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(colors), 3));
  geometry.setIndex(Array.from({ length: positions.length / 3 }, (_, index) => index));
  return geometry;
}

/** A plain box as big as a model, for outlining things made of planks with gaps between them. */
function boxAround(geometry: BufferGeometry): BufferGeometry {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox ?? { min: new Vector3(), max: new Vector3() };
  const size = new Vector3().subVectors(max, min);
  return new BoxGeometry(size.x, size.y, size.z).translate((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
}

/** Everything in the kitchen that never moves, in one draw. */
export function createKitchenSet(models: Models) {
  const { board, stoves, crate } = KITCHEN;
  const [first, second] = stoves;
  const counter = { x: board.x, z: board.z };
  const between = (first.x + second.x) / 2;
  const places: readonly (readonly [string, Placement])[] = [
    ["Counter", counter],
    ["CuttingBoard", { ...board, y: COUNTER_TOP }],
    ...stoves.map((stove) => ["Stove", stove] as const),
    ["Crate", { ...crate, scale: CRATE_SCALE }],
    ...TORCHES.map((torch, index) => ["Torch", { ...torch, turn: index * 1.3 }] as const),
    // Firewood between the stoves.
    ["WoodLog", { x: between - 0.12, z: board.z + 0.1, turn: 0.04, scale: 0.36 }],
    ["WoodLog", { x: between + 0.13, z: board.z + 0.06, turn: 3.2, scale: 0.36 }],
    ["WoodLog", { x: between, y: 0.22, z: board.z + 0.12, turn: -0.05, scale: 0.34 }],
  ];
  const mesh = new Mesh(merge([...places.map(([name, place]) => models.prop(name).clone().applyMatrix4(matrixOf(place))), flags()]), toonMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const stove = models.prop("Stove");
  // Pipes, bands and a dial around both stoves, once the farm has the Quick Stove.
  const upgrade = new InstancedMesh(models.prop("QuickStove"), mesh.material, stoves.length);
  upgrade.castShadow = true;
  upgrade.receiveShadow = true;
  upgrade.frustumCulled = false;
  upgrade.visible = false;
  return {
    mesh,
    upgrade,
    /** `size` grows them in, a little wide and then tall. */
    fitUpgrade({ wide, tall }: { readonly wide: number; readonly tall: number }): void {
      stoves.forEach(({ x, z }, index) => {
        upgrade.setMatrixAt(index, new Matrix4().makeScale(wide, tall, wide).setPosition(x, 0, z));
      });
      upgrade.instanceMatrix.needsUpdate = true;
    },
    /** What to outline when the interact key would use it. */
    board: { geometry: boxAround(models.prop("Counter")), matrix: matrixOf(counter) },
    stoves: stoves.map((spot): Outlined => ({ geometry: stove, matrix: matrixOf(spot) })),
    crate: { geometry: boxAround(models.prop("Crate")), matrix: matrixOf({ ...crate, scale: CRATE_SCALE }) },
    dispose(): void {
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
