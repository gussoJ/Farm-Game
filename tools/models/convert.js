import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { CROW_COLORS } from "../../client/src/art/palette";
import { shapeBeetle } from "./beetle.js";
import { shapeBody } from "./body.js";
import { farmer } from "./farmer.js";
import { magpieColor, shapeMagpie } from "./magpie.js";
import { loadGltf, meshesIn, named, partsOf, pickClips, piece } from "./pieces.js";
import { rare } from "./rare.js";
import { shapeSlug } from "./slug.js";
import { shapeSpitter } from "./spitter.js";
import { toyPieces } from "./toy.js";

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

/** A new model put together from pieces of the packs' models. */
async function kit({ name, pieces }) {
  const parts = new Map();
  for (const each of pieces) {
    for (const [material, geometry] of await piece(each)) parts.set(material, [...(parts.get(material) ?? []), geometry]);
  }
  return assemble(name, new Map([...parts].map(([material, geometries]) => [material, mergeGeometries(geometries)])));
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

/** One of the bodies the owner chooses from: a monster reshaped by its recipe, and what the recipe puts on or beside it. */
async function body(job) {
  const model = await monster(job);
  shapeBody(model.scene, meshesIn(model.scene), job);
  const scene = new THREE.Scene();
  scene.add(model.scene);
  for (const each of job.beside ?? [{ name: "Extras", pieces: job.pieces ?? [] }]) scene.add(await kit(each));
  return { ...model, scene };
}

async function build(job) {
  if (job.kind === "body") return body(job);
  if (job.kind === "spitter") return spitter(job);
  if (job.kind === "beetle") return beetle(job);
  if (job.kind === "farmer") return farmer(job);
  if (job.kind === "rare") return rare(job);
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
