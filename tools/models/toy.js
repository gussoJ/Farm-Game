// The Pink Wobbler: one turned shape, a fat rubber rod on a suction foot, cut into the pieces the game bends it by.
// Nothing about it is anatomical, and it is from no pack.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TOY, TOY_PIECES } from "../../client/src/art/toy";

const FULL = TOY.pieces * TOY.length;
const QUARTER = Math.PI / 2;
/** Meters to either side of a ring between which the slope of the shape is taken. */
const NEAR = 0.004;
/** Steps along the ball that ends a piece. It only shows in the gap of a bend. */
const BALL_STEPS = 2;

const smooth = (t) => t * t * (3 - 2 * t);
/** Points of a line through [meters from the foot, radius], eased between them. */
function along(points, z) {
  const next = points.findIndex(([at]) => at >= z);
  if (next <= 0) return points.at(next === 0 ? 0 : -1)[1];
  const [[from, small], [to, large]] = [points[next - 1], points[next]];
  return small + (large - small) * smooth((z - from) / (to - from));
}

const FOOT = [[0, 0.2], [0.03, 0.21], [0.055, 0.19], [0.1, 0.125]];
/** The round end, as deep as it is wide. Null before it begins. */
const dome = (radius, z) => {
  const over = z - (FULL - radius);
  return over <= 0 ? null : Math.sqrt(Math.max(0, radius ** 2 - over ** 2));
};
const isFoot = (z) => z < 0.085;
/** A patch of light painted along the back, as on wet rubber: `turn` is the way round, a quarter being up. */
const isShine = (z, turn, from, to) => z > from && z < to && turn > 0.19 && turn < 0.31;

/**
 * The three the owner is shown. Each gives a radius, and the color of whatever is `turn` of the way round it, at `z` meters from
 * the foot. `steps` and `sides` are how finely it is cut: few, like everything else on the farm. `twist` is in turns a meter.
 */
export const TOYS = {
  /** Smooth, and a little fatter toward its end. */
  smooth: {
    steps: 2,
    sides: 14,
    radius: (z) => dome(0.15, z) ?? along([...FOOT, [0.24, 0.12], [FULL - 0.15, 0.15]], z),
    color: (z, turn) => (isFoot(z) ? "ToyDark" : isShine(z, turn, 0.36, 0.72) || isShine(z, turn, 0.81, 0.9) ? "ToyLight" : "ToyPink"),
  },
  /** Four soft bulges, like a dog's toy. */
  bubbles: {
    steps: 5,
    sides: 14,
    radius: (z) => (z > 0.12 ? 0.115 + 0.035 * Math.abs(Math.sin((Math.PI * (z - 0.12)) / 0.24)) ** 0.8 : along(FOOT, z)) * (z > FULL - 0.12 ? Math.sqrt(Math.max(0, 1 - ((z - FULL + 0.12) / 0.12) ** 2)) : 1),
    color: (z, turn) => (isFoot(z) ? "ToyDark" : isShine((z - 0.12) % 0.24, turn, 0.06, 0.14) ? "ToyLight" : "ToyPink"),
  },
  /** Smooth, with a pale stripe winding round it like a sweet's. */
  candy: {
    steps: 4,
    sides: 14,
    // Its faces wind with the stripe, so the stripe's edge is theirs.
    twist: 1.7,
    radius: (z) => dome(0.14, z) ?? along([...FOOT, [0.24, 0.12], [FULL - 0.14, 0.14]], z),
    color: (z, turn) => (isFoot(z) ? "ToyDark" : turn < 0.29 ? "ToyLight" : "ToyPink"),
  },
};

/** The way the shape faces at `z`: 0 straight out, a quarter turn along its length. */
const slope = (radius, z) => Math.atan2(radius(Math.max(0, z - NEAR)) - radius(Math.min(FULL, z + NEAR)), 2 * NEAR);

/** Every ring of one piece as [z from its joint, radius, facing]: its stretch of the shape, then the ball its joint turns on, or the round end. */
function ringsOf(piece, { radius, steps }) {
  const from = piece * TOY.length;
  const isLast = piece === TOY.pieces - 1;
  const count = piece === 0 || isLast ? Math.max(6, steps) : steps;
  const body = Array.from({ length: count + 1 }, (_, step) => {
    const share = step / count;
    // The round end and the foot need their rings where they curve.
    const z = (isLast ? Math.sin(share * QUARTER) : piece === 0 ? share ** 1.5 : share) * TOY.length;
    return [z, radius(from + z), isLast && step === count ? QUARTER : slope(radius, from + z)];
  });
  if (isLast) return body;
  const end = body.at(-1)[1];
  const ball = Array.from({ length: BALL_STEPS }, (_, step) => ((step + 1) / BALL_STEPS) * QUARTER).map((angle) => [TOY.length + Math.sin(angle) * end, Math.cos(angle) * end, angle]);
  // The sole of the foot, seen when it is swung overhead.
  const sole = piece === 0 ? [[0, 0, -QUARTER], [0, body[0][1], -QUARTER]] : [];
  return [...sole, ...body, ...ball];
}

/** One piece as triangles by color, a whole face of the turned shape at a time, so no edge of a color is a saw. */
function pieceOf(piece, toy) {
  const rings = ringsOf(piece, toy);
  const parts = new Map();
  const { twist = 0 } = toy;
  const corner = ([z, radius, facing], turn) => {
    const way = (turn - twist * (piece * TOY.length + z)) * 2 * Math.PI;
    const [x, y] = [Math.cos(way), Math.sin(way)];
    return { at: [x * radius, y * radius, z], way: [x * Math.cos(facing), y * Math.cos(facing), Math.sin(facing)] };
  };
  for (let ring = 1; ring < rings.length; ring += 1) {
    const [low, high] = [rings[ring - 1], rings[ring]];
    for (let side = 0; side < toy.sides; side += 1) {
      const [left, right] = [side / toy.sides, (side + 1) / toy.sides];
      const material = toy.color(piece * TOY.length + Math.min(TOY.length, (low[0] + high[0]) / 2), (left + right) / 2);
      const [a, b, c, d] = [corner(low, left), corner(low, right), corner(high, right), corner(high, left)];
      // Where a ring is a point, one of the two triangles has no area.
      const triangles = [...(low[1] > 0 ? [[a, b, c]] : []), ...(high[1] > 0 ? [[a, c, d]] : [])];
      const list = parts.get(material) ?? { at: [], way: [] };
      for (const each of triangles.flat()) {
        list.at.push(...each.at);
        list.way.push(...each.way);
      }
      parts.set(material, list);
    }
  }
  const geometryOf = ({ at, way }) => new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setAttribute("normal", new THREE.Float32BufferAttribute(way, 3));
  return new Map([...parts].map(([material, list]) => [material, geometryOf(list)]));
}

/** The pieces, foot first, each with its name and its triangles by color. */
export const toyPieces = (kind = "smooth") => TOY_PIECES.map((name, piece) => ({ name, parts: pieceOf(piece, TOYS[kind]) }));

/** All of it in one, standing on its foot and bent by `bend` radians from there to its end. */
export function wholeToy(pieces, bend = 0) {
  const at = new THREE.Matrix4();
  const step = new THREE.Matrix4().makeRotationX(bend / (pieces.length - 1)).setPosition(0, 0, TOY.length);
  return mergeGeometries(pieces.map((geometry) => {
    const placed = geometry.clone().applyMatrix4(at);
    at.multiply(step);
    return placed;
  }));
}
