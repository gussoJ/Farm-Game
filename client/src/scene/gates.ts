import { InstancedMesh, Matrix4, Vector3 } from "three";
import type { Models } from "../art/models";
import { toonMaterial } from "../art/toon";
import { BARN_DOOR } from "./ground";
import { FENCE_LINE, GATEWAY } from "./scenery";

/** The gap each half of a gate keeps from the fence post beside it, in meters. */
const GAP = 0.06;
/** Half the width of the opening to the barn. */
const BARN_HALF = FENCE_LINE / 5;
/** The van's gate slides along the outside of the fence, between its posts and the van, in meters. */
const RAIL = FENCE_LINE + 0.27;
const SLIDE = 2.5;
/** Seconds it takes to open or close. */
const OPEN_SECONDS = 1.1;
/** A heavy gate trembles while it moves. */
const RATTLE = { size: 0.012, rate: 46 } as const;

const UP = new Vector3(0, 1, 0);

/** A closed gate where the path leaves for the barn, and one that slides open for the van. Four halves in one draw. */
export function createGates(models: Models) {
  const mesh = new InstancedMesh(models.prop("Gate"), toonMaterial(), 4);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const matrix = new Matrix4();
  const put = (index: number, x: number, y: number, z: number, turn: number) => {
    mesh.setMatrixAt(index, matrix.makeRotationAxis(UP, turn).setPosition(x, y, z));
  };
  // The barn stands behind the fourth of the five fences at the back.
  const middle = BARN_HALF * 2;
  put(0, middle - BARN_HALF + GAP, 0, BARN_DOOR.z + 0.3, 0);
  put(1, middle + BARN_HALF - GAP, 0, BARN_DOOR.z + 0.3, Math.PI);
  let open = 0;
  let drawn = -1;
  let clock = 0;

  return {
    mesh,
    update(vanIsNear: boolean, seconds: number): void {
      clock += seconds;
      const step = seconds / OPEN_SECONDS;
      open = Math.min(1, Math.max(0, open + (vanIsNear ? step : -step)));
      if (open === drawn) return;
      drawn = open;
      const slid = open * open * (3 - 2 * open) * SLIDE;
      const rattle = open > 0 && open < 1 ? Math.abs(Math.sin(clock * RATTLE.rate)) * RATTLE.size : 0;
      put(2, RAIL, rattle, GATEWAY.z - GATEWAY.half + GAP - slid, -Math.PI / 2);
      put(3, RAIL, rattle, GATEWAY.z + GATEWAY.half - GAP + slid, Math.PI / 2);
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
