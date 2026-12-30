// The shapes of the rare things to wear: cartoon costumes and toys, nothing anatomical. What a thing is besides these, a pack part
// painted black, cream or in the skin tone, is in client/src/art/rareParts.ts, which puts both together.
// Every function gets a sculptor, the body it shapes for and what that body wears underneath. Heights are from the ground, in meters.
import * as THREE from "three";
import { RUBBER } from "../../client/src/art/rareParts";
import { TOY } from "../../client/src/art/toy";
import { TOYS } from "./toy.js";

/** Colors no part of the palette is: feathers in the shade, the shine on black rubber, straps, steel, denim, and a tomato's inside. */
const SHADE = "#ecd9ae";
const SHINE = "#8b84a0";
const STRAP = "#6a6175";
const STEEL = "#c3c8d4";
const DENIM = "#4d6fa3";
const DENIM_DARK = "#3b5784";
const FLESH = "#ee7a5a";

const SIDES = [-1, 1];
const letter = (side) => (side > 0 ? "L" : "R");
const count = (length, make) => Array.from({ length }, (_, index) => make(index));
const between = (from, to, share) => from + (to - from) * share;

/** A small dome that sits on something and faces the way it is leaned. */
const button = (s, color, radius, high, sides = 7) => s.turned({ profile: [[0, radius], [high * 0.7, radius * 0.72], [high, 0]], sides, color });
/** A flat heart, its tip down, `size` meters wide, facing +z. Two halves, because its notch goes inward. */
const heart = (s, color, size) => {
  const at = (x, y) => [x * size, y * size, 0];
  s.face(color, at(0, -0.5), at(0.5, 0.1), at(0.27, 0.42), at(0, 0.2));
  s.face(color, at(0, -0.5), at(0, 0.2), at(-0.27, 0.42), at(-0.5, 0.1));
};

// --- The chicken suit ---

const HOOD = { middle: 0.045, deep: 1.1, sides: 12, rings: [[1.46, 0.125], [1.53, 0.152], [1.62, 0.17], [1.715, 0.176], [1.79, 0.165], [1.85, 0.128], [1.89, 0.07], [1.905, 0]] };
/** The farmer looks out of the chicken's open beak: these sides of these rings are left out. */
const isFace = (ring, side) => (ring === 1 || ring === 2) && [11, 0, 1].includes(side);

function chickenHead(s) {
  s.on("Head", () => {
    const rings = s.turned({ profile: HOOD.rings, sides: HOOD.sides, squash: [1, HOOD.deep], middle: () => [0, HOOD.middle], from: -0.5, color: (ring, side) => (isFace(ring, side) ? null : ring === 0 ? SHADE : "cream") });
    // The edge of the opening goes in to the face, or one could look past it.
    const inward = (point) => point.clone().lerp({ x: 0, y: 1.62, z: 0.03 }, 0.36);
    const edge = [...[11, 0, 1, 2].map((side) => rings[1][side]), rings[2][2], ...[2, 1, 0, 11].map((side) => rings[3][side]), rings[2][11]];
    edge.forEach((point, index) => {
      const next = edge[(index + 1) % edge.length];
      s.face(SHADE, point, next, inward(next), inward(point));
    });
    // Above the face the upper beak, under the chin the lower one.
    const [tip, front] = [[0, 1.725, 0.45], 0.2];
    const [left, right, top, under] = [[-0.075, 1.745, front], [0.075, 1.745, front], [0, 1.82, front], [0, 1.715, front + 0.03]];
    for (const [a, b] of [[right, top], [top, left], [left, under], [under, right]]) s.face("carrot", a, b, tip);
    const [chin, low] = [[0, 1.495, 0.35], [0, 1.47, 0.19]];
    const [chinLeft, chinRight] = [[-0.07, 1.525, 0.19], [0.07, 1.525, 0.19]];
    for (const [a, b] of [[chinRight, chinLeft], [chinLeft, low], [low, chinRight]]) s.face("carrot", a, b, chin);
    for (const side of SIDES) {
      s.placed({ at: [side * 0.112, 1.815, 0.15], lean: [62, side * 42, 0] }, () => button(s, "#ffffff", 0.043, 0.026, 8));
      s.placed({ at: [side * 0.127, 1.822, 0.172], lean: [62, side * 42, 0] }, () => button(s, "Ink", 0.022, 0.014, 6));
      s.placed({ at: [side * 0.022, 1.4, 0.215], size: [0.55, 1, 0.6] }, () => s.turned({ profile: [[0, 0], [0.025, 0.036], [0.06, 0.03], [0.09, 0.008]], sides: 6, color: "red" }));
    }
    for (const [z, y, tall, wide] of [[0.17, 1.83, 0.09, 0.042], [0.095, 1.86, 0.145, 0.055], [0.0, 1.865, 0.135, 0.055], [-0.085, 1.825, 0.1, 0.045]]) {
      s.placed({ at: [0, y, z], lean: [z > 0.1 ? 14 : z < -0.05 ? -34 : -8, 0, 0], size: [0.5, 1, 1] }, () => s.turned({ profile: [[0, wide * 0.8], [tall * 0.55, wide], [tall * 0.88, wide * 0.55], [tall, 0]], sides: 6, color: "red" }));
    }
  });
}

