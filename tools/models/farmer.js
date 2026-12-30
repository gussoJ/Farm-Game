// Cuts the packs' characters into the parts a farmer is put together from, all on one skeleton.
import * as THREE from "three";
import { POINTS_A_METER } from "../../client/src/art/farmerParts";
import { loadGltf, meshesIn, named, pickClips } from "./pieces.js";
import { lighter, worn } from "./worn.js";

/** The bone each of these ends at. Along it a borrowed part is stretched, so a man's shorts reach a woman's knees. */
const NEXT = { Hips: "Abdomen", Abdomen: "Torso", Torso: "Chest", UpperLegL: "LowerLegL", UpperLegR: "LowerLegR", LowerLegL: "FootL", LowerLegR: "FootR", UpperArmL: "LowerArmL", UpperArmR: "LowerArmR" };

/** Where each bone rests, in meters. */
const restOf = ({ bones, boneInverses }) => new Map(bones.map(({ name }, index) => [name, new THREE.Vector3().setFromMatrixPosition(boneInverses[index].clone().invert())]));

/** Moves a part from the body it was made for to another: each point goes with its bones. Between equal bodies nothing moves. */
function fit(geometry, from, to) {
  const [old, now] = [restOf(from), restOf(to)];
  const moves = from.bones.map(({ name }) => {
    const [start, end] = [old.get(name), now.get(name)];
    const next = NEXT[name];
    if (!next) return (point) => point.clone().sub(start).add(end);
    const along = old.get(next).clone().sub(start);
    const longer = now.get(next).distanceTo(end) / along.length() - 1;
    along.normalize();
    return (point) => {
      const arm = point.clone().sub(start);
      return arm.addScaledVector(along, arm.dot(along) * longer).add(end);
    };
  });
  const { position, skinIndex, skinWeight } = geometry.attributes;
  for (let index = 0; index < position.count; index += 1) {
    const point = new THREE.Vector3().fromBufferAttribute(position, index);
    const sum = new THREE.Vector3();
    for (const slot of [0, 1, 2, 3]) {
      const weight = skinWeight.getComponent(index, slot);
      if (weight > 0) sum.addScaledVector(moves[skinIndex.getComponent(index, slot)](point), weight);
    }
    position.setXYZ(index, ...sum.toArray());
  }
  return geometry;
}

/** Four weights as whole bytes that still add up to all of it. */
function bytesOf(weights) {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const bytes = weights.map((weight) => Math.round((weight / total) * 255));
  const most = bytes.indexOf(Math.max(...bytes));
  return bytes.map((byte, slot) => (slot === most ? byte + 255 - bytes.reduce((sum, each) => sum + each, 0) : byte));
}

const materials = new Map();
/** One material for each color of the whole file. */
function shared(color) {
  if (!materials.has(color)) materials.set(color, named(color));
  return materials.get(color);
}

/** Whether two triangles are the halves of one flat face: they had one normal and share an edge. `edge` is that edge, in the first one's order. */
function halves(one, other, normalOf) {
  if (!other || normalOf(one.source[0]) !== normalOf(other.source[0])) return null;
  const at = [0, 1, 2].find((corner) => {
    const [from, to] = [one.points[corner], one.points[(corner + 1) % 3]];
    return [0, 1, 2].some((each) => other.points[each] === to && other.points[(each + 1) % 3] === from);
  });
  return at === undefined ? null : at;
}

const turnedTo = (points, first) => [0, 1, 2].map((corner) => points[(first + corner) % 3]);

/**
 * The corners of triangles, written so that the game can work out the normals the files leave out: the halves of a face go around the
 * same corner, `a b c` and `a c d`, and no other two neighbors do.
 */
function cornersOf(triangles, normalOf) {
  const corners = [];
  for (let at = 0; at < triangles.length; at += 1) {
    const [one, other] = [triangles[at], triangles[at + 1]];
    const edge = halves(one, other, normalOf);
    if (edge === null) {
      const next = other?.points;
      const isMistaken = next && next[0] === one.points[0] && next[1] === one.points[2];
      corners.push(...turnedTo(one.points, isMistaken ? 1 : 0));
      continue;
    }
    const first = turnedTo(one.points, (edge + 1) % 3);
    corners.push(...first, ...turnedTo(other.points, other.points.indexOf(first[0])));
    at += 1;
  }
  return corners;
}

