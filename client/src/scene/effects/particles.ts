import {
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Vector3,
} from "three";

/** Pieces stop here instead of sinking into the ground, in meters. */
const FLOOR = 0.05;
const FORWARD = new Vector3(0, 0, 1);

/** What one burst looks like. Speeds are in meters per second, and each piece varies a little. */
export interface Burst {
  readonly colors: readonly Color[];
  readonly count: number;
  /** How far from the middle pieces start, in meters. */
  readonly from: number;
  /** Sideways and upward speed. */
  readonly out: number;
  readonly up: number;
  /** Size in meters and life in seconds. */
  readonly size: number;
  readonly life: number;
  /** Downward pull. Negative rises like smoke. */
  readonly gravity: number;
  /** "lump" tumbles and bounces, "leaf" is flat and flutters, "streak" points where it flies, "puff" swells and fades. */
  readonly kind: "lump" | "leaf" | "streak" | "puff";
}

interface Piece {
  readonly at: Vector3;
  readonly speed: Vector3;
  readonly color: Color;
  kind: Burst["kind"];
  gravity: number;
  size: number;
  age: number;
  life: number;
  spin: number;
}

const blank = (): Piece => ({
  at: new Vector3(),
  speed: new Vector3(),
  color: new Color(),
  kind: "lump",
  gravity: 0,
  size: 0,
  age: 0,
  life: 0,
  spin: 0,
});
const vary = (amount: number): number => amount * (0.6 + Math.random() * 0.6);

function move(piece: Piece, seconds: number): void {
  const { at, speed, kind } = piece;
  speed.y -= piece.gravity * seconds;
  if (kind === "leaf" || kind === "puff") speed.multiplyScalar(Math.exp(-2.5 * seconds));
  at.addScaledVector(speed, seconds);
  if (at.y > FLOOR || speed.y > 0) return;
  at.y = FLOOR;
  // Drops and sparks end where they land. Lumps bounce once or twice.
  if (kind === "streak") piece.age = piece.life;
  speed.set(speed.x * 0.5, -speed.y * 0.3, speed.z * 0.5);
}

/** Many small pieces in one draw. The pool never grows: when it is full, the oldest piece makes room. */
export function createParticles(geometry: BufferGeometry, material: Material, capacity: number) {
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const pool = Array.from({ length: capacity }, blank);
  let next = 0;
  // Creates the color buffer now, so the first burst does not.
  mesh.setColorAt(0, new Color());

  const matrix = new Matrix4();
  const turn = new Quaternion();
  const euler = new Euler();
  const scale = new Vector3();
  const heading = new Vector3();

  function place(piece: Piece, index: number): void {
    const t = piece.age / piece.life;
    const size = piece.size * (piece.kind === "puff" ? (0.5 + t) * (1 - t ** 4) : 1 - t ** 3);
    if (piece.kind === "streak") {
      const pace = piece.speed.length();
      turn.setFromUnitVectors(FORWARD, heading.copy(piece.speed).divideScalar(pace || 1));
      scale.set(size * 0.6, size * 0.6, size * (1 + pace * 0.3));
    } else {
      const angle = piece.kind === "puff" ? piece.spin : piece.age * piece.spin;
      turn.setFromEuler(euler.set(angle, piece.spin, angle * 0.6));
      scale.set(size, piece.kind === "leaf" ? size * 0.18 : size, size);
    }
    mesh.setMatrixAt(index, matrix.compose(piece.at, turn, scale));
    mesh.setColorAt(index, piece.color);
  }

  return {
    mesh,
    /** Throws out a burst at `at`. `push` is a speed that all of its pieces share. */
    emit({ colors, count, from, out, up, size, life, gravity, kind }: Burst, at: Vector3, push?: Vector3): void {
      for (let index = 0; index < count; index += 1) {
        const piece = pool[next];
        next = (next + 1) % capacity;
        const color = colors[Math.floor(Math.random() * colors.length)];
        if (!piece || !color) return;
        const angle = ((index + Math.random()) / count) * Math.PI * 2;
        const pace = vary(out);
        piece.at.set(at.x + Math.cos(angle) * from * Math.random(), at.y, at.z + Math.sin(angle) * from * Math.random());
        piece.speed.set(Math.cos(angle) * pace, vary(up), Math.sin(angle) * pace);
        if (push) piece.speed.add(push);
        piece.color.copy(color);
        Object.assign(piece, { kind, gravity, size: vary(size), age: 0, life: vary(life), spin: 4 + Math.random() * 9 });
      }
    },
    update(seconds: number): void {
      let drawn = 0;
      for (const piece of pool) {
        if (piece.age >= piece.life) continue;
        piece.age += seconds;
        if (seconds > 0) move(piece, seconds);
        if (piece.age >= piece.life) continue;
        place(piece, drawn);
        drawn += 1;
      }
      mesh.count = drawn;
      if (drawn === 0) return;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}

export type Particles = ReturnType<typeof createParticles>;