/** How fat the feathered body is from its foot to the neck, as [share of its height, radius]. It starts over the belt. */
const EGG = [[0, 0.13], [0.07, 0.19], [0.2, 0.232], [0.38, 0.245], [0.56, 0.228], [0.73, 0.19], [0.88, 0.14], [1, 0.085]];
const eggAt = (share) => {
  const next = EGG.findIndex(([at]) => at >= share);
  if (next <= 0) return EGG[0][1];
  const [[from, small], [to, large]] = [EGG[next - 1], EGG[next]];
  return between(small, large, (share - from) / (to - from));
};

function chickenTop(s, { legs }) {
  const [low, high, middle] = [legs - 0.015, 1.5, 0.05];
  const yOf = (share) => between(low, high, share);
  const spot = (share, way, out = 0) => [Math.sin(way) * (eggAt(share) + out) * 0.94, yOf(share), middle + Math.cos(way) * (eggAt(share) + out)];
  s.on(["Abdomen", "Torso", "Chest"], () => {
    s.turned({ profile: EGG.map(([share, radius]) => [yOf(share), radius]), sides: 12, squash: [0.94, 1], middle: () => [0, middle], color: (ring) => (ring === 0 ? SHADE : "cream") });
    const rows = [0.3, 0.48, 0.66, 0.84, 0.99];
    rows.forEach((share, row) => {
      const many = row === rows.length - 1 ? 10 : 12;
      for (let each = 0; each < many; each += 1) {
        const way = ((each + (row % 2) / 2) / many) * Math.PI * 2;
        const half = (Math.PI / many) * 0.92;
        s.face(row % 2 ? "cream" : SHADE, spot(share, way, 0.004), spot(share - 0.1, way - half, 0.016), spot(share - 0.2, way, 0.034), spot(share - 0.1, way + half, 0.016));
      }
    });
    const tail = [0, yOf(0.34), middle - 0.2];
    for (const [turn, long, color] of [[0, 0.34, "cream"], [-24, 0.3, SHADE], [24, 0.3, SHADE], [-46, 0.23, "cream"], [46, 0.23, "cream"]]) {
      s.placed({ at: tail, lean: [-38, 0, turn] }, () => s.leaf(color, [0, 0, 0], [0.055, long * 0.6, -0.01], [0, long, 0.02], [-0.055, long * 0.6, -0.01]));
    }
  });
  // The arms rest straight out to the sides, so what hangs from them hangs down.
  for (const side of SIDES) {
    for (const [x, long, bone] of [[0.2, 0.13, "UpperArm"], [0.27, 0.15, "UpperArm"], [0.35, 0.16, "LowerArm"], [0.42, 0.15, "LowerArm"], [0.49, 0.12, "LowerArm"]]) {
      s.on(`${bone}${letter(side)}`, () => s.leaf(x === 0.27 || x === 0.42 ? "cream" : SHADE, [side * (x - 0.05), 1.41, 0.05], [side * (x - 0.03), 1.41 - long * 0.7, 0.03], [side * (x + 0.02), 1.41 - long, 0.02], [side * (x + 0.055), 1.41 - long * 0.5, 0.04], [side * (x + 0.05), 1.41, 0.06]));
    }
  }
}

