// Turns one of Quaternius's blobs into a farm beetle: broad and low, a hard dark shell over the front, a soft pale back end
// with rings, a horn, six stubby legs and two round eyes under the rim of the shell.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { PALETTE } from "../../client/src/art/palette";
import { refine } from "./slug.js";

/** Plum-black shell with a blue sheen, a peach back end in two shades, a cream belly and horn. */
export const BEETLE_COLORS = {
  shell: 0x3a3350,
  rim: 0x55507a,
  back: 0xf4c7a1,
  ring: 0xe3a985,
  belly: PALETTE.cream,
  horn: 0xeedfb8,
  legs: 0x2b2638,
  eye: PALETTE.cream,
  pupil: 0x1b1a22,
  moss: PALETTE.leaf,
  mossDark: PALETTE.pine,
  scar: 0xa8a0b8,
};
/** Share of the length, from the tail, where the shell begins. Behind it the soft back end shows from above. */
const SHELL_FROM = 0.42;
/** Width and height along the body, from the tail to the nose, as shares of the blob's. */
const WIDTH = [0.62, 0.92, 1.05, 1.08, 1.04, 0.92, 0.7];
const HEIGHT = [0.34, 0.6, 0.78, 0.9, 0.92, 0.82, 0.58];
/** Meters in the finished beetle, which is about 1.4 m long. */
const SIZE = { long: 1.45, wide: 1.15, tall: 0.62 };
const HORN = { foot: [0, 0.4, 0.42], bend: [0, 0.52, 0.95], tip: [0, 0.95, 1.02], thick: 0.11, thin: 0.015, sides: 8, steps: 9 };
const LEG = { thick: 0.05, thin: 0.035, sides: 6, steps: 3 };
const LEGS = [-0.32, 0.02, 0.3];
const EYE = { size: 0.11, at: [0.2, 0.28, 0.66] };
const BODY_BONE = 0;
const HEAD_BONE = 3;

function along(values, t) {
  const at = Math.min(values.length - 1.001, Math.max(0, t * (values.length - 1)));
  const index = Math.floor(at);
  return values[index] + (values[index + 1] - values[index]) * (at - index);
}

/** Every point of the blob moved to where it is on a beetle, and painted by where it is. */
function shapeBody(source, old) {
  // Twice finer, so the edge of the shell and the rings of the back end are crisp.
  const geometry = refine(refine(source));
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const size = max.clone().sub(min);
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  const tint = new THREE.Color();
  for (let index = 0; index < position.count; index += 1) {
    const t = (position.getZ(index) - min.z) / size.z;
    const up = (position.getY(index) - min.y) / size.y;
    const x = ((position.getX(index) - (min.x + max.x) / 2) / size.x) * 2 * SIZE.wide * 0.5 * along(WIDTH, t);
    const y = Math.max(0, up * SIZE.tall * along(HEIGHT, t) * (1 + Math.max(0, 0.18 - up)));
    const z = (t - 0.5) * SIZE.long;
    position.setXYZ(index, x, y, z);
    const isShell = t > SHELL_FROM && up > 0.3;
    const isRim = isShell && (t < SHELL_FROM + 0.04 || up < 0.36);
    const isBelly = up < 0.18;
    const ring = Math.floor(t * 16) % 2 === 0;
    tint.setHex(isBelly ? BEETLE_COLORS.belly : isRim ? BEETLE_COLORS.rim : isShell ? shellAt(x, z, old) : ring ? BEETLE_COLORS.back : BEETLE_COLORS.ring).toArray(colors, index * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** An old beetle's shell has moss in patches and pale scars across it. */
function shellAt(x, z, old) {
  if (!old) return BEETLE_COLORS.shell;
  const scar = Math.abs(z - 0.55 * x - 0.18) < 0.025 || Math.abs(z + 0.8 * x - 0.32) < 0.02;
  if (scar) return BEETLE_COLORS.scar;
  const moss = Math.sin(x * 9.1) * Math.sin(z * 7.3 + 1.2) + Math.sin(x * 3.7 + z * 5.1) * 0.6;
  return moss > 0.55 ? BEETLE_COLORS.moss : moss > 0.3 ? BEETLE_COLORS.mossDark : BEETLE_COLORS.shell;
}

/** A bent tube from `foot` to `tip`, thinning as it goes. */
function tube({ foot, bend, tip, thick, thin, sides, steps }) {
  const spine = new THREE.QuadraticBezierCurve3(...[foot, bend, tip].map((point) => new THREE.Vector3(...point)));
  const geometry = new THREE.TubeGeometry(spine, steps, 1, sides, false);
  const { position } = geometry.attributes;
  const point = new THREE.Vector3();
  for (let step = 0; step <= steps; step += 1) {
    const middle = spine.getPointAt(step / steps);
    const radius = thick + ((thin - thick) * step) / steps;
    for (let corner = 0; corner <= sides; corner += 1) {
      const index = step * (sides + 1) + corner;
      point.fromBufferAttribute(position, index).sub(middle).multiplyScalar(radius).add(middle);
      position.setXYZ(index, point.x, point.y, point.z);
    }
  }
  return geometry.deleteAttribute("uv");
}

/** Paints a piece in one color and hangs it on one bone. */
function onBone(geometry, hex, bone) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const { count } = flat.attributes.position;
  const color = new THREE.Color(hex);
  flat.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => color.toArray()).flat(), 3));
  flat.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(Array.from({ length: count }, () => [bone, 0, 0, 0]).flat(), 4));
  flat.setAttribute("skinWeight", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [1, 0, 0, 0]).flat(), 4));
  flat.computeVertexNormals();
  return mergeVertices(flat);
}

