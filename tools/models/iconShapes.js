// Small models that only exist as icons: dishes that read at thumbnail size, and the weapons and machines of the farm.
// Built from turned and cut shapes, and from pieces of the game's own models where there are any.
import * as THREE from "three";
import { PALETTE } from "../../client/src/art/palette";
import { paint, toonMaterial } from "../../client/src/art/toon";

const TURN = Math.PI * 2;
const SHINE = 0xffd98a;
const STEAM = 0xc9dfe0;

/** One painted piece. `at`, `lean` (radians) and `size` place it. */
function part(geometry, color, { at = [0, 0, 0], lean = [0, 0, 0], size = [1, 1, 1] } = {}) {
  const mesh = new THREE.Mesh(paint(geometry.clone(), color), toonMaterial());
  mesh.material.side = THREE.DoubleSide;
  mesh.position.set(...at);
  mesh.rotation.set(...lean);
  mesh.scale.set(...size);
  return mesh;
}
/** A piece of the game's own models, at a height of `tall`. */
function model(geometry, tall, { at = [0, 0, 0], lean = [0, 0, 0], wide = 1 } = {}) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const scale = tall / (max.y - min.y);
  const mesh = new THREE.Mesh(geometry, toonMaterial());
  mesh.position.set((-(min.x + max.x) / 2) * scale * wide, -min.y * scale, (-(min.z + max.z) / 2) * scale * wide);
  mesh.scale.set(scale * wide, scale, scale * wide);
  return group([mesh], { at, lean });
}
function group(parts, { at = [0, 0, 0], lean = [0, 0, 0] } = {}) {
  const holder = new THREE.Group();
  holder.add(...parts);
  holder.position.set(...at);
  holder.rotation.set(...lean);
  return holder;
}
/** A round shape from its outline: pairs of radius and height. */
const turned = (outline, sides = 28) => new THREE.LatheGeometry(outline.map(([radius, y]) => new THREE.Vector2(radius, y)), sides);
const round = (radius, height, top = radius, sides = 24) => new THREE.CylinderGeometry(top, radius, height, sides);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const tube = (points, radius) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point))), 40, radius, 8);

/** A bowl of soup seen from low enough to show its side: carrot coins afloat, a sprig, and steam. */
function soup(models) {
  const steam = (x) => part(tube([[x, 0.92, -0.3], [x - 0.15, 1.16, -0.3], [x + 0.13, 1.46, -0.3], [x - 0.04, 1.78, -0.3]], 0.085), STEAM);
  const coins = [[-0.4, 0.2], [0.36, 0.3]].map(([x, z]) => part(round(0.19, 0.09), SHINE, { at: [x, 0.66, z] }));
  return group([
    part(turned([[0.34, 0], [0.4, 0.1], [0.74, 0.3], [0.96, 0.74]]), PALETTE.blue),
    part(new THREE.TorusGeometry(0.95, 0.07, 10, 40), PALETTE.cream, { at: [0, 0.74, 0], lean: [Math.PI / 2, 0, 0] }),
    part(round(0.9, 0.02, 0.9, 36), PALETTE.carrot, { at: [0, 0.65, 0] }),
    ...coins,
    model(models.prop("Carrot_1"), 0.42, { at: [0, 0.62, 0.06], lean: [0.4, 0.4, 0.2] }),
    steam(-0.42),
    steam(0.06),
    steam(0.54),
  ]);
}

/** A wedge of a round, from one angle to another, cut clean so the inside shows. */
function wedge(radius, height, from, to) {
  const outline = new THREE.Shape();
  outline.moveTo(0, 0);
  outline.absarc(0, 0, radius, from, to, false);
  outline.lineTo(0, 0);
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: height, bevelEnabled: false, curveSegments: 36 });
  return geometry.rotateX(-Math.PI / 2);
}

/** A whole pie short of one slice, so the pumpkin filling shows. */
function pie() {
  const [from, to] = [-0.1, TURN - 1.35];
  const crimps = Array.from({ length: 19 }, (_, index) => from + ((index + 0.5) / 19) * (to - from));
  const slits = [1.3, 2.5, 3.7].map((angle) => part(box(0.36, 0.03, 0.08), PALETTE.wood, { at: [Math.cos(angle) * 0.48, 0.48, -Math.sin(angle) * 0.48], lean: [0, angle, 0] }));
  return group([
    part(turned([[0, 0], [0.82, 0], [1.02, 0.2]], 36), PALETTE.slate),
    part(wedge(0.86, 0.1, from, to), PALETTE.soil, { at: [0, 0.03, 0] }),
    part(wedge(0.86, 0.26, from, to), PALETTE.carrot, { at: [0, 0.1, 0] }),
    part(wedge(0.94, 0.1, from, to), PALETTE.gold, { at: [0, 0.36, 0] }),
    ...crimps.map((angle) => part(new THREE.SphereGeometry(0.13, 12, 8), SHINE, { at: [Math.cos(angle) * 0.93, 0.42, -Math.sin(angle) * 0.93], size: [1, 0.8, 1] })),
    ...slits,
  ]);
}

