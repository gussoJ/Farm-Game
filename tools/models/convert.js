import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { CROW_COLORS } from "../../client/src/art/palette";
import { shapeBeetle } from "./beetle.js";
import { magpieColor, shapeMagpie } from "./magpie.js";
import { shapeSlug } from "./slug.js";
import { shapeSpitter } from "./spitter.js";
import { toyPieces } from "./toy.js";

/** The FBX files are in centimeters. The game uses meters. */
const FBX_SCALE = 0.01;
const SAME = 1e-4;

const urlOf = (file) => `/@fs${file.split("/").map(encodeURIComponent).join("/")}`;
const loadGltf = (file) => new GLTFLoader().loadAsync(urlOf(file));
const meshesIn = (root) => {
  const found = [];
  root.traverse((each) => each.isMesh && found.push(each));
  return found;
};
/** Colors come from the game's palette by material name, so only the name matters. */
const named = (name) => new THREE.MeshStandardMaterial({ name });

/** Enlarges each separate piece around its own middle. Takes triangles that do not share points. */
function swell(geometry, factor) {
  const { position } = geometry.attributes;
  const points = Array.from({ length: position.count }, (_, index) => new THREE.Vector3().fromBufferAttribute(position, index));
  const keys = points.map((point) => point.toArray().map((value) => value.toFixed(4)).join());
  const links = new Map(keys.map((key) => [key, key]));
  const pieceOf = (key) => (links.get(key) === key ? key : pieceOf(links.get(key)));
  for (let index = 0; index < keys.length; index += 3) {
    for (const next of [index + 1, index + 2]) links.set(pieceOf(keys[next]), pieceOf(keys[index]));
  }
  const boxes = new Map();
  points.forEach((point, index) => {
    const piece = pieceOf(keys[index]);
    boxes.set(piece, (boxes.get(piece) ?? new THREE.Box3()).expandByPoint(point));
  });
  points.forEach((point, index) => {
    const middle = boxes.get(pieceOf(keys[index])).getCenter(new THREE.Vector3());
    position.setXYZ(index, ...point.sub(middle).multiplyScalar(factor).add(middle).toArray());
  });
  return geometry;
}