/** A round eye with a pupil looking forward, on one side of the head. */
function eye(side) {
  const ball = new THREE.IcosahedronGeometry(EYE.size, 2).scale(1, 1.1, 0.8).translate(EYE.at[0] * side, EYE.at[1], EYE.at[2]);
  const pupil = new THREE.IcosahedronGeometry(EYE.size * 0.5, 1).scale(1, 1.2, 0.5).translate(EYE.at[0] * side + side * 0.01, EYE.at[1] + 0.01, EYE.at[2] + EYE.size * 0.72);
  return [onBone(ball, BEETLE_COLORS.eye, HEAD_BONE), onBone(pupil, BEETLE_COLORS.pupil, HEAD_BONE)];
}

/** Six short bent legs, three on each side, that stick out from under the shell. */
function legs() {
  return [-1, 1].flatMap((side) =>
    LEGS.map((z) =>
      onBone(tube({ ...LEG, foot: [side * 0.42, 0.16, z], bend: [side * 0.66, 0.16, z + 0.05], tip: [side * 0.7, 0.0, z + 0.12] }), BEETLE_COLORS.legs, BODY_BONE),
    ),
  );
}

/** Rebuilds the blob's meshes as one beetle mesh. `horn` is how much bigger the horn is, `chipped` cuts its tip off, and an `old` one is mossy and scarred. */
export function shapeBeetle(meshes, { horn = 1, chipped = false, old = false } = {}) {
  const [first] = meshes;
  const body = shapeBody(mergeGeometries(meshes.map((mesh) => mesh.geometry.clone())), old);
  const tip = chipped ? HORN.bend.map((value, axis) => value + (HORN.tip[axis] - value) * 0.55) : HORN.tip;
  const hornPiece = onBone(tube({ ...HORN, tip, thick: HORN.thick * horn, thin: chipped ? HORN.thick * horn * 0.6 : HORN.thin }).scale(horn, horn, horn).translate(0, 0.42 * (1 - horn), 0), BEETLE_COLORS.horn, HEAD_BONE);
  first.geometry = mergeGeometries([body, hornPiece, ...legs(), ...eye(-1), ...eye(1)].map((piece) => piece.deleteAttribute("uv") && piece));
  first.geometry.computeBoundingSphere();
  for (const other of meshes.slice(1)) other.removeFromParent();
}