function chickenLegs(s, { legs, apart }) {
  for (const side of SIDES) {
    const x = side * apart;
    s.on(`UpperLeg${letter(side)}`, () => s.turned({ profile: [[legs - 0.36, 0.062], [legs - 0.33, 0.115], [legs - 0.24, 0.138], [legs - 0.12, 0.134], [legs + 0.02, 0.1]], sides: 9, middle: () => [x * 0.94, 0.06], color: (ring) => (ring === 0 ? SHADE : "cream") }));
    s.on(`Foot${letter(side)}`, () => {
      for (const [across, ahead] of [[0, 0.36], [-0.13, 0.27], [0.13, 0.27], [0, -0.1]]) {
        s.tube({ path: [[x, 0.07, 0.04], [x + across * 0.55, 0.05, between(0.05, ahead, 0.55)], [x + across, 0.022, ahead]], radius: (share) => between(0.042, 0.022, share), sides: 5, color: "gold" });
      }
    });
  }
}

// --- The gimp suit ---

const MASK = { middle: 0.043, deep: 1.2, rings: [[1.44, 0.07], [1.52, 0.08], [1.565, 0.098], [1.62, 0.119], [1.695, 0.129], [1.77, 0.124], [1.825, 0.098], [1.86, 0.055], [1.873, 0]] };
const maskAt = (y) => {
  const next = MASK.rings.findIndex(([at]) => at >= y);
  const [[from, small], [to, large]] = [MASK.rings[next - 1], MASK.rings[next]];
  return between(small, large, (y - from) / (to - from));
};
/** A place on the mask, `way` radians round from its front, and the way it faces there. */
const onMask = (y, way, out = 0) => [Math.sin(way) * (maskAt(y) + out), y, MASK.middle + Math.cos(way) * (maskAt(y) + out) * MASK.deep];
const facing = (way) => [Math.sin(way), 0, Math.cos(way)];
const round = (y, out = 0.001, from = 0, to = Math.PI * 2, steps = 12) => {
  const ways = count(steps + 1, (step) => between(from, to, step / steps));
  return { path: ways.map((way) => onMask(y, way, out)), out: ways.map(facing) };
};

function gimpHead(s) {
  s.on("Head", () => {
    // A light from above on black rubber: two bands of it, one long and one short.
    const isLit = (ring, side) => (ring === 5 && (side === 1 || side === 10)) || (ring === 4 && side === 1) || (ring === 6 && side === 1);
    s.turned({ profile: MASK.rings, sides: 12, squash: [1, MASK.deep], middle: () => [0, MASK.middle], from: -0.5, color: (ring, side) => (isLit(ring, side) ? SHINE : RUBBER) });
    for (const side of SIDES) {
      const way = side * 0.42;
      s.placed({ at: onMask(1.7, way, -0.004), lean: [84, side * 25, 0], size: [1, 1, 0.8] }, () => {
        button(s, STEEL, 0.042, 0.012, 8);
        s.placed({ at: [0, 0.007, 0] }, () => button(s, "Skin", 0.031, 0.012, 8));
        s.placed({ at: [0, 0.015, 0] }, () => button(s, "Ink", 0.014, 0.01, 6));
      });
    }
    // The mouth is a zip, pulled shut.
    s.strap({ ...round(1.605, 0.001, -0.78, 0.78, 6), width: 0.034, thick: 0.009, color: STRAP });
    s.strap({ ...round(1.605, 0.003, -0.74, 0.74, 6), width: 0.016, thick: 0.01, color: STEEL });
    s.strap({ ...round(1.605, 0.006, -0.74, 0.74, 6), width: 0.005, thick: 0.01, color: "Ink" });
    s.placed({ at: onMask(1.6, 0.7, 0.02), lean: [0, 40, 14] }, () => {
      s.brick(STEEL, [0.022, 0.026, 0.012]);
      s.brick(STEEL, [0.013, 0.05, 0.007], [0, -0.034, 0]);
    });
    s.strap({ ...round(1.785, -0.001), width: 0.03, thick: 0.01, color: STRAP });
    s.placed({ at: onMask(1.785, 0, 0.014) }, () => s.brick(STEEL, [0.05, 0.044, 0.01]));
  });
  s.on("Neck", () => {
    const collar = { sides: 10, squash: [1, 1.05], middle: () => [0, 0.04] };
    s.turned({ ...collar, profile: [[1.462, 0.08], [1.46, 0.1], [1.515, 0.098], [1.517, 0.075]], color: STRAP });
    for (let each = 0; each < 10; each += 1) {
      const way = ((each + 0.5) / 10) * Math.PI * 2;
      s.placed({ at: [Math.sin(way) * 0.093, 1.488, 0.04 + Math.cos(way) * 0.098], lean: [90, (way * 180) / Math.PI, 0] }, () => s.turned({ profile: [[0, 0.014], [0.03, 0]], sides: 4, color: STEEL }));
    }
  });
}