/** The triangles of an FBX file in meters, by material. Triangles do not share points. */
async function partsOf(file) {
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

/** Normals in one byte per direction instead of four. The light comes in three bands, so nobody can see the difference. */
function lighten(geometry) {
  const { array } = geometry.attributes.normal;
  return geometry.setAttribute("normal", new THREE.BufferAttribute(Int8Array.from(array, (value) => Math.round(value * 127)), 3, true));
}

/** One mesh per model, with one part per material. */
function assemble(name, parts) {
  const group = new THREE.Group();
  group.name = name;
  for (const [material, geometry] of parts) {
    const mesh = new THREE.Mesh(lighten(mergeVertices(geometry)), named(material));
    mesh.name = `${name}_${material}`;
    group.add(mesh);
  }
  return group;
}

async function prop({ name, file, fruit }) {
  const parts = await partsOf(file);
  if (fruit) {
    if (!parts.has(fruit.material)) throw new Error(`${name} has no ${fruit.material} fruit`);
    swell(parts.get(fruit.material), fruit.size);
  }
  return assemble(name, parts);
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
async function piece({ file, colors, keep, holes = [], turn = [0, 0, 0], size, lean = [0, 0, 0], at = [0, 0, 0] }) {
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

/** A new model put together from pieces of the packs' models. */
async function kit({ name, pieces }) {
  const parts = new Map();
  for (const each of pieces) {
    for (const [material, geometry] of await piece(each)) parts.set(material, [...(parts.get(material) ?? []), geometry]);
  }
  return assemble(name, new Map([...parts].map(([material, geometries]) => [material, mergeGeometries(geometries)])));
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

function pickClips(animations, names, root) {
  return names.map((name) => {
    const clip = animations.find((each) => each.name.split("|").pop() === name);
    if (!clip) throw new Error(`No animation called ${name}`);
    return trim(clip, root);
  });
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

async function farmer({ file, shooter, clips, strides }) {
  const { scene, animations } = await loadGltf(file);
  const gun = meshesIn((await loadGltf(shooter)).scene).filter((mesh) => mesh.parent?.name === "Pistol" || mesh.name.startsWith("Pistol"));
  const [body] = meshesIn(scene);
  const armature = scene.getObjectByName("CharacterArmature") ?? scene;
  for (const part of gun) {
    // Both characters use the same skeleton, so the part fits without changes.
    const mesh = new THREE.SkinnedMesh(part.geometry, named(`Shooter_${part.material.name}`));
    mesh.name = `Shooter_${part.material.name}`;
    armature.add(mesh);
    mesh.bind(body.skeleton, part.bindMatrix);
  }
  for (const mesh of meshesIn(scene)) {
    mesh.geometry.deleteAttribute("uv");
    mesh.material = named(mesh.material.name);
  }
  const kept = pickClips(animations, clips, scene);
  const notes = kept.filter((clip) => strides.includes(clip.name)).map((clip) => `${clip.name}: feet match ${strideSpeed(scene, clip).toFixed(2)} m/s`);
  return { scene, animations: kept, notes: [...notes, `shooter parts: ${gun.length}`] };
}

/** The monsters' colors live in a texture. Copies them onto the points, so they can share the game's material. */
async function monster({ file, clips, name, recolor }) {
  const { scene, animations } = await loadGltf(file);
  for (const mesh of meshesIn(scene)) {
    const { image } = mesh.material.map;
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    const { uv } = mesh.geometry.attributes;
    const colors = new Float32Array(uv.count * 3);
    const color = new THREE.Color();
    for (let index = 0; index < uv.count; index += 1) {
      const x = Math.min(image.width - 1, Math.floor((uv.getX(index) % 1) * image.width));
      const y = Math.min(image.height - 1, Math.floor((uv.getY(index) % 1) * image.height));
      const at = (y * image.width + x) * 4;
      color.setRGB(data[at] / 255, data[at + 1] / 255, data[at + 2] / 255, THREE.SRGBColorSpace);
      if (recolor) color.setHex(recolor(color.getHex(), boneOf(mesh, index)));
      color.toArray(colors, index * 3);
    }
    mesh.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    mesh.geometry.deleteAttribute("uv");
    mesh.material = new THREE.MeshStandardMaterial({ name, vertexColors: true });
  }
  return { scene, animations: pickClips(animations, clips, scene), notes: [] };
}

/** The name of the bone that moves a point the most. */
function boneOf(mesh, index) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const weights = [0, 1, 2, 3].map((slot) => skinWeight.getComponent(index, slot));
  return mesh.skeleton.bones[skinIndex.getComponent(index, weights.indexOf(Math.max(...weights)))].name;
}

const PIGEON_PARTS = { 0x5c458b: "body", 0xcc9129: "beak", 0x1e1f22: "pupils" };
const PIGEON_GRAY = 0x8f92a0;

function pigeonPart(original, bone) {
  // The pigeon's wing feathers and eyes share one gray. Only the bone tells them apart.
  const part = original === PIGEON_GRAY ? (bone.startsWith("Wing") ? "feathers" : "eyes") : PIGEON_PARTS[original];
  if (!part) throw new Error(`The pigeon has an unknown color ${original.toString(16)}`);
  return part;
}

const crowColor = (original, bone) => CROW_COLORS[pigeonPart(original, bone)];

/** The pigeon's wings span 4.1 units. This makes it a big, readable crow of about 1.7 meters. */
const CROW_SCALE = 0.42;

async function crow(job) {
  const model = await monster({ ...job, name: "Crow", recolor: crowColor });
  model.scene.scale.setScalar(CROW_SCALE);
  return model;
}

/** Half again as big as a crow. */
const QUEEN_SCALE = CROW_SCALE * 1.5;

async function magpie(job) {
  const model = await monster({ ...job, name: "Magpie", recolor: (original, bone) => magpieColor(pigeonPart(original, bone), bone) });
  shapeMagpie(meshesIn(model.scene));
  model.scene.scale.setScalar(QUEEN_SCALE);
  return model;
}

async function slug(job) {
  const model = await monster({ ...job, name: "Slug" });
  shapeSlug(meshesIn(model.scene));
  return model;
}

async function beetle(job) {
  const model = await monster({ ...job, name: "Beetle" });
  shapeBeetle(meshesIn(model.scene), job.shape);
  return model;
}

async function spitter(job) {
  const model = await monster({ ...job, name: "Spitter" });
  shapeSpitter(model.scene, meshesIn(model.scene));
  return model;
}

async function build(job) {
  if (job.kind === "spitter") return spitter(job);
  if (job.kind === "beetle") return beetle(job);
  if (job.kind === "farmer") return farmer(job);
  if (job.kind === "slug") return slug(job);
  if (job.kind === "crow") return crow(job);
  if (job.kind === "magpie") return magpie(job);
  const scene = new THREE.Scene();
  if (job.kind === "toy") {
    const pieces = toyPieces(job.shape);
    for (const { name, parts } of pieces) scene.add(assemble(name, parts));
    return { scene, animations: [], notes: [`${pieces.length} pieces`] };
  }
  for (const model of job.models) scene.add(await (model.pieces ? kit(model) : prop(model)));
  return { scene, animations: [], notes: [`${job.models.length} models`] };
}

window.convert = async (job) => {
  const { scene, animations, notes } = await build(job);
  const buffer = await new GLTFExporter().parseAsync(scene, { binary: true, animations, onlyVisible: false });
  let binary = "";
  const bytes = new Uint8Array(buffer);
  for (let at = 0; at < bytes.length; at += 32768) binary += String.fromCharCode(...bytes.subarray(at, at + 32768));
  return { data: btoa(binary), notes };
};
