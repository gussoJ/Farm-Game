// Things worn that are no part of a character: pieces of props, and the game's own pests, each held by one bone.
import * as THREE from "three";
import { SimplifyModifier } from "three/addons/modifiers/SimplifyModifier.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { CROW_COLORS, SLUG_COLORS, SLUG_SHAPE } from "../../client/src/art/palette";
import { loadGltf, meshesIn, piece } from "./pieces.js";

/** Binds a whole piece to one bone of a body. Its places are those of the body at rest, in meters. */
export function onBone(geometry, bone, { bones }) {
  const index = bones.findIndex(({ name }) => name === bone);
  if (index < 0) throw new Error(`No bone called ${bone}`);
  const { count } = geometry.attributes.position;
  const four = (first) => Array.from({ length: count * 4 }, (_, at) => (at % 4 === 0 ? first : 0));
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(four(index), 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(four(1), 4));
  return geometry;
}

/** The same shape in about this many triangles, each with a normal of its own. */
export async function lighter(geometry, triangles) {
  const source = geometry.clone();
  source.deleteAttribute("normal");
  source.deleteAttribute("uv");
  const whole = mergeVertices(source.index ? source.toNonIndexed() : source);
  const share = Math.min(1, triangles / (whole.index.count / 3));
  const fewer = (await new SimplifyModifier().modify(whole, whole.attributes.position.count * (1 - share))).toNonIndexed();
  fewer.computeVertexNormals();
  return fewer;
}

const colorName = (hex) => `#${hex.toString(16).padStart(6, "0")}`;

/** A color for each triangle: of the wanted ones, the closest to that of its first corner. */
function byColor(geometry, hexes) {
  const wanted = hexes.map((hex) => ({ name: colorName(hex), color: new THREE.Color(hex) }));
  const { position, normal, color } = geometry.attributes;
  const found = new Map();
  const own = new THREE.Color();
  const apart = (a, b) => (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2;
  for (let index = 0; index < position.count; index += 3) {
    own.fromBufferAttribute(color, index);
    const { name } = wanted.reduce((best, each) => (apart(each.color, own) < apart(best.color, own) ? each : best));
    const part = found.get(name) ?? { position: [], normal: [] };
    found.set(name, part);
    for (const corner of [index, index + 1, index + 2]) {
      part.position.push(position.getX(corner), position.getY(corner), position.getZ(corner));
      part.normal.push(normal.getX(corner), normal.getY(corner), normal.getZ(corner));
    }
  }
  return [...found].map(([name, part]) => {
    const each = new THREE.BufferGeometry();
    for (const [key, values] of Object.entries(part)) each.setAttribute(key, new THREE.Float32BufferAttribute(values, 3));
    return [name, each];
  });
}

/** The colors each pest is painted in, and how the game pulls its model wide, tall and long. */
const PESTS = { slug: { colors: Object.values(SLUG_COLORS), shape: SLUG_SHAPE }, crow: { colors: Object.values(CROW_COLORS), shape: [1, 1, 1] } };

/** One of the game's own pests, sitting still: posed by a clip, its wings folded, `size` meters tall and put down by the middle of its base. */
async function pest({ pest: name, file, clip, fold = 1, size, turn = 0, at, triangles }) {
  const { scene, animations } = await loadGltf(file);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(animations.find(({ name }) => name === clip)).play();
  mixer.update(0);
  scene.traverse((each) => /^Wing1/.test(each.name) && each.scale.setScalar(fold));
  scene.updateMatrixWorld(true);
  const { colors, shape } = PESTS[name];
  // The slug's eyes are a mesh of their own.
  const posed = meshesIn(scene).map((mesh) => {
    const each = new THREE.BufferGeometry();
    const { color, position } = mesh.geometry.attributes;
    const points = Array.from({ length: position.count }, (_, index) => mesh.getVertexPosition(index, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).toArray());
    each.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
    each.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: color.count * 3 }, (_, at) => color.getComponent(Math.floor(at / 3), at % 3)), 3));
    return each.setIndex(mesh.geometry.index).toNonIndexed();
  });
  const light = await lighter(mergeGeometries(posed).scale(...shape), triangles);
  light.computeBoundingBox();
  const { min, max } = light.boundingBox;
  const scale = size / (max.y - min.y);
  const place = new THREE.Matrix4()
    .makeTranslation(...at)
    .multiply(new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(turn)))
    .multiply(new THREE.Matrix4().makeScale(scale, scale, scale))
    .multiply(new THREE.Matrix4().makeTranslation(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2));
  return byColor(light.applyMatrix4(place), colors);
}

/** Everything of one worn thing, by color, on its bone. */
export async function worn(each, skeleton) {
  const parts = await (each.pest ? pest(each) : piece(each));
  return parts.map(([color, geometry]) => ({ color, geometry: onBone(geometry, each.bone, skeleton) }));
}
