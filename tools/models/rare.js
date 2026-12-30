// Makes rare.glb, the rare things to wear, from the farmers' own files and the crow's: no pack is needed.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { POINTS_A_METER } from "../../client/src/art/farmerParts";
import { OVER } from "../../client/src/art/rareParts";
import { pack } from "./farmer.js";
import { loadGltf, meshesIn } from "./pieces.js";
import { FOR_BOTH, FOR_EACH } from "./rareShapes.js";
import { restOf, sculpt } from "./sculpt.js";
import { lighter, onBone } from "./worn.js";

/** The triangles of one of a body's parts at rest, in meters. */
function trianglesOf(scene, part) {
  const found = scene.getObjectByName(part);
  if (!found) throw new Error(`The body has no ${part}`);
  return meshesIn(found).flatMap(({ geometry: { index, attributes } }) => {
    const corner = (at) => new THREE.Vector3().fromBufferAttribute(attributes.position, index.getX(at)).divideScalar(POINTS_A_METER);
    return Array.from({ length: index.count / 3 }, (_, at) => new THREE.Triangle(corner(at * 3), corner(at * 3 + 1), corner(at * 3 + 2)));
  });
}

/** Every place a ray meets one of these. */
function met(triangles, from, way) {
  const ray = new THREE.Ray(new THREE.Vector3(...from), new THREE.Vector3(...way));
  return triangles.flatMap(({ a, b, c }) => ray.intersectTriangle(a, b, c, false, new THREE.Vector3()) ?? []);
}

const FAR = 3;
/** Where the outside of what is worn underneath lies, so that a strap or a heart can lie on it. Beside it, the nearest place that is on it. */
function touching(scene, over) {
  const surface = (part) => {
    const triangles = trianglesOf(scene, part);
    return (x, y, sign) => {
      for (let near = x; ; near *= 0.9) {
        const [first] = met(triangles, [near, y, sign * FAR], [0, 0, -sign]).sort((a, b) => sign * (b.z - a.z));
        if (first) return first.z;
        if (Math.abs(near) < 0.004) throw new Error(`Nothing of ${part} at ${x}, ${y}`);
      }
    };
  };
  const top = trianglesOf(scene, over.top);
  return {
    top: surface(over.top),
    trousers: surface(over.trousers),
    /** The top of an arm, which rests along x with its middle at this z. */
    over: (x, z, middle = 0.06) => {
      for (let near = z; ; near = middle + (near - middle) * 0.8) {
        const heights = met(top, [x, FAR, near], [0, -1, 0]).map(({ y }) => y);
        if (heights.length > 0) return Math.max(...heights);
        if (Math.abs(near - middle) < 0.001) throw new Error(`No arm at ${x}, ${z}`);
      }
    },
    wide: (y) => Math.max(0.1, ...met(top, [0, y, 0.06], [1, 0, 0]).map(({ x }) => x)),
  };
}

const FEET = /^(Foot|PT)/;
const clamp = (value) => Math.min(1, Math.max(0, value));

/**
 * Bare legs, out of the only ones there are: the part with the beach shorts. The shorts are drawn in to the thigh under them, and the
 * feet, which have gaps where the sandals were, are made anew in one piece with fewer faces.
 */
async function bareLegs(scene, skeleton, { legs, knee, apart }) {
  const [skin, feet] = [{ position: [], normal: [], skinIndex: [], skinWeight: [] }, { L: [], R: [] }];
  const drawnIn = (point) => {
    const side = Math.sign(point.x) || 1;
    const share = clamp((point.y - knee) / (legs - knee));
    const [x, z] = [side * apart * (1 - 0.08 * share), 0.09 - 0.03 * share];
    const [dx, dz] = [point.x - x, point.z - z];
    const long = Math.hypot(dx, dz);
    const wanted = Math.min(long, 0.066 + 0.034 * share);
    // At the hips the cloth is as wide as she or he is.
    const pull = clamp((legs - 0.01 - point.y) / 0.1);
    const scale = long > 0 ? 1 + (wanted / long - 1) * pull : 1;
    return new THREE.Vector3(x + dx * scale, point.y, z + dz * scale);
  };
  for (const mesh of meshesIn(scene.getObjectByName("trousers-beach"))) {
    const { index, attributes } = mesh.geometry;
    const isCloth = ["Trousers", "cream"].includes(mesh.material.name);
    for (let at = 0; at < index.count; at += 3) {
      const corners = [0, 1, 2].map((each) => index.getX(at + each));
      const points = corners.map((corner) => new THREE.Vector3().fromBufferAttribute(attributes.position, corner).divideScalar(POINTS_A_METER));
      const heaviest = corners.map((corner) => skeleton.bones[attributes.skinIndex.getX(corner)].name);
      if (heaviest.every((name) => FEET.test(name))) {
        feet[points[0].x > 0 ? "L" : "R"].push(...points.flatMap((point) => point.toArray()));
        continue;
      }
      if (mesh.material.name === "red") continue;
      const placed = isCloth ? points.map(drawnIn) : points;
      const normal = placed[1].clone().sub(placed[0]).cross(placed[2].clone().sub(placed[0])).normalize();
      corners.forEach((corner, each) => {
        skin.position.push(...placed[each].toArray());
        skin.normal.push(...normal.toArray());
        for (const slot of [0, 1, 2, 3]) {
          skin.skinIndex.push(attributes.skinIndex.getComponent(corner, slot));
          skin.skinWeight.push(attributes.skinWeight.getComponent(corner, slot));
        }
      });
    }
  }
  const legsOnly = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["normal", 3], ["skinWeight", 4]]) legsOnly.setAttribute(name, new THREE.Float32BufferAttribute(skin[name], size));
  legsOnly.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skin.skinIndex, 4));
  const foot = async (side) => onBone(await lighter(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(feet[side], 3)), 84), `Foot${side}`, skeleton);
  const both = await Promise.all(["L", "R"].map(foot));
  return { legs: [{ color: "Skin", geometry: legsOnly }], feet: both.map((geometry) => ({ color: "Skin", geometry })) };
}

