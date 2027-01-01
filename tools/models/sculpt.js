// Shapes that are in no pack: flat faces, turned things and tubes, each bound to the bones of a body as it is made.
import * as THREE from "three";

const FULL_TURN = Math.PI * 2;
const v = (point) => (point instanceof THREE.Vector3 ? point.clone() : new THREE.Vector3(...point));

/** Where each bone of a skeleton rests, in meters, and its place in the list. */
export function restOf({ bones, boneInverses }) {
  return new Map(bones.map(({ name }, index) => [name, { index, at: new THREE.Vector3().setFromMatrixPosition(boneInverses[index].clone().invert()) }]));
}

/**
 * Collects faces by color. A color is a name `farmerColor` knows, or one of its own as "#rrggbb". Corners go counterclockwise as seen
 * from outside. What is made inside `on` hangs on those bones, and what is made inside `placed` is moved by a matrix first.
 */
export function sculpt(rest) {
  const parts = new Map();
  let bones = ["Head"];
  let place = new THREE.Matrix4();

  /** One bone holds a point wholly. Of several, listed from the lowest up, the two it lies between share it by its height. A function says it point by point. */
  function share(point) {
    if (typeof bones[0] === "function") return bones[0](point).filter(([, part]) => part > 0).map(([name, part]) => [rest.get(name).index, part]);
    const held = bones.map((name) => rest.get(name));
    if (held.some((each) => !each)) throw new Error(`No bone called one of ${bones.join(", ")}`);
    const above = held.findIndex(({ at }) => at.y > point.y);
    if (held.length === 1 || above === 0) return [[held[0].index, 1]];
    if (above < 0) return [[held.at(-1).index, 1]];
    const [low, high] = [held[above - 1], held[above]];
    const part = (point.y - low.at.y) / (high.at.y - low.at.y);
    return [[low.index, 1 - part], [high.index, part]];
  }

  function corner(list, point, normal) {
    const held = share(point);
    list.position.push(...point.toArray());
    list.normal.push(...normal.toArray());
    for (const slot of [0, 1, 2, 3]) {
      list.skinIndex.push(held[slot]?.[0] ?? 0);
      list.skinWeight.push(held[slot]?.[1] ?? 0);
    }
  }

  /** One flat-looking face of three corners or more: all of it gets one normal, even where it is a little bent. */
  function face(color, ...given) {
    const points = given.map((point) => v(point).applyMatrix4(place));
    const normal = new THREE.Vector3();
    for (let at = 1; at + 1 < points.length; at += 1) normal.add(points[at].clone().sub(points[0]).cross(points[at + 1].clone().sub(points[0])));
    if (normal.lengthSq() === 0) return;
    normal.normalize();
    const list = parts.get(color) ?? { position: [], normal: [], skinIndex: [], skinWeight: [] };
    parts.set(color, list);
    for (let at = 1; at + 1 < points.length; at += 1) {
      const three = [points[0], points[at], points[at + 1]];
      // Where a ring is a point, one of the two triangles has no area.
      if (three[1].clone().sub(three[0]).cross(three[2].clone().sub(three[0])).lengthSq() < 1e-14) continue;
      for (const point of three) corner(list, point, normal);
    }
  }

  /** The same seen from both sides, for what is as thin as a feather. */
  function leaf(color, ...points) {
    face(color, ...points);
    face(color, ...points.toReversed());
  }

  /** Joins rings of as many points each. `color` gets the ring's and the side's number, and null leaves a hole. */
  function skin(rings, color, isClosed = false) {
    const { length } = rings[0];
    const last = isClosed ? rings.length : rings.length - 1;
    for (let ring = 0; ring < last; ring += 1) {
      const [low, high] = [rings[ring], rings[(ring + 1) % rings.length]];
      for (let side = 0; side < length; side += 1) {
        const paint = typeof color === "function" ? color(ring, side) : color;
        const next = (side + 1) % length;
        if (paint) face(paint, low[side], low[next], high[next], high[side]);
      }
    }
  }

  /**
   * Something turned about the y axis: `profile` lists [height, radius] from the bottom up. `squash` makes it wider or deeper, `twist`
   * winds its sides, in turns a meter, and `middle` moves each ring to [x, z]. The first side begins at the front, +z, and they go round to the left, +x.
   */
  function turned({ profile, sides = 10, color, squash = [1, 1], twist = 0, middle = () => [0, 0], from = 0 }) {
    const rings = profile.map(([y, radius], ring) => Array.from({ length: sides }, (_, side) => {
      const way = ((side + from) / sides + twist * y) * FULL_TURN;
      const [x, z] = middle(y, ring);
      return new THREE.Vector3(x + Math.sin(way) * radius * squash[0], y, z + Math.cos(way) * radius * squash[1]);
    }));
    skin(rings, color);
    return rings;
  }

  /** A round bar along a path. `radius` may change along it: it gets a share from 0 to 1. */
  function tube({ path, radius, sides = 5, color, isClosed = false }) {
    const points = path.map(v);
    const count = points.length;
    const at = (index) => (isClosed ? points[(index + count) % count] : points[Math.max(0, Math.min(count - 1, index))]);
    let up = new THREE.Vector3(0, 1, 0);
    const rings = points.map((point, index) => {
      const along = at(index + 1).clone().sub(at(index - 1)).normalize();
      if (Math.abs(along.dot(up)) > 0.98) up = new THREE.Vector3(0, 0, 1);
      const side = new THREE.Vector3().crossVectors(up, along).normalize();
      // Carried on from ring to ring, so the bar does not twist.
      up = new THREE.Vector3().crossVectors(along, side).normalize();
      const thick = typeof radius === "function" ? radius(index / Math.max(1, count - 1)) : radius;
      return Array.from({ length: sides }, (_, each) => {
        const way = (each / sides) * FULL_TURN;
        return point.clone().addScaledVector(side, Math.cos(way) * thick).addScaledVector(up, Math.sin(way) * thick);
      });
    });
    skin(rings, color, isClosed);
    if (isClosed) return;
    const paint = (ring) => (typeof color === "function" ? color(ring, 0) : color);
    face(paint(0), ...rings[0].toReversed());
    face(paint(count - 2), ...rings.at(-1));
  }

  /** A strap: a flat bar along a path that lies on something. `out` is the way it faces at each of its points. */
  function strap({ path, out, width, thick = 0.012, color }) {
    const points = path.map(v);
    const rings = points.map((point, index) => {
      const along = points[Math.min(points.length - 1, index + 1)].clone().sub(points[Math.max(0, index - 1)]).normalize();
      const way = v(out[Math.min(index, out.length - 1)]).normalize();
      const side = new THREE.Vector3().crossVectors(along, way).normalize().multiplyScalar(width / 2);
      const top = way.clone().multiplyScalar(thick);
      return [point.clone().add(side), point.clone().sub(side), point.clone().sub(side).add(top), point.clone().add(side).add(top)];
    });
    // Its back lies on what wears it and is never seen.
    skin(rings, (_, side) => (side === 0 ? null : color));
    face(color, ...rings[0].toReversed());
    face(color, ...rings.at(-1));
  }

  /** A brick by its size, around its middle. */
  function brick(color, [x, y, z], at = [0, 0, 0]) {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const ring = (side) => corners.map(([a, b]) => new THREE.Vector3(at[0] + (a * x) / 2, at[1] + (b * y) / 2, at[2] + (side * z) / 2));
    const [back, front] = [ring(-1), ring(1)];
    skin([back, front], color);
    face(color, ...back.toReversed());
    face(color, ...front);
  }

  return {
    ...{ face, leaf, skin, turned, tube, strap, brick },
    /** What `make` makes hangs on this bone, or is shared by its height among these, the lowest first, or as a function tells of each point: [bone, share]. */
    on(names, make) {
      const before = bones;
      bones = [names].flat();
      make();
      bones = before;
    },
    /** What `make` makes is sized, turned in degrees and moved. */
    placed({ at = [0, 0, 0], lean = [0, 0, 0], size = 1 }, make) {
      const before = place;
      const turn = new THREE.Euler(...lean.map(THREE.MathUtils.degToRad), "YXZ");
      place = before.clone().multiply(new THREE.Matrix4().compose(v(at), new THREE.Quaternion().setFromEuler(turn), v([size].flat().length === 3 ? size : [size, size, size])));
      make();
      place = before;
    },
    /** Everything made, a geometry for each color. */
    pieces: () => [...parts].map(([color, { position, normal, skinIndex, skinWeight }]) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
      geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndex, 4));
      geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeight, 4));
      return { color, geometry };
    }),
  };
}