/** A strap laid on what is worn underneath, through these places seen from the front or from the back. */
const lay = (s, touch, places, sign, settings) => s.strap({ path: places.map(([x, y]) => [x, y, touch(x, y, sign)]), out: [[0, 0, sign]], ...settings });

function gimpTop(s, { worn, waist }) {
  s.on(["Abdomen", "Torso", "Chest"], () => {
    const [knot, shoulder, hip] = [1.3, [0.115, 1.485], [0.115, waist + 0.03]];
    for (const sign of SIDES) {
      for (const side of SIDES) {
        const along = (from, to) => count(5, (step) => [side * between(from[0], to[0], step / 4), between(from[1], to[1], step / 4)]);
        lay(s, worn.top, along([0.015, knot + 0.02], shoulder), sign, { width: 0.04, color: STRAP });
        lay(s, worn.top, along([0.015, knot - 0.02], hip), sign, { width: 0.04, color: STRAP });
        const [bx, by] = [side * 0.07, between(knot, shoulder[1], 0.55)];
        s.placed({ at: [bx, by, worn.top(bx, by, sign) + sign * 0.014], lean: [0, sign > 0 ? 0 : 180, 0] }, () => s.brick(STEEL, [0.056, 0.036, 0.012]));
      }
      s.placed({ at: [0, knot, worn.top(0, knot, sign) + sign * 0.014] }, () => s.tube({ path: count(8, (each) => [Math.cos((each / 8) * Math.PI * 2) * 0.045, Math.sin((each / 8) * Math.PI * 2) * 0.045, 0]), radius: 0.011, sides: 4, color: STEEL, isClosed: true }));
    }
    // Light on the chest.
    for (const [x, y, wide, tall] of [[-0.085, 1.39, 0.03, 0.07], [0.09, 1.21, 0.018, 0.09]]) {
      const at = (dx, dy) => [x + dx, y + dy, worn.top(x + dx, y + dy, 1) + 0.004];
      s.face(SHINE, at(-wide / 2, -tall / 2), at(wide / 2, -tall / 2), at(wide / 2, tall / 2), at(-wide / 2, tall / 2));
    }
  });
  for (const side of SIDES) {
    for (const [bone, from, to] of [["UpperArm", 0.21, 0.31], ["LowerArm", 0.36, 0.5]]) {
      s.on(`${bone}${letter(side)}`, () => {
        const at = (x, z) => [side * x, worn.over(side * x, z) + 0.004, z];
        const corners = [at(from, 0.075), at(to, 0.07), at(to, 0.045), at(from, 0.05)];
        s.face(SHINE, ...(side > 0 ? corners : corners.toReversed()));
      });
    }
  }
}

function gimpLegs(s, { legs, apart, worn }) {
  for (const side of SIDES) {
    s.on(`UpperLeg${letter(side)}`, () => {
      const y = legs - 0.24;
      const ways = count(11, (step) => (step / 10) * Math.PI * 2);
      const [wide, deep] = [0.088, 0.092];
      s.strap({ path: ways.map((way) => [side * apart * 1.02 + Math.sin(way) * wide, y, 0.062 + Math.cos(way) * deep]), out: ways.map(facing), width: 0.036, color: STRAP });
      s.placed({ at: [side * apart * 1.02, y, 0.062 + deep + 0.014] }, () => s.brick(STEEL, [0.052, 0.046, 0.012]));
    });
    for (const [bone, high, low] of [["UpperLeg", legs - 0.3, legs - 0.4], ["LowerLeg", 0.44, 0.2]]) {
      const x = side * apart * 1.18;
      const at = (dx, y) => [x + dx, y, worn.trousers(x + dx, y, 1) + 0.004];
      s.on(`${bone}${letter(side)}`, () => s.face(SHINE, at(-0.011, low), at(0.011, low), at(0.011, high), at(-0.011, high)));
    }
  }
}

