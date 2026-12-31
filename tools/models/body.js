// A pest the packs do not have, tried out on one of their monsters: its parts repainted, sized or left out, and the whole pulled to its size.
import * as THREE from "three";
import { PALETTE } from "../../client/src/art/palette";

/** A color of the palette by its name, or one of the body's own as "#rrggbb". */
function hexOf(color) {
  const hex = color.startsWith("#") ? Number.parseInt(color.slice(1), 16) : PALETTE[color];
  if (hex === undefined) throw new Error(`No color called ${color}`);
  return hex;
}
const inside = ([low, high], point) => point.toArray().every((value, axis) => value >= low[axis] && value <= high[axis]);

/** The parts' rule for every point: the first whose old color and box fit. Boxes are in shares of the body's width, height and length. */
function sort(mesh, parts) {
  const { position, color } = mesh.geometry.attributes;
  const box = new THREE.Box3().setFromBufferAttribute(position).applyMatrix4(mesh.matrixWorld);
  const size = box.getSize(new THREE.Vector3());
  const tint = new THREE.Color();
  const unknown = new Map();
  const rules = Array.from({ length: position.count }, (_, index) => {
    const share = new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld).sub(box.min).divide(size);
    const was = tint.fromBufferAttribute(color, index).getHexString(THREE.SRGBColorSpace);
    const rule = parts.findIndex((part) => (!part.was || [part.was].flat().includes(was)) && (!part.in || inside(part.in, share)));
    if (rule < 0) unknown.set(was, (unknown.get(was) ?? 0) + 1);
    return rule;
  });
  if (unknown.size > 0) throw new Error(`No part takes the colors ${[...unknown].map(([hex, count]) => `${hex} (${count})`).join(", ")}`);
  return rules;
}

/** Sizes one part about a point of its own box, given in shares of it: the middle unless `about` says otherwise. */
function resize(mesh, picked, { by, about = [0.5, 0.5, 0.5] }) {
  const { position } = mesh.geometry.attributes;
  const back = mesh.matrixWorld.clone().invert();
  const points = picked.map((index) => new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld));
  const box = new THREE.Box3().setFromPoints(points);
  const pivot = box.min.clone().add(box.getSize(new THREE.Vector3()).multiply(new THREE.Vector3(...about)));
  const factor = new THREE.Vector3(...(typeof by === "number" ? [by, by, by] : by));
  points.forEach((point, at) => position.setXYZ(picked[at], ...point.sub(pivot).multiply(factor).add(pivot).applyMatrix4(back).toArray()));
}

/** Leaves out every triangle whose three corners all belong to parts that are cut. */
function cut(geometry, isCut) {
  const corners = Array.from(geometry.index.array);
  const kept = [];
  for (let at = 0; at < corners.length; at += 3) {
    const triangle = corners.slice(at, at + 3);
    if (!triangle.every(isCut)) kept.push(...triangle);
  }
  geometry.setIndex(kept);
}

/**
 * `parts` are tried in order on every point of the monster. A part may get a new color (`to`), be sized (`by`, `about`) or be left out
 * (`cut`). Then the whole is pulled by `stretch` and made `tall` meters high.
 */
export function shapeBody(scene, meshes, { parts, stretch = [1, 1, 1], tall }) {
  scene.updateMatrixWorld(true);
  const paint = new THREE.Color();
  for (const mesh of meshes) {
    const rules = sort(mesh, parts);
    const { color } = mesh.geometry.attributes;
    rules.forEach((rule, index) => parts[rule].to && paint.setHex(hexOf(parts[rule].to), THREE.SRGBColorSpace).toArray(color.array, index * 3));
    parts.forEach((part, rule) => {
      const picked = rules.flatMap((each, index) => (each === rule ? [index] : []));
      if (part.by && picked.length > 0) resize(mesh, picked, part);
    });
    cut(mesh.geometry, (index) => parts[rules[index]].cut === true);
  }
  const height = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).y;
  scene.scale.set(...stretch.map((each) => (each * tall) / (height * stretch[1])));
}
