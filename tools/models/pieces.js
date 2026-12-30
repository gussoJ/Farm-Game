// Opens the packs' models and cuts pieces out of them.
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** The FBX files are in centimeters. The game uses meters. */
const FBX_SCALE = 0.01;
const SAME = 1e-4;

const urlOf = (file) => `/@fs${file.split("/").map(encodeURIComponent).join("/")}`;
export const loadGltf = (file) => new GLTFLoader().loadAsync(urlOf(file));
export const meshesIn = (root) => {
  const found = [];
  root.traverse((each) => each.isMesh && found.push(each));
  return found;
};
/** Colors come from the game's palette by material name, so only the name matters. */
export const named = (name) => new THREE.MeshStandardMaterial({ name });

/** The triangles of an FBX file in meters, by material. Triangles do not share points. */
export async function partsOf(file) {
  const root = await new FBXLoader().loadAsync(urlOf(file));
  root.scale.multiplyScalar(FBX_SCALE);
  root.updateMatrixWorld(true);
  const parts = new Map();
  for (const mesh of meshesIn(root)) {
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    const materials = [mesh.material].flat();
    const groups = geometry.groups.length > 0 ? geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    for (const { start, count, materialIndex } of groups) {
      const part = new THREE.BufferGeometry();
      for (const key of ["position", "normal"]) {
        const { array } = geometry.attributes[key];
        part.setAttribute(key, new THREE.BufferAttribute(array.slice(start * 3, Math.min(array.length, (start + count) * 3)), 3));
      }
      const material = materials[materialIndex].name.replace(/\.\d+$/, "");
      parts.set(material, [...(parts.get(material) ?? []), part]);
    }
  }
  return new Map([...parts].map(([material, geometries]) => [material, mergeGeometries(geometries)]));
}

const boxOf = ([low, high]) => new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high));

/** Keeps only the triangles whose middle passes a test. */
function pick(geometry, isWanted) {
  const { position, normal } = geometry.attributes;
  const corner = (index) => new THREE.Vector3().fromBufferAttribute(position, index);
  const kept = Array.from({ length: position.count }, (_, index) => index).filter((index) => {
    const first = index - (index % 3);
    return isWanted(corner(first).add(corner(first + 1)).add(corner(first + 2)).divideScalar(3));
  });
  const result = new THREE.BufferGeometry();
  for (const [key, source] of Object.entries({ position, normal })) {
    const values = kept.flatMap((index) => [source.getX(index), source.getY(index), source.getZ(index)]);
    result.setAttribute(key, new THREE.Float32BufferAttribute(values, 3));
  }
  return result;
}

const turned = (degrees) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...degrees.map(THREE.MathUtils.degToRad)));

/**
 * One piece of a kit: turned upright, sized in meters, leaned over, then put in place by the middle of its base.
 * `keep` is the one box of the source model to use. `holes` are boxes to leave out, without changing the size of the rest.
 */
export async function piece({ file, colors, keep, holes = [], turn = [0, 0, 0], size, lean = [0, 0, 0], at = [0, 0, 0] }) {
  const parts = [...(await partsOf(file))]
    .filter(([material]) => colors[material])
    .map(([material, geometry]) => [colors[material], (keep ? pick(geometry, (point) => boxOf(keep).containsPoint(point)) : geometry).applyMatrix4(turned(turn))]);
  const box = new THREE.Box3();
  for (const [, geometry] of parts) box.union(new THREE.Box3().setFromBufferAttribute(geometry.attributes.position));
  if (box.isEmpty()) throw new Error(`Nothing left of ${file}`);
  const full = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  const place = new THREE.Matrix4()
    .makeTranslation(...at)
    .multiply(turned(lean))
    .multiply(new THREE.Matrix4().makeScale(size[0] / full.x, size[1] / full.y, size[2] / full.z))
    .multiply(new THREE.Matrix4().makeTranslation(-middle.x, -box.min.y, -middle.z));
  const isSolid = (point) => !holes.some((hole) => boxOf(hole).containsPoint(point));
  return parts.map(([material, geometry]) => [material, pick(geometry, isSolid).applyMatrix4(place)]);
}

/** Drops animation tracks that never differ from the resting pose. Most do not, and they are most of the file. */
function trim(clip, root) {
  const tracks = clip.tracks.filter((track) => {
    const [bone, property] = [track.name.slice(0, track.name.lastIndexOf(".")), track.name.split(".").pop()];
    const rest = root.getObjectByName(bone)?.[property]?.toArray();
    return !rest || track.values.some((value, index) => Math.abs(value - rest[index % rest.length]) > SAME);
  });
  return new THREE.AnimationClip(clip.name.split("|").pop(), clip.duration, tracks);
}

export function pickClips(animations, names, root) {
  return names.map((name) => {
    const clip = animations.find((each) => each.name.split("|").pop() === name);
    if (!clip) throw new Error(`No animation called ${name}`);
    return trim(clip, root);
  });
}