/** A carrot nocked on a wooden bow, pointing up and to the right. */
function crossbow(models) {
  const limb = (side) => part(tube([[0, 0.52, 0], [side * 0.42, 0.5, 0], [side * 0.78, 0.2, 0], [side * 0.86, -0.06, 0]], 0.085), PALETTE.red);
  return group([
    part(box(0.26, 1.7, 0.2), PALETTE.wood, { at: [0, -0.2, -0.08] }),
    part(box(0.42, 0.42, 0.24), PALETTE.mud, { at: [0, -0.98, -0.08] }),
    limb(-1),
    limb(1),
    part(box(0.36, 0.2, 0.3), PALETTE.gold, { at: [0, 0.5, 0] }),
    part(tube([[-0.86, -0.06, 0], [-0.3, -0.36, 0.06], [0, -0.46, 0.1], [0.3, -0.36, 0.06], [0.86, -0.06, 0]], 0.03), PALETTE.cream),
    model(models.prop("Carrot_Crop"), 1.5, { at: [0, 1.06, 0.16], lean: [0, 0, Math.PI], wide: 0.85 }),
  ]);
}

/** A stubby barrel on a wooden block, with a tomato leaving it. */
function mortar(models) {
  const lean = [0, 0, -0.5];
  return group([
    part(box(1.3, 0.28, 0.9), PALETTE.wood, { at: [0, 0.14, 0] }),
    part(round(0.3, 1), PALETTE.mud, { at: [-0.05, 0.36, 0], lean: [Math.PI / 2, 0, 0] }),
    group(
      [
        part(turned([[0, -0.2], [0.36, -0.12], [0.44, 0.1], [0.4, 0.9], [0.5, 0.94], [0.5, 1.1], [0.36, 1.1], [0.36, 0.5]]), PALETTE.slate),
        part(round(0.45, 0.12), PALETTE.gold, { at: [0, 0.3, 0] }),
      ],
      { at: [-0.1, 0.4, 0], lean },
    ),
    model(models.prop("Tomato_Crop"), 0.72, { at: [0.62, 1.42, 0], lean: [0.3, 0, -0.35] }),
  ]);
}

/** Three pumpkins wedged between posts. */
function wall(models) {
  const post = (x) => part(round(0.11, 1.35, 0.09, 8), PALETTE.wood, { at: [x, 0.66, -0.3] });
  const plank = (y) => part(box(2.3, 0.2, 0.1), PALETTE.soil, { at: [0, y, -0.2] });
  const pumpkin = (x, y, z, turn) => model(models.prop("Pumpkin_Crop"), 0.86, { at: [x, y, z], lean: [0, turn, 0] });
  return group([post(-1), post(0), post(1), plank(0.85), plank(1.15), pumpkin(-0.56, 0, 0.1, 0.4), pumpkin(0.56, 0, 0.1, 1.6), pumpkin(0, 0.5, -0.02, 2.6)]);
}

/** A scarecrow with a pumpkin for a head and a seed barrel for an arm. */
function turret(models) {
  return group([
    part(round(0.09, 1.2, 0.08, 8), PALETTE.wood, { at: [0, 0.3, 0] }),
    part(turned([[0.5, 0.5], [0.34, 1.15], [0.1, 1.28]], 10), PALETTE.red),
    part(round(0.08, 1.2, 0.08, 8), PALETTE.wood, { at: [-0.2, 1.08, 0], lean: [0, 0, Math.PI / 2] }),
    part(round(0.14, 0.4, 0.2, 10), PALETTE.gold, { at: [-0.78, 1.08, 0], lean: [0, 0, Math.PI / 2 + 0.1] }),
    part(round(0.15, 0.85), PALETTE.slate, { at: [0.66, 1.1, 0.06], lean: [0, 0, Math.PI / 2] }),
    part(round(0.2, 0.18), PALETTE.gold, { at: [1.1, 1.1, 0.06], lean: [0, 0, Math.PI / 2] }),
    model(models.prop("Pumpkin_Crop"), 0.66, { at: [0, 1.2, 0] }),
    part(turned([[0, 2.3], [0.22, 2.24], [0.32, 1.8], [0.74, 1.7], [0.72, 1.64], [0, 1.66]]), PALETTE.gold),
    part(round(0.335, 0.12, 0.31), PALETTE.red, { at: [0, 1.86, 0] }),
    ...[-0.14, 0.14].map((x) => part(round(0.07, 0.06, 0.07, 3), PALETTE.mud, { at: [x, 1.52, 0.36], lean: [Math.PI / 2, 0, 0] })),
  ]);
}