// --- The fig leaf ---

/** Half a leaf's edge, from its stalk to its tip, as [across, down]: five fat lobes like a fig's. Lobes and notches take turns. */
const LOBES = [[0, 0.06], [0.2, -0.08], [0.46, 0.06], [0.33, 0.24], [0.6, 0.36], [0.56, 0.62], [0.3, 0.56], [0.3, 0.84], [0, 1.02]];

/** One leaf, its stalk up, bulging toward +z so that it stands off what it covers. Its veins run to the three lobes. */
function figLeaf(s, size) {
  const spine = (y) => [0, -y * size, 0.05 * size * Math.sin(Math.PI * Math.min(1, Math.max(0, y)))];
  for (const side of SIDES) {
    const points = LOBES.map(([x, y]) => [side * x * size, -y * size, -0.1 * x * size]);
    points.slice(1).forEach((point, index) => {
      const [from, to] = [LOBES[index][1], LOBES[index + 1][1]].map((y) => Math.min(1, Math.max(0, y)));
      const corners = [spine(from), spine(Math.max(from, to)), point, points[index]];
      s.leaf(index % 2 ? "leaf" : "#6bab48", ...(side > 0 ? corners : corners.toReversed()));
    });
    for (const [x, y, from] of [[0.4, 0.09, 0.2], [0.5, 0.46, 0.5], [0.25, 0.78, 0.74]]) {
      const [a, b] = [spine(from), [side * x * size, -y * size, 0.012 * size]];
      const wide = 0.02 * size;
      const corners = [[a[0], a[1] - wide, a[2] + 0.004], [b[0], b[1], b[2] + 0.004], [a[0], a[1] + wide, a[2] + 0.004]];
      s.face("pine", ...(side > 0 ? corners : corners.toReversed()));
    }
  }
  s.tube({ path: [[0, 0.1 * size, -0.02 * size], spine(0.3), spine(0.95)].map(([x, y, z]) => [x, y, z + 0.004]), radius: 0.02 * size, sides: 4, color: "pine" });
}

function figLegs(s, { legs, worn }) {
  // Low down each half goes some of the way with the leg behind it, or a stride would push through.
  const sway = ({ x, y }) => {
    const part = Math.min(0.75, Math.max(0, (legs - 0.02 - y) / 0.2)) * Math.min(1, Math.abs(x) / 0.05);
    return [["Hips", 1 - part], [`UpperLeg${letter(x)}`, part]];
  };
  s.on(sway, () => {
    for (const [sign, size] of [[1, 0.33], [-1, 0.3]]) {
      s.placed({ at: [0, legs + 0.05, worn.trousers(0, legs - 0.02, sign) + sign * 0.03], lean: [sign * -7, sign > 0 ? 0 : 180, 0] }, () => figLeaf(s, size));
    }
  });
  s.on("Hips", () => {
    const ways = count(12, (step) => (step / 12) * Math.PI * 2);
    s.tube({ path: ways.map((way) => [Math.sin(way) * 0.152, legs + 0.045, 0.055 + Math.cos(way) * 0.13]), radius: 0.009, sides: 4, color: "pine", isClosed: true });
  });
}

/** Two small leaves for her, on a vine of their own. */
function figTop(s, { worn, bust, isBare }) {
  if (isBare) return;
  s.on("Chest", () => {
    for (const side of SIDES) {
      s.placed({ at: [side * 0.066, bust + 0.065, worn.top(side * 0.066, bust, 1) + 0.012], lean: [4, side * 14, side * 8] }, () => figLeaf(s, 0.135));
    }
    vineRound(s, worn, bust);
  });
}

