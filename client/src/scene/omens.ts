import { Box3, type BufferGeometry, Group, InstancedMesh, Matrix4, type MeshToonMaterial, Quaternion, Vector3 } from "three";
import type { GameEvent, Phase } from "../../../shared/state";
import { ENTRANCES, type EntranceId } from "../../../shared/world";
import { merge, type Models, skinnedIn } from "../art/models";
import { hash } from "../art/noise";
import { toonMaterial } from "../art/toon";
import { copies } from "./chunks";
import type { Plan } from "./land";

/** How hard the trees shake when pests gather behind them, and how fast that dies down, per second. */
const RUSTLE = { lean: 0.09, rate: 21, fade: 1.3 } as const;
/** While a way in is warned of, its trees shake again this often, in seconds. */
const RUSTLE_AGAIN = 2.6;
/** How quickly the red glow comes and goes, per second. */
const GLOW_RATE = { in: 1.2, out: 0.7 } as const;
const FLOCK = 7;
/** Seconds a flock takes to fly out of sight, and how high and far it gets, in meters. */
const FLIGHT = { seconds: 3.2, rise: 8, away: 9, size: 0.42, from: 4 } as const;
const UP = new Vector3(0, 1, 0);

interface Way {
  warned: boolean;
  rustle: number;
  since: number;
  glow: number;
  /** Seconds since its birds took off, or -1 while they sit. */
  flight: number;
}

/** A crow's body, still and small, for birds that only fly off. */
function birdShape(models: Models): BufferGeometry {
  const body = merge(skinnedIn(models.crow.root).map((mesh) => mesh.geometry.clone().deleteAttribute("skinIndex").deleteAttribute("skinWeight")));
  body.computeBoundingBox();
  const box = body.boundingBox ?? new Box3();
  const size = box.getSize(new Vector3());
  const middle = box.getCenter(new Vector3());
  return body.translate(-middle.x, -middle.y, -middle.z).scale(FLIGHT.size / size.x, FLIGHT.size / size.x, FLIGHT.size / size.x);
}

/** Leans each copy with its height, in waves, while `rustle` is above zero. */
function rustling(): { readonly material: MeshToonMaterial; readonly strength: { value: number }; readonly clock: { value: number } } {
  const material = toonMaterial();
  const strength = { value: 0 };
  const clock = { value: 0 };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { rustle: strength, rustleClock: clock });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float rustle;\nuniform float rustleClock;").replace(
      "#include <begin_vertex>",
      /* glsl */ `#include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float shake = sin(rustleClock * ${RUSTLE.rate.toFixed(1)} + root.x * 1.7 + root.z) + 0.5 * sin(rustleClock * 33.0 + root.z * 2.3);
      transformed.x += shake * rustle * max(0.0, position.y) * ${RUSTLE.lean.toFixed(3)};
      transformed.z += shake * rustle * max(0.0, position.y) * ${(RUSTLE.lean * 0.6).toFixed(3)};`,
    );
  };
  return { material, strength, clock };
}

/** Signs of where tonight's pests will come in: trees that shake, birds that fly up, and a red glow on the land there. */
export function createOmens(models: Models, byWay: readonly Plan[], danger: Float32Array) {
  const group = new Group();
  const ways: Way[] = ENTRANCES.map(() => ({ warned: false, rustle: 0, since: 0, glow: 0, flight: -1 }));
  const shakers = byWay.map((plan) => {
    const shaker = rustling();
    for (const [model, spots] of Object.entries(plan)) group.add(copies(models.prop(model), spots, shaker.material));
    return shaker;
  });
  const birds = new InstancedMesh(birdShape(models), toonMaterial(), FLOCK * ENTRANCES.length);
  birds.frustumCulled = false;
  group.add(birds);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const at = new Vector3();
  const scale = new Vector3();

  function warn(from: readonly EntranceId[], isWarned: boolean): void {
    for (const id of from) {
      const way = ways[ENTRANCES.findIndex((each) => each.id === id)];
      if (!way) continue;
      if (isWarned && !way.warned) Object.assign(way, { rustle: 1, since: 0, flight: 0 });
      way.warned = isWarned;
    }
  }

  function flyBirds(index: number, way: Way): void {
    const entrance = ENTRANCES[index];
    if (!entrance) return;
    const { spawn, x, z } = entrance;
    const out = at.set(spawn.x - x, 0, spawn.z - z).normalize().clone();
    for (let bird = 0; bird < FLOCK; bird += 1) {
      const slot = index * FLOCK + bird;
      const t = way.flight < 0 ? 1 : Math.max(0, way.flight - hash(bird, index) * 0.5) / FLIGHT.seconds;
      const gone = t >= 1 || way.flight < 0;
      const spread = (hash(bird, index + 9) - 0.5) * 5;
      at.set(x + out.z * spread + out.x * (FLIGHT.from + t * FLIGHT.away), 1.5 + t * FLIGHT.rise + Math.sin(t * 40 + bird) * 0.15, z - out.x * spread + out.z * (FLIGHT.from + t * FLIGHT.away));
      turn.setFromAxisAngle(UP, Math.atan2(out.x, out.z));
      birds.setMatrixAt(slot, matrix.compose(at, turn, scale.setScalar(gone ? 0 : 1 - t * 0.4)));
    }
  }

  return {
    group,
    react(event: GameEvent): void {
      if (event.type === "nightKind" || event.type === "waveComing") warn(event.from, true);
      if (event.type === "waveCame") warn(event.from, false);
    },
    update(phase: Phase, seconds: number): void {
      ways.forEach((way, index) => {
        if (phase !== "night" && phase !== "dusk") way.warned = false;
        way.since += seconds;
        if (way.warned && way.since > RUSTLE_AGAIN) Object.assign(way, { rustle: 1, since: 0 });
        way.rustle = Math.max(0, way.rustle - RUSTLE.fade * seconds);
        way.glow += ((way.warned ? 1 : 0) - way.glow) * (1 - Math.exp(-(way.warned ? GLOW_RATE.in : GLOW_RATE.out) * seconds));
        way.flight = way.flight < 0 || way.flight > FLIGHT.seconds + 1 ? -1 : way.flight + seconds;
        danger[index] = way.glow;
        const shaker = shakers[index];
        if (shaker) {
          shaker.strength.value = way.rustle * way.rustle;
          shaker.clock.value += seconds;
        }
        flyBirds(index, way);
      });
      birds.instanceMatrix.needsUpdate = true;
    },
  };
}
