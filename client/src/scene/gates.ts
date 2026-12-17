import { Color, Euler, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { entranceById, FENCE } from "../../../shared/world";
import type { Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import { baked, copies, matrixOf } from "./chunks";
import { besideWay, fenceSections, frameOf, LANTERNS, type Placement } from "./layout";

/** One half of a gate, fitted to half of a way in. The model is 2.46 meters long from its hinge. */
const HALF_GATE: readonly [number, number, number] = [entranceById("south").width / 2 - 0.04, 1.02, 0.14];
/** The van's gate slides along the outside of the fence, in meters. */
const RAIL = 0.27;
const SLIDE = 2.4;
/** Seconds it takes to open or close. */
const OPEN_SECONDS = 1.1;
/** A heavy gate trembles while it moves. */
const RATTLE = { size: 0.012, rate: 46 } as const;
/** The farm gate stands open, swung out past square so pests and players see it is a way through. */
const SWUNG = Math.PI - 0.18;
/** How bright the lantern glass is by day, and how much brighter at night. Over 1.3 it blooms. */
const GLASS = { day: 0.75, night: 2.6 } as const;

const tilt = new Quaternion();
const euler = new Euler();
const scale = new Vector3(1, 1, 1);
const where = new Vector3();

/** A piece placed with a lean as well as a turn, for rails that fell. */
const leaning = (x: number, y: number, z: number, turn: number, lean: number) =>
  new Matrix4().compose(where.set(x, y, z), tilt.setFromEuler(euler.set(0, turn, lean, "YXZ")), scale);

/** Rails and broken posts of the stretch of fence that gave way, east. */
function brokenFence(models: Models): InstancedMesh[] {
  const post = new InstancedMesh(models.prop("BrokenPost"), toonMaterial(), 2);
  [-1, 1].forEach((side, index) => {
    const spot = besideWay("east", side * 1.72, 0);
    post.setMatrixAt(index, leaning(spot.x, 0, spot.z, side, side * 0.18));
  });
  const rails = new InstancedMesh(models.prop("Rail"), toonMaterial(), 4);
  const fallen = [besideWay("east", -1.1, 0.25), besideWay("east", 0.4, 1.9), besideWay("east", 2.6, 2.6)];
  fallen.forEach(({ x, z }, index) => rails.setMatrixAt(index, leaning(x, 0, z, Math.PI / 2 + 0.35 * (index - 1), 0)));
  // One still hangs from the north post, its end in the grass.
  const hanging = besideWay("east", 1.75, 0.08);
  rails.setMatrixAt(3, leaning(hanging.x, 0.28, hanging.z - 1.05, Math.PI / 2, -0.24));
  return [post, rails];
}

/** The fence and everything that marks the six ways in, apart from the van's sliding gate and the broken fence, baked into a few draws. */
function fenceAndDressing(models: Models): Group {
  const one = (name: string, spots: readonly Placement[]) => ({ geometry: models.prop(name), spots });
  const north = frameOf("north").middle;
  return baked(
    [
      one("Fence", fenceSections(FENCE)),
      one("Arch", [{ ...north, turn: 0 }]),
      one("Stile", [{ ...besideWay("southWest", -2.15, 0), turn: 0 }]),
      // The hedge parts for the west way in, with a big bush each side.
      one("Bush_1", [{ ...besideWay("west", -2.7, 1.2), scale: 1.35, turn: 1 }, { ...besideWay("west", 2.7, 1.3), scale: 1.25, turn: 4 }]),
      one("Lantern", LANTERNS),
    ],
    toonMaterial(),
  );
}

/** The fence, the six ways in with their lanterns, the farm gate standing open, and the van's gate that slides open for it. */
export function createGates(models: Models) {
  const gate = models.prop("Gate");
  const gates = new InstancedMesh(gate, toonMaterial(), 4);
  gates.castShadow = true;
  gates.receiveShadow = true;
  gates.frustumCulled = false;
  const glass = new MeshBasicMaterial({ color: PALETTE.gold, vertexColors: true });
  const lights = copies(models.prop("LanternGlass"), LANTERNS, glass, { castShadow: false, chunked: false });
  const put = (index: number, spot: Placement) => gates.setMatrixAt(index, matrixOf(gate, { ...spot, size: HALF_GATE }));
  [-1, 1].forEach((side, index) => {
    const hinge = besideWay("south", side * (HALF_GATE[0] + 0.04), 0);
    put(index, { ...hinge, turn: side < 0 ? -SWUNG : Math.PI + SWUNG });
  });
  const gold = new Color(PALETTE.gold);
  let open = 0;
  let drawn = -1;
  let clock = 0;

  function slideVanGate(vanIsNear: boolean, seconds: number): void {
    open = Math.min(1, Math.max(0, open + ((vanIsNear ? 1 : -1) * seconds) / OPEN_SECONDS));
    if (open === drawn) return;
    drawn = open;
    const slid = open * open * (3 - 2 * open) * SLIDE;
    const rattle = open > 0 && open < 1 ? Math.abs(Math.sin(clock * RATTLE.rate)) * RATTLE.size : 0;
    [-1, 1].forEach((side, index) => {
      const hinge = besideWay("gate", side * (HALF_GATE[0] + 0.04 + slid), RAIL);
      put(2 + index, { ...hinge, y: rattle, turn: side < 0 ? -Math.PI / 2 : Math.PI / 2 });
    });
    gates.instanceMatrix.needsUpdate = true;
  }

  return {
    group: new Group().add(fenceAndDressing(models), gates, lights, ...brokenFence(models)),
    update(vanIsNear: boolean, lamps: number, seconds: number): void {
      clock += seconds;
      slideVanGate(vanIsNear, seconds);
      glass.color.copy(gold).multiplyScalar(GLASS.day + (GLASS.night - GLASS.day) * lamps);
    },
  };
}