/** A vine round the back at this height, from under one arm to under the other, and over both shoulders. */
function vineRound(s, worn, height) {
  const vine = (path) => s.tube({ path, radius: 0.009, sides: 4, color: "pine" });
  const half = worn.wide(height);
  const back = [0.7, 0.35, 0, -0.35, -0.7].map((share) => [share * half, height, worn.top(share * half, height, -1) - 0.006]);
  vine([[0.12, height, worn.top(0.1, height, 1) - 0.004], [half + 0.006, height, 0.07], ...back, [-half - 0.006, height, 0.07], [-0.12, height, worn.top(-0.1, height, 1) - 0.004]]);
  vine([[-0.03, height, worn.top(0, height, 1) + 0.012], [0, height - 0.01, worn.top(0, height, 1) + 0.016], [0.03, height, worn.top(0, height, 1) + 0.012]]);
  for (const side of SIDES) vine([[side * 0.07, height + 0.06, worn.top(side * 0.07, height + 0.06, 1) + 0.008], [side * 0.075, 1.47, worn.top(side * 0.075, 1.47, 1) + 0.006], [side * 0.06, 1.53, 0.05], [side * 0.03, 1.525, 0.0]]);
}

// --- The fallen trousers ---

function fallenTrousers(s, { legs, worn }) {
  const spots = [[0.075, legs - 0.02], [-0.095, legs - 0.07], [0.12, legs - 0.17], [-0.06, legs - 0.2], [0.05, legs - 0.27], [-0.135, legs - 0.28]];
  for (const sign of SIDES) {
    for (const [x, y] of spots) {
      s.on(y > legs - 0.05 ? "Hips" : `UpperLeg${letter(sign * x)}`, () => s.placed({ at: [sign * x, y, worn.trousers(sign * x, y, sign) + sign * 0.006], lean: [0, sign > 0 ? 0 : 180, x * 90] }, () => heart(s, "red", 0.062)));
    }
  }
  for (const side of SIDES) {
    const x = side * worn.ankle;
    // Hung on the shin and not on the foot, so they stay a heap when the foot rolls.
    s.on(`LowerLeg${letter(side)}`, () => {
      // Crumpled: no fold runs level or all the way round.
      const folds = [[0.03, 0.095], [0.055, 0.128], [0.1, 0.1], [0.125, 0.12], [0.165, 0.084], [0.19, 0.1], [0.2, 0.058]];
      const rings = folds.map(([y, radius], ring) => count(9, (each) => {
        const way = (each / 9) * Math.PI * 2;
        const [lift, fat] = [Math.sin(way * 2 + ring * 1.9 + side) * 0.016, 1 + Math.sin(way * 3 + ring * 2.6) * 0.1];
        return [x + Math.sin(way) * radius * fat, Math.max(0.02, y + lift), 0.075 + Math.cos(way) * radius * fat * 1.12];
      }));
      s.skin(rings.map((ring) => ring.map((point) => new THREE.Vector3(...point))), (ring, each) => ((ring + (each % 4 === 0 ? 1 : 0)) % 2 ? DENIM : DENIM_DARK));
      if (side < 0) s.placed({ at: [x - 0.03, 0.18, 0.19], lean: [-24, -14, 10] }, () => s.brick("gold", [0.06, 0.045, 0.014]));
    });
  }
}

// --- The tomato bikini ---

function tomatoTop(s, { worn, bust }) {
  s.on("Chest", () => {
    for (const side of SIDES) {
      const [x, y] = [side * 0.068, bust];
      s.placed({ at: [x, y, worn.top(x, y, 1) - 0.022], lean: [90, 0, side * -10] }, () => {
        s.turned({ profile: [[0, 0.07], [0.022, 0.071], [0.05, 0.056], [0.068, 0.03], [0.072, 0.012]], sides: 10, color: (ring) => (ring === 0 ? FLESH : "red") });
        // The green star a tomato hangs by, large, so that it is seen for what it is.
        for (let each = 0; each < 5; each += 1) {
          s.placed({ at: [0, 0.074, 0], lean: [0, each * 72, 0] }, () => s.leaf("leaf", [0, 0.004, 0], [0.018, -0.002, 0.024], [0, -0.018, 0.066], [-0.018, -0.002, 0.024]));
        }
        s.tube({ path: [[0, 0.07, 0], [0.004, 0.09, 0.01], [0.012, 0.102, 0.03]], radius: 0.009, sides: 4, color: "pine" });
      });
    }
    vineRound(s, worn, bust);
    for (const [x, y, lean] of [[0.09, 1.45, 40], [-0.08, 1.475, -50], [0.02, bust - 0.02, 160]]) {
      s.placed({ at: [x, y, worn.top(x, y, 1) + 0.014], lean: [0, 0, lean] }, () => s.leaf("leaf", [0, 0, 0], [0.02, 0.025, 0.004], [0, 0.06, 0.01], [-0.02, 0.025, 0.004]));
    }
  });
}