/** Joins pieces into one small geometry with a group for each color. Points are whole numbers and shared by all colors. */
export function pack(pieces) {
  const found = new Map();
  const [position, skinIndex, skinWeight] = [[], [], []];
  const colors = new Map();
  for (const { color, geometry } of pieces) {
    const { position: at, normal, skinIndex: bones, skinWeight: weights } = geometry.attributes;
    const pointOf = (index) => {
      const point = [at.getX(index), at.getY(index), at.getZ(index)].map((value) => Math.round(value * POINTS_A_METER));
      const share = bytesOf([0, 1, 2, 3].map((slot) => weights.getComponent(index, slot)));
      const bound = share.map((byte, slot) => (byte > 0 ? bones.getComponent(index, slot) : 0));
      const key = [...point, ...bound, ...share].join();
      if (!found.has(key)) {
        found.set(key, found.size);
        position.push(...point);
        skinIndex.push(...bound);
        skinWeight.push(...share);
      }
      return found.get(key);
    };
    const sources = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: at.count }, (_, index) => index);
    const triangles = Array.from({ length: sources.length / 3 }, (_, index) => sources.slice(index * 3, index * 3 + 3))
      .map((source) => ({ source, points: source.map(pointOf) }))
      // Points that became one leave a triangle with nothing in it.
      .filter(({ points }) => new Set(points).size === 3);
    const normalOf = (index) => [normal.getX(index), normal.getY(index), normal.getZ(index)].map((value) => value.toFixed(3)).join();
    colors.set(color, [...(colors.get(color) ?? []), ...cornersOf(triangles, normalOf)]);
  }
  const packed = new THREE.BufferGeometry();
  packed.setAttribute("position", new THREE.Int16BufferAttribute(position, 3));
  packed.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(skinIndex, 4));
  packed.setAttribute("skinWeight", new THREE.Uint8BufferAttribute(skinWeight, 4, true));
  packed.setIndex(new THREE.Uint16BufferAttribute([...colors.values()].flat(), 1));
  let start = 0;
  [...colors.values()].forEach((corners, material) => {
    packed.addGroup(start, corners.length, material);
    start += corners.length;
  });
  return { geometry: packed, materials: [...colors.keys()].map(shared), triangles: start / 3, points: found.size };
}

/**
 * One mesh of a character, a piece for each of its materials, moved onto this body. A material whose color is null is left off.
 * `most` is the most triangles a material may keep, `grow` and `up` make a crown sit on other hair.
 */
async function skinned({ file, mesh: name, colors, most = {}, grow = 1, up = 0 }, body, open) {
  const { scene } = await open(file);
  const meshes = meshesIn(scene).filter((mesh) => mesh.name === name || mesh.parent?.name === name);
  if (meshes.length === 0) throw new Error(`${file} has no ${name}`);
  const pieces = meshes.map(async (mesh) => {
    const material = mesh.material.name;
    const color = colors[material];
    if (color === undefined) throw new Error(`No color chosen for ${material} of ${name}`);
    if (color === null) return [];
    const geometry = fit(most[material] ? await lighter(mesh.geometry, most[material]) : mesh.geometry.clone(), mesh.skeleton, body);
    geometry.computeBoundingBox();
    const { x, y, z } = geometry.boundingBox.getCenter(new THREE.Vector3());
    return [{ color, geometry: geometry.translate(-x, -y, -z).scale(grow, grow, grow).translate(x, y + up, z) }];
  });
  return (await Promise.all(pieces)).flat();
}

/** How fast the ground must pass under a looping clip for the planted foot to stay still, in meters per second. */
function strideSpeed(root, clip) {
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clip).play();
  const feet = ["FootL", "FootR"].map((name) => root.getObjectByName(name));
  const steps = 120;
  const path = Array.from({ length: steps + 1 }, (_, step) => {
    mixer.setTime((clip.duration * step) / steps);
    root.updateMatrixWorld(true);
    return feet.map((foot) => foot.getWorldPosition(new THREE.Vector3()));
  });
  mixer.stopAllAction();
  const speeds = feet.flatMap((_, foot) => {
    const lowest = Math.min(...path.map((at) => at[foot].y));
    return path.slice(1).flatMap((at, index) => {
      const planted = at[foot].y < lowest + 0.03 && path[index][foot].y < lowest + 0.03;
      const moved = at[foot].clone().sub(path[index][foot]).setY(0).length();
      return planted ? [(moved * steps) / clip.duration] : [];
    });
  });
  return speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length;
}

/** The same movement in another time. */
function paced(clip, pace) {
  for (const track of clip.tracks) track.times = track.times.map((time) => time * pace);
  return new THREE.AnimationClip(clip.name, clip.duration * pace, clip.tracks);
}

/** One body: its skeleton with the Seed Shooter in its hand, its clips, and everything it can wear. */
export async function farmer({ skeleton: file, shooter, clips, pace, strides, parts }) {
  const opened = new Map();
  const open = (each) => {
    if (!opened.has(each)) opened.set(each, loadGltf(each));
    return opened.get(each);
  };
  const { scene, animations } = await loadGltf(file);
  const [{ skeleton }] = meshesIn(scene);
  for (const mesh of meshesIn(scene)) mesh.removeFromParent();
  const kept = pickClips(animations, clips, scene).map((clip) => paced(clip, pace));
  const notes = kept.filter((clip) => strides.includes(clip.name)).map((clip) => `${clip.name}: feet match ${strideSpeed(scene, clip).toFixed(2)} m/s`);

  const gun = pack(await skinned(shooter, skeleton, open));
  const held = new THREE.SkinnedMesh(gun.geometry, gun.materials);
  held.name = "shooter";
  (scene.getObjectByName("CharacterArmature") ?? scene).add(held);
  held.bind(skeleton, new THREE.Matrix4());

  for (const { name, pieces } of parts) {
    const whole = pack((await Promise.all(pieces.map((each) => (each.bone ? worn(each, skeleton) : skinned(each, skeleton, open))))).flat());
    const mesh = new THREE.Mesh(whole.geometry, whole.materials);
    mesh.name = name;
    scene.add(mesh);
    notes.push(`${name}: ${whole.triangles} triangles, ${whole.points} points`);
  }
  return { scene, animations: kept, notes };
}
