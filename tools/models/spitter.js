// Turns one of Quaternius's monsters into a spitter: repainted in the farm's greens with a pale belly,
// and a throat sac under the chin that the game swells and lights before each spit.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { PALETTE } from "../../client/src/art/palette";

/** Leaf-green back, darker spots, a cream belly. The sac is gold, and glows in the game. */
export const SPITTER_COLORS = {
  body: 0x9ccc5a,
  spots: PALETTE.pine,
  belly: 0xf6e7b8,
  eye: PALETTE.cream,
  pupil: 0x1b1a22,
  mouth: 0xb8485a,
  sac: 0xf3d36a,
};
/** The sac's size and place, as shares of the model's height, from the head bone: ahead of it and below it. */
const SAC = { radius: 0.12, ahead: 0.11, down: -0.1 };

/** Share of the height above which the eyes are. */
const EYES_FROM = 0.72;

/** The monster's own colors, sorted by brightness and saturation into the spitter's. */
function repaint(hex) {
  const color = new THREE.Color(hex);
  const { s, l } = color.getHSL({ h: 0, s: 0, l: 0 });
  if (l < 0.12) return SPITTER_COLORS.pupil;
  if (s < 0.12 && l > 0.7) return SPITTER_COLORS.eye;
  if (l < 0.22) return SPITTER_COLORS.spots;
  if (l > 0.72) return SPITTER_COLORS.belly;
  return SPITTER_COLORS.body;
}

/** A soft round sac with a fold or two, so it reads as a throat and not a ball. */
function sacGeometry(radius) {
  const geometry = new THREE.IcosahedronGeometry(radius, 3);
  const { position } = geometry.attributes;
  const point = new THREE.Vector3();
  for (let index = 0; index < position.count; index += 1) {
    point.fromBufferAttribute(position, index);
    const fold = 1 + 0.05 * Math.sin((point.y / radius) * 9) - 0.25 * Math.max(0, point.y / radius);
    position.setXYZ(index, point.x * fold * 1.15, point.y * 0.8, point.z * fold);
  }
  return geometry.deleteAttribute("uv");
}

/**
 * Repaints every point and grows a sac under the chin, on the head bone. Each point gets a `sac` value, 1 on the sac,
 * which the game uses to find, swell and light it alone.
 */
export function shapeSpitter(scene, [mesh]) {
  const { color, position } = mesh.geometry.attributes;
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox;
  const tint = new THREE.Color();
  for (let index = 0; index < color.count; index += 1) {
    const hex = repaint(tint.fromBufferAttribute(color, index).getHex());
    // The frog's belly is as dark as its pupils; only up at the eyes is dark a pupil.
    const low = (position.getY(index) - min.y) / (max.y - min.y) < EYES_FROM;
    tint.setHex(hex === SPITTER_COLORS.pupil && low ? SPITTER_COLORS.belly : hex).toArray(color.array, index * 3);
  }
  scene.updateMatrixWorld(true);
  const head = mesh.skeleton.bones.findIndex((bone) => bone.name === "Head");
  if (head < 0) throw new Error("The spitter has no head bone");
  mesh.geometry.computeBoundingBox();
  const height = mesh.geometry.boundingBox.getSize(new THREE.Vector3()).y;
  // Where the head bone rests, in the mesh's own space.
  const rest = new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[head].clone().invert());
  const middle = rest.add(new THREE.Vector3(0, SAC.down * height, SAC.ahead * height));
  const sac = sacGeometry(SAC.radius * height).translate(middle.x, middle.y, middle.z);
  const count = sac.attributes.position.count;
  const sacColor = new THREE.Color(SPITTER_COLORS.sac);
  sac.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => sacColor.toArray()).flat(), 3));
  sac.setAttribute("skinIndex", new THREE.BufferAttribute(new mesh.geometry.attributes.skinIndex.array.constructor(Array.from({ length: count }, () => [head, 0, 0, 0]).flat()), 4));
  sac.setAttribute("skinWeight", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [1, 0, 0, 0]).flat(), 4));
  sac.setAttribute("sac", new THREE.Float32BufferAttribute(new Array(count).fill(1), 1));
  const body = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  body.setAttribute("sac", new THREE.Float32BufferAttribute(new Array(body.attributes.position.count).fill(0), 1));
  for (const name of Object.keys(body.attributes)) if (!sac.attributes[name]) body.deleteAttribute(name);
  sac.computeVertexNormals();
  mesh.geometry = mergeVertices(mergeGeometries([body, sac.toNonIndexed()]));
  mesh.material.name = "Spitter";
}