// --- Extras: each stands at the origin, where the game puts it on whatever is worn ---

/** Stands on its foot, sunk a little into what it grows out of. */
function unicornHorn(s) {
  const [tall, sides, turns] = [0.34, 9, 2.6];
  const profile = count(13, (ring) => [between(-0.03, tall, ring / 12), 0.052 * (1 - (ring / 12) ** 1.25) + (ring % 2 && ring < 12 ? 0.004 : 0)]);
  s.turned({ profile, sides, twist: turns / tall / 3, color: (_, side) => (side % 3 === 0 ? "ToyPink" : side % 3 === 1 ? "cream" : "#ffe3ea") });
  s.turned({ profile: [[-0.03, 0.05], [0.005, 0.062], [0.022, 0.045]], sides, color: "gold" });
}

function plunger(s) {
  s.turned({ profile: [[-0.035, 0.118], [0.0, 0.128], [0.018, 0.12], [0.05, 0.112], [0.095, 0.082], [0.12, 0.045], [0.135, 0.03]], sides: 12, color: (ring) => (ring < 2 ? "#a83a26" : "red") });
  s.turned({ profile: [[0.12, 0.021], [0.36, 0.021], [0.38, 0.028], [0.41, 0.026], [0.425, 0]], sides: 7, color: (ring) => (ring === 0 ? "wood" : "gold") });
}

function halo(s) {
  s.tube({ path: count(14, (each) => [Math.sin((each / 14) * Math.PI * 2) * 0.125, 0.1, Math.cos((each / 14) * Math.PI * 2) * 0.125]), radius: 0.02, sides: 5, isClosed: true, color: (_, side) => (side === 1 || side === 2 ? "#ffe08a" : "gold") });
}

const COTTON = "#fbfaf5";
const FOLD = "#d5dae6";
/** The cloth over the top of the head, from the elastic at the forehead to the one at the nape: [height, how far ahead, half its width]. It is narrow between the legs. */
const GUSSET = [[-0.03, 0.166, 0.13], [0.035, 0.158, 0.105], [0.09, 0.11, 0.072], [0.118, 0.045, 0.056], [0.118, -0.03, 0.058], [0.088, -0.1, 0.085], [0.035, -0.146, 0.118], [-0.03, -0.156, 0.135]];

/**
 * Pulled over the head to the eyebrows: elastic round the forehead, the leg holes to the left and the right with the head showing in
 * them, and the front with its fly in front.
 */
function underpantsHat(s) {
  const oval = (y, wide, deep, ahead = 0.004) => count(16, (side) => {
    const way = ((side + 0.5) / 16) * Math.PI * 2;
    return [Math.sin(way) * wide, y, ahead + Math.cos(way) * deep];
  });
  const band = [oval(-0.085, 0.148, 0.166), oval(-0.082, 0.156, 0.174), oval(-0.06, 0.156, 0.174), oval(-0.046, 0.156, 0.174), oval(-0.026, 0.154, 0.172), oval(-0.024, 0.142, 0.16)];
  s.skin(band, (ring) => (ring === 2 ? "red" : COTTON));
  // Across the cloth it falls away to both sides, so it lies on a round head.
  const row = ([y, z, half]) => [-1, -0.5, 0, 0.5, 1].map((share) => [share * half, y - 0.055 * share ** 2 * (half / 0.1), z * (1 - 0.1 * share ** 2)]);
  const rows = GUSSET.map(row);
  rows.slice(1).forEach((next, index) => {
    for (const at of [0, 1, 2, 3]) s.leaf((index + at) % 3 === 2 ? FOLD : COTTON, rows[index][at], rows[index][at + 1], next[at + 1], next[at]);
  });
  for (const edge of [0, 4]) s.tube({ path: rows.map((each) => each[edge]), radius: 0.013, sides: 4, color: "red" });
  // The fly, in the shape everybody knows.
  const front = (x, share) => {
    const [[low, near], [high, far]] = [GUSSET[0], GUSSET[2]];
    return [x, between(low, high, share), between(near, far, share ** 1.6) + 0.012];
  };
  s.tube({ path: [front(0.02, 0), front(0.02, 0.5), front(0.055, 0.98)], radius: 0.006, sides: 4, color: "red" });
  s.tube({ path: [front(0.02, 0.5), front(-0.045, 0.98)], radius: 0.006, sides: 4, color: "red" });
}