/** A brass head on a spike, with drops flying off in arcs. */
function sprinkler() {
  const arc = (side, reach, top) =>
    [0.28, 0.52, 0.76, 1].map((share, index) =>
      part(new THREE.SphereGeometry(0.1 + index * 0.02, 12, 8), PALETTE.blue, {
        at: [side * reach * share, 1.08 + (top - 1.08) * 4 * share * (1 - share) - 0.5 * share * share, 0.1],
        size: [0.85, 1.25, 0.85],
        lean: [0, 0, side * (share - 0.35) * 1.9],
      }),
    );
  return group([
    part(turned([[0.72, 0], [0.56, 0.18], [0, 0.2]], 12), PALETTE.soil),
    part(round(0.13, 0.85, 0.11, 10), PALETTE.slate, { at: [0, 0.5, 0] }),
    part(turned([[0.14, 0.84], [0.34, 0.92], [0.34, 1.12], [0.16, 1.26], [0, 1.28]], 14), PALETTE.gold),
    ...[-1, 1].flatMap((side) => [...arc(side, 1.2, 1.75), ...arc(side, 0.66, 1.75).slice(1)]),
  ]);
}

const bigCan = (models) => model(models.prop("WateringCan"), 1, {});

/** The kitchen's stove, with a roaring fire. */
function quickStove(models) {
  const flame = (x, tall) => [
    part(turned([[0, 0], [0.17, 0.18], [0.14, 0.4], [0, 0.8]], 10), PALETTE.carrot, { at: [x, 0.84, 0.06], size: [1.15, tall, 1.15] }),
    part(turned([[0, 0], [0.1, 0.12], [0.08, 0.28], [0, 0.5]], 10), SHINE, { at: [x, 0.84, 0.24], size: [1, tall, 1] }),
  ];
  return group([model(models.prop("Stove"), 1.5), ...flame(-0.3, 0.8), ...flame(0, 1.15), ...flame(0.3, 0.8)]);
}

/** Green leaves with a stub of carrot still on them. */
const tops = (models) =>
  group([
    model(models.prop("Carrot_1"), 1.1, { at: [0, 0.22, 0] }),
    model(models.prop("Carrot_1"), 0.95, { at: [-0.06, 0.2, 0.04], lean: [0, 1.2, 0.45] }),
    model(models.prop("Carrot_1"), 0.95, { at: [0.06, 0.2, 0.04], lean: [0, 2.2, -0.45] }),
    part(turned([[0, 0], [0.2, 0.03], [0.24, 0.2], [0.14, 0.32], [0, 0.34]], 14), PALETTE.carrot),
  ]);

/** A coiled vine with two leaves. */
function vines() {
  const coil = Array.from({ length: 30 }, (_, index) => {
    const angle = (index / 29) * TURN * 1.75;
    const radius = 0.24 + index * 0.02;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, index * 0.004];
  });
  const leaf = (x, y, turn) => part(new THREE.SphereGeometry(0.28, 12, 8), PALETTE.leaf, { at: [x, y, 0.14], size: [1.15, 0.6, 0.3], lean: [0, 0, turn] });
  return group([part(tube(coil, 0.095), PALETTE.pine), leaf(0.72, 0.52, 0.7), leaf(-0.74, -0.42, 0.6), leaf(-0.5, 0.72, -0.7)]);
}

/** Three flat pale seeds. */
function pips() {
  const seed = (x, y, turn) =>
    group(
      [
        part(turned([[0, 0.62], [0.12, 0.46], [0.3, 0.06], [0.3, -0.16], [0.16, -0.34], [0, -0.38]], 20), SHINE, { size: [1, 1, 0.45] }),
        part(turned([[0, 0.36], [0.16, 0.04], [0.16, -0.12], [0, -0.22]], 16), PALETTE.cream, { at: [0, 0, 0.06], size: [1, 1, 0.45] }),
      ],
      { at: [x, y, 0], lean: [0, 0, turn] },
    );
  return group([seed(-0.42, -0.1, 0.5), seed(0.44, -0.16, -0.45), seed(0.02, 0.36, 0.05)]);
}

/** Name of the icon, what to draw, and how to turn it toward the viewer. */
export const shapes = (models) => ({
  soup: [soup(models), { tilt: 0.42, turn: 0, roll: 0 }],
  pie: [pie(), { tilt: 0.8, turn: 0, roll: 0 }],
  crossbow: [crossbow(models), { tilt: 0, turn: 0.15, roll: -0.72 }],
  mortar: [mortar(models), { tilt: 0.3, turn: -0.25, roll: 0 }],
  wall: [wall(models), { tilt: 0.3, turn: -0.2, roll: 0 }],
  turret: [turret(models), { tilt: 0.16, turn: -0.2, roll: 0 }],
  sprinkler: [sprinkler(), { tilt: 0.2, turn: 0, roll: 0 }],
  bigCan: [bigCan(models), { tilt: 0.35, turn: -1.1, roll: 0 }],
  quickStove: [quickStove(models), { tilt: 0.35, turn: 0.3, roll: 0 }],
  "ammo-carrot": [tops(models), { tilt: 0.25, turn: 0, roll: -0.15 }],
  "ammo-tomato": [vines(), { tilt: 0, turn: 0, roll: 0.2 }],
  "ammo-pumpkin": [pips(), { tilt: 0, turn: 0, roll: 0 }],
});
