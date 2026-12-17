// Turns Quaternius's pink blob into a slug: a long body with a tail, a foot, a saddle, and eyes on stalks.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { SLUG_COLORS, SLUG_SHAPE } from "../../client/src/art/palette";

/** The game presses the model flat and pulls it long. Whatever must come out round is divided by that first. */
const unpressed = ([x, y, z]) => new THREE.Vector3(x / SLUG_SHAPE[0], y / SLUG_SHAPE[1], z / SLUG_SHAPE[2]);
/** Share of the old width and height along the body, from the tip of the tail to the nose. */
const WIDTH = [0.16, 0.5, 0.82, 1, 1, 0.9, 0.82];
const HEIGHT = [0.2, 0.46, 0.78, 0.98, 0.96, 0.86, 0.9];
const TAIL = { from: 0.15, stretch: 1.5 };
/** Below this the body spreads out into a foot. */
const FOOT = { height: 0.42, spread: 0.2 };
/** In the game's meters. */
const STALK = { foot: [0.11, 0.42, 0.4], bend: [0.17, 0.68, 0.46], eye: [0.21, 0.83, 0.56], thick: 0.05, thin: 0.032, sides: 7, steps: 6 };
const FEELER = { foot: [0.08, 0.17, 0.4], bend: [0.12, 0.17, 0.56], eye: [0.14, 0.12, 0.64], thick: 0.04, thin: 0.022, sides: 6, steps: 4 };
const EYE = 0.115;
const BONES = [0, 1, 2, 3];
const HEAD_BONE = 3;

function along(values, t) {
  const at = Math.min(values.length - 1.001, Math.max(0, t * (values.length - 1)));
  const index = Math.floor(at);
  return values[index] + (values[index + 1] - values[index]) * (at - index);
}

/** Splits every triangle into four, so waves can run along the belly. The blob has only four bones, so each point names all of them. */
export function refine(source) {
  const flat = source.index ? source.toNonIndexed() : source;
  const { position, skinIndex, skinWeight } = flat.attributes;
  const corner = (index) => ({
    at: new THREE.Vector3().fromBufferAttribute(position, index),
    weights: BONES.map((bone) => [0, 1, 2, 3].reduce((sum, slot) => sum + (skinIndex.getComponent(index, slot) === bone ? skinWeight.getComponent(index, slot) : 0), 0)),
  });
  const between = (a, b) => ({ at: a.at.clone().lerp(b.at, 0.5), weights: a.weights.map((weight, bone) => (weight + b.weights[bone]) / 2) });
  const points = [];
  for (let index = 0; index < position.count; index += 3) {
    const [a, b, c] = [corner(index), corner(index + 1), corner(index + 2)];
    const [ab, bc, ca] = [between(a, b), between(b, c), between(c, a)];
    points.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const fine = new THREE.BufferGeometry();
  fine.setAttribute("position", new THREE.Float32BufferAttribute(points.flatMap(({ at }) => at.toArray()), 3));
  fine.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(points.flatMap(() => BONES), 4));
  fine.setAttribute("skinWeight", new THREE.Float32BufferAttribute(points.flatMap(({ weights }) => weights), 4));
  return mergeVertices(fine);
}

function shapeBody(source) {
  const fine = refine(source);
  fine.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(fine.attributes.position.count * 3), 3));
  const { position, color } = fine.attributes;
  fine.computeBoundingBox();
  const { min, max } = fine.boundingBox;
  const tints = Object.fromEntries(Object.entries(SLUG_COLORS).map(([name, hex]) => [name, new THREE.Color(hex)]));
  const tint = new THREE.Color();
  for (let index = 0; index < position.count; index += 1) {
    const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
    const t = (z - min.z) / (max.z - min.z);
    const low = Math.max(0, 1 - y / FOOT.height);
    const back = z < TAIL.from ? TAIL.from + (z - TAIL.from) * TAIL.stretch : z;
    position.setXYZ(index, x * along(WIDTH, t) * (1 + low * FOOT.spread), Math.max(0, y * along(HEIGHT, t)), back);
    const isSaddle = y > 1.1 && t > 0.26 && t < 0.74;
    tint.copy(y < FOOT.height * 0.8 ? tints.foot : isSaddle ? tints.saddle : tints.body).toArray(color.array, index * color.itemSize);
  }
  fine.computeVertexNormals();
  return fine;
}

/** A bent, thinning tube on one side of the head. */
function tube({ foot, bend, eye, thick, thin, sides, steps }, side) {
  const spine = new THREE.QuadraticBezierCurve3(...[foot, bend, eye].map(([x, y, z]) => new THREE.Vector3(x * side, y, z)));
  const geometry = new THREE.TubeGeometry(spine, steps, 1, sides);
  const { position } = geometry.attributes;
  const point = new THREE.Vector3();
  for (let step = 0; step <= steps; step += 1) {
    const middle = spine.getPointAt(step / steps);
    const radius = thick + ((thin - thick) * step) / steps;
    for (let corner = 0; corner <= sides; corner += 1) {
      const index = step * (sides + 1) + corner;
      point.fromBufferAttribute(position, index).sub(middle).multiplyScalar(radius).add(middle);
      position.setXYZ(index, ...unpressed(point.toArray()).toArray());
    }
  }
  geometry.computeVertexNormals();
  return geometry.deleteAttribute("uv");
}

/** Paints a piece in one color and hangs it on the head. */
function onHead(geometry, hex) {
  const { count } = geometry.attributes.position;
  const color = new THREE.Color(hex);
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => color.toArray()).flat(), 3));
  geometry.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(Array.from({ length: count }, () => [HEAD_BONE, 0, 0, 0]).flat(), 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [1, 0, 0, 0]).flat(), 4));
  return geometry;
}

/** Moves the old eyes, pupils included, to the ends of the stalks. */
function liftEyes(geometry) {
  const { position, color, skinIndex, skinWeight } = geometry.attributes;
  const box = new THREE.Box3();
  for (let index = 0; index < position.count; index += 1) if (position.getX(index) > 0) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, index));
  const middle = box.getCenter(new THREE.Vector3());
  const radius = box.getSize(new THREE.Vector3()).y / 2;
  for (let index = 0; index < position.count; index += 1) {
    const side = Math.sign(position.getX(index));
    const round = [Math.abs(position.getX(index)) - middle.x, position.getY(index) - middle.y, position.getZ(index) - middle.z].map((value) => (value / radius) * EYE);
    const [x, y, z] = unpressed([STALK.eye[0] + round[0], STALK.eye[1] + round[1], STALK.eye[2] + round[2]]).toArray();
    position.setXYZ(index, x * side, y, z);
    const isPupil = color.getX(index) < 0.1;
    new THREE.Color(isPupil ? SLUG_COLORS.pupil : SLUG_COLORS.eye).toArray(color.array, index * color.itemSize);
    skinIndex.setXYZW(index, HEAD_BONE, 0, 0, 0);
    skinWeight.setXYZW(index, 1, 0, 0, 0);
  }
  geometry.computeVertexNormals();
}

/** Changes the blob's two meshes, its body and its eyes, in place. */
export function shapeSlug([body, eyes]) {
  const grown = [-1, 1].flatMap((side) => [onHead(tube(STALK, side), SLUG_COLORS.body), onHead(tube(FEELER, side), SLUG_COLORS.saddle)]);
  body.geometry = mergeGeometries([shapeBody(body.geometry), ...grown]);
  liftEyes(eyes.geometry);
}