/** A round bag of air, its middle at the origin and its lips up and to one side. +z is the side one sees. */
function whoopee(s) {
  const flat = [1, 0.42];
  s.placed({ lean: [0, 0, 38], at: [0, 0, 0.03] }, () => {
    s.turned({ profile: [[-0.112, 0], [-0.102, 0.056], [-0.064, 0.1], [0, 0.12], [0.062, 0.1], [0.104, 0.05], [0.136, 0.03], [0.172, 0.032], [0.196, 0.05]], sides: 12, squash: flat, color: (ring) => (ring === 6 ? "ToyDark" : "ToyPink") });
    s.face("ToyDark", ...count(12, (side) => [Math.sin((side / 12) * Math.PI * 2) * 0.047, 0.192, Math.cos((side / 12) * Math.PI * 2) * 0.047 * flat[1]]));
  });
  s.placed({ at: [0, 0, 0.083] }, () => heart(s, "ToyLight", 0.095));
}

/** The dropped weapon's own shape, foot up: it closes the knee, and the round end is walked on. */
function pegLeg(s, { knee, apart }) {
  const full = TOY.pieces * TOY.length;
  const { radius, color } = TOYS.smooth;
  const [tall, fat] = [(knee + 0.03) / full, 1.22];
  const stops = [0, 0.03, 0.055, 0.085, 0.13, 0.24, 0.46, 0.72, 0.81, 0.9, ...[0.3, 0.6, 0.85, 1].map((share) => full - 0.15 + Math.sin((share * Math.PI) / 2) * 0.15)];
  s.on("LowerLegL", () => s.placed({ at: [apart, knee + 0.03, 0.075], lean: [180, 180, 0], size: [tall * fat, tall, tall * fat] }, () => {
    // Its light goes along the front, a quarter being up on the toy.
    s.turned({ profile: stops.map((z) => [z, Math.max(0.0001, radius(z))]), sides: 12, from: -0.5, color: (ring, side) => color((stops[ring] + (stops[ring + 1] ?? full)) / 2, (side / 12 + 0.25) % 1) });
    s.face("ToyDark", ...count(12, (side) => [Math.sin((-side / 12) * Math.PI * 2) * radius(0), 0, Math.cos((side / 12) * Math.PI * 2) * radius(0)]));
  }));
}

/** Made once: head and chest rest in the same place in both bodies. An extra hangs on one bone. */
export const FOR_BOTH = {
  "head-chickenSuit": chickenHead,
  "head-gimpSuit": gimpHead,
  "extra-unicornHorn": (s) => s.on("Head", () => unicornHorn(s)),
  "extra-plunger": (s) => s.on("Head", () => plunger(s)),
  "extra-halo": (s) => s.on("Head", () => halo(s)),
  // Pulled well down, or it is a paper hat.
  "extra-underpantsHat": (s) => s.on("Head", () => s.placed({ at: [0, -0.055, 0] }, () => underpantsHat(s))),
  "extra-whoopee": (s) => s.on("Hips", () => s.placed({ lean: [0, 180, 0] }, () => whoopee(s))),
};
/** Made for each body by its own measures. */
export const FOR_EACH = {
  "top-chickenSuit": chickenTop,
  "trousers-chickenSuit": chickenLegs,
  "top-gimpSuit": gimpTop,
  "trousers-gimpSuit": gimpLegs,
  "top-figLeaf": figTop,
  "trousers-figLeaf": figLegs,
  "trousers-fallenTrousers": fallenTrousers,
  "top-tomatoBikini": tomatoTop,
  "extra-pegLeg": pegLeg,
};