/** The crow's two wings, cut off by their bones as it holds them in flight, small and white. They grow from the origin, up and back. */
async function wings(file, { bones, triangles, size, lean, raise }) {
  const { scene, animations } = await loadGltf(file);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(animations.find(({ name }) => name === "Flying_Idle")).play();
  mixer.update(0);
  scene.updateMatrixWorld(true);
  const [mesh] = meshesIn(scene);
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const heaviest = (at) => {
    const weights = [0, 1, 2, 3].map((slot) => skinWeight.getComponent(at, slot));
    return mesh.skeleton.bones[skinIndex.getComponent(at, weights.indexOf(Math.max(...weights)))].name;
  };
  const { index } = mesh.geometry;
  const points = [];
  for (let at = 0; at < index.count; at += 3) {
    const corners = [0, 1, 2].map((corner) => index.getX(at + corner));
    if (corners.every((corner) => bones.test(heaviest(corner)))) points.push(...corners.flatMap((corner) => mesh.getVertexPosition(corner, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).toArray()));
  }
  const cut = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  const light = await lighter(cut, triangles);
  light.computeBoundingBox();
  const { min, max } = light.boundingBox;
  const scale = size / (max.x - min.x);
  light.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -max.z).scale(scale, scale, scale).applyMatrix4(new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(lean)));
  // Their tips go up, each wing by itself, so the two stand in a V behind the shoulders.
  const { position } = light.attributes;
  const angle = THREE.MathUtils.degToRad(raise);
  for (let at = 0; at < position.count; at += 1) {
    const point = new THREE.Vector3().fromBufferAttribute(position, at);
    position.setXYZ(at, ...point.applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.sign(point.x) * angle).toArray());
  }
  light.computeVertexNormals();
  return light;
}

export async function rare({ bodies, crow, wings: how }) {
  const scene = new THREE.Scene();
  const notes = [];
  const add = (name, pieces) => {
    const whole = pack(pieces);
    const mesh = new THREE.Mesh(whole.geometry, whole.materials);
    mesh.name = name;
    scene.add(mesh);
    notes.push(`${name}: ${whole.triangles} triangles, ${whole.points} points`);
  };
  const made = (rest, shape, body) => {
    const sculptor = sculpt(rest);
    shape(sculptor, body);
    return sculptor.pieces();
  };
  for (const [index, { id, file, bust }] of bodies.entries()) {
    const { scene: body } = await loadGltf(file);
    const { skeleton } = meshesIn(body).find((mesh) => mesh.isSkinnedMesh);
    const rest = restOf(skeleton);
    if (index === 0) {
      for (const [name, shape] of Object.entries(FOR_BOTH)) add(name, made(rest, shape));
      const white = onBone(await wings(crow, { ...how, bones: /^Wing/ }), "Chest", skeleton);
      add("extra-wings", [{ color: "#ffffff", geometry: mergeGeometries([white]) }]);
    }
    const [thigh, shin, foot] = ["UpperLegL", "LowerLegL", "FootL"].map((bone) => rest.get(bone).at);
    const measures = { legs: thigh.y, knee: shin.y, apart: thigh.x, waist: rest.get("Abdomen").at.y, bust };
    const bare = await bareLegs(body, skeleton, measures);
    const bareUnder = { "trousers-figLeaf": [...bare.legs, ...bare.feet], "trousers-fallenTrousers": bare.feet };
    for (const [name, shape] of Object.entries(FOR_EACH)) {
      const over = OVER[id][name]?.part;
      const worn = touching(body, { top: (name.startsWith("top-") && over) || "top-casual", trousers: (name.startsWith("trousers-") && over) || "trousers-beach" });
      const pieces = [...(bareUnder[name] ?? []), ...made(rest, shape, { ...measures, isBare: id === "man", worn: { ...worn, ankle: foot.x } })];
      if (pieces.length > 0) add(`${id}-${name}`, pieces);
    }
  }
  return { scene, animations: [], notes };
}
