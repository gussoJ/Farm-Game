// Turns the crow's pigeon into the Magpie Queen: black and white, a long fan of a tail, a ruff at the neck,
// and a tiny crown of straw. Her shape, not only her size, tells her from a crow.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PALETTE } from "../../client/src/art/palette";

/** Blue-black with white shoulders and belly; the game adds a blue sheen. */
export const MAGPIE_COLORS = { black: 0x1d2133, white: 0xf4f1ea, beak: 0x2b2c33, eye: PALETTE.cream, pupil: 0x15161c, straw: 0xe8c460, tail: 0x23304f };
/** Shares of the model's height: below `belly` it is white; the wing's inner half is white. */
const BELLY = 0.42;
const TAIL = { long: 1.05, wide: 0.42, lift: 0.1, tilt: 0.35 };
const CROWN = { spikes: 5, ring: 0.15, tall: 0.2, thick: 0.05 };

function boneAt(mesh, name) {
  const index = mesh.skeleton.bones.findIndex((bone) => bone.name === name);
  if (index < 0) throw new Error(`The pigeon has no bone called ${name}`);
  return { index, rest: new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[index].clone().invert()) };
}

/** Points of a new piece, painted one color and bound wholly to one bone. */
function bound(geometry, hex, bone, like) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const count = flat.attributes.position.count;
  const color = new THREE.Color(hex);
  flat.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => color.toArray()).flat(), 3));
  flat.setAttribute("skinIndex", new THREE.BufferAttribute(new like.skinIndex.array.constructor(Array.from({ length: count }, () => [bone, 0, 0, 0]).flat()), 4));
  flat.setAttribute("skinWeight", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [1, 0, 0, 0]).flat(), 4));
  for (const name of Object.keys(flat.attributes)) if (!like[name]) flat.deleteAttribute(name);
  flat.computeVertexNormals();
  return flat;
}

/** A long tail as a flat fan with a notch, two feathers splayed. */
function tail(height, at) {
  const shape = new THREE.Shape();
  const { long, wide } = { long: TAIL.long * height, wide: TAIL.wide * height };
  shape.moveTo(-wide * 0.18, 0);
  shape.lineTo(-wide * 0.5, long);
  shape.lineTo(0, long * 0.86);
  shape.lineTo(wide * 0.5, long);
  shape.lineTo(wide * 0.18, 0);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height * 0.03, bevelEnabled: false });
  return geometry.rotateX(-Math.PI / 2 + TAIL.tilt).translate(at.x, at.y + TAIL.lift * height, at.z);
}

function crown(height, at) {
  const spikes = Array.from({ length: CROWN.spikes }, (_, index) => {
    const turn = (index / CROWN.spikes) * Math.PI * 2;
    const spike = new THREE.ConeGeometry(CROWN.thick * height, CROWN.tall * height, 5);
    return spike.rotateZ(Math.cos(turn) * 0.25).rotateX(-Math.sin(turn) * 0.25).translate(Math.cos(turn) * CROWN.ring * height, CROWN.tall * height * 0.5, Math.sin(turn) * CROWN.ring * height);
  });
  const band = new THREE.TorusGeometry(CROWN.ring * height, CROWN.thick * height * 0.6, 5, 14).rotateX(Math.PI / 2);
  return mergeGeometries([...spikes.map((spike) => spike.deleteAttribute("uv")), band.deleteAttribute("uv")].map((each) => each.toNonIndexed())).translate(at.x, at.y, at.z);
}

/** Whitens her belly and adds her tail and crown. */
export function shapeMagpie([mesh]) {
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox;
  const height = box.max.y - box.min.y;
  const { color, position } = mesh.geometry.attributes;
  const tint = new THREE.Color();
  for (let index = 0; index < color.count; index += 1) {
    const up = (position.getY(index) - box.min.y) / height;
    const hex = tint.fromBufferAttribute(color, index).getHex();
    if (hex === MAGPIE_COLORS.black && up < BELLY) tint.setHex(MAGPIE_COLORS.white).toArray(color.array, index * 3);
  }
  const body = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const like = body.attributes;
  const torso = boneAt(mesh, "Torso");
  const head = boneAt(mesh, "Head");
  const middle = box.getCenter(new THREE.Vector3());
  const behind = new THREE.Vector3(middle.x, torso.rest.y, box.min.z + (box.max.z - box.min.z) * 0.15);
  const top = new THREE.Vector3(middle.x, box.max.y - CROWN.tall * height * 0.3, middle.z);
  mesh.geometry = mergeGeometries([body, bound(tail(height, behind), MAGPIE_COLORS.tail, torso.index, like), bound(crown(height, top), MAGPIE_COLORS.straw, head.index, like)]);
  mesh.material.name = "Magpie";
}

const PARTS = { body: MAGPIE_COLORS.black, beak: MAGPIE_COLORS.beak, eyes: MAGPIE_COLORS.eye, pupils: MAGPIE_COLORS.pupil };

/** The crow's part, by its name, in her colors: white on the inner wing, blue-black at the tips. */
export function magpieColor(part, bone) {
  if (part === "feathers") return bone.startsWith("Wing1") ? MAGPIE_COLORS.white : MAGPIE_COLORS.tail;
  return PARTS[part];
}
