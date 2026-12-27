import { Box3, type BufferGeometry, Group, InstancedMesh, Matrix4, type MeshToonMaterial, Quaternion, Vector3 } from "three";
import type { GameEvent, Phase } from "../../../shared/state";
import { ALL_ENTRANCES, type EntranceId } from "../../../shared/world";
import { merge, type Models, skinnedIn } from "../art/models";
import { hash } from "../art/noise";
import { toonMaterial } from "../art/toon";
import { baked } from "./chunks";
import { type Plan, RUSTLES_WITH, wayNear } from "./land";
import type { Placement } from "./layout";
import { withNight, withSeeThrough } from "./seeThrough";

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
  const material = withNight(withSeeThrough(toonMaterial()));
  const strength = { value: 0 };
  const clock = { value: 0 };
  const before = material.onBeforeCompile.bind(material);
  const inner = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${inner}|rustle`;
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, { rustle: strength, rustleClock: clock });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float rustle;\nuniform float rustleClock;\nattribute float lift;").replace(
      "#include <begin_vertex>",
      /* glsl */ `#include <begin_vertex>
      float shake = sin(rustleClock * ${RUSTLE.rate.toFixed(1)} + position.x * 0.4 + position.z * 0.3) + 0.5 * sin(rustleClock * 33.0 + position.z * 0.5);
      transformed.x += shake * rustle * lift * ${RUSTLE.lean.toFixed(3)};
      transformed.z += shake * rustle * lift * ${(RUSTLE.lean * 0.6).toFixed(3)};`,
    );
  };
  return { material, strength, clock };
}

/** The plants of a plan that stand around where pests gather, by way in, and the rest. */
export function shakingApart(plan: Plan): { readonly still: Plan; readonly byWay: readonly Plan[] } {
  const still: Record<string, Placement[]> = {};
  const byWay: Record<string, Placement[]>[] = ALL_ENTRANCES.map(() => ({}));
  for (const [model, spots] of Object.entries(plan)) {
    for (const spot of spots) {
      const into = byWay[wayNear(model, spot)] ?? still;
      (into[model] ??= []).push(spot);
    }
  }
  return { still, byWay };
}

/** Signs of where tonight's pests will come in: trees that shake, birds that fly up, and a red glow on the land there. */
export function createOmens(models: Models, danger: Float32Array) {
  const group = new Group();
  const ways: Way[] = ALL_ENTRANCES.map(() => ({ warned: false, rustle: 0, since: 0, glow: 0, flight: -1 }));
  const shakers = ALL_ENTRANCES.map(rustling);
  const birds = new InstancedMesh(birdShape(models), toonMaterial(), FLOCK * ALL_ENTRANCES.length);
  birds.frustumCulled = false;
  group.add(birds);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const at = new Vector3();
  const scale = new Vector3();

  function warn(from: readonly EntranceId[], isWarned: boolean): void {
    for (const id of from) {
      const way = ways[ALL_ENTRANCES.findIndex((each) => each.id === id)];
      if (!way) continue;
      if (isWarned && !way.warned) Object.assign(way, { rustle: 1, since: 0, flight: 0 });
      way.warned = isWarned;
    }
  }

  /** Writes the birds of a way in that are still flying off from `first` on, and says how many. */
  function flyBirds(index: number, way: Way, first: number): number {
    const entrance = ALL_ENTRANCES[index];
    if (!entrance || way.flight < 0) return 0;
    const { spawn, x, z } = entrance;
    const out = at.set(spawn.x - x, 0, spawn.z - z).normalize().clone();
    let flying = 0;
    for (let bird = 0; bird < FLOCK; bird += 1) {
      const t = Math.max(0, way.flight - hash(bird, index) * 0.5) / FLIGHT.seconds;
      if (t >= 1) continue;
      const spread = (hash(bird, index + 9) - 0.5) * 5;
      at.set(x + out.z * spread + out.x * (FLIGHT.from + t * FLIGHT.away), 1.5 + t * FLIGHT.rise + Math.sin(t * 40 + bird) * 0.15, z - out.x * spread + out.z * (FLIGHT.from + t * FLIGHT.away));
      turn.setFromAxisAngle(UP, Math.atan2(out.x, out.z));
      birds.setMatrixAt(first + flying, matrix.compose(at, turn, scale.setScalar(1 - t * 0.4)));
      flying += 1;
    }
    return flying;
  }

  return {
    group,
    /** The plants around where pests gather, by way in, baked to shake when their way is warned of. */
    plant(byWay: readonly Plan[]): Group {
      const planted = new Group();
      byWay.forEach((plan, index) => {
        const parts = Object.entries(plan).map(([model, spots]) => ({ geometry: models.prop(model), spots }));
        const shaker = shakers[index];
        if (shaker && parts.length > 0) planted.add(baked(parts, shaker.material, { chunked: false }));
      });
      return planted;
    },
    react(event: GameEvent): void {
      if (event.type === "nightKind" || event.type === "waveComing") warn(event.from, true);
      if (event.type === "waveCame") warn(event.from, false);
    },
    update(phase: Phase, seconds: number): void {
      // Only birds in the air are drawn: fifteen sitting flocks of crow bodies cost a third of a million triangles a frame.
      let flying = 0;
      ways.forEach((way, index) => {
        if (phase !== "night" && phase !== "dusk") way.warned = false;
        way.since += seconds;
        if (way.warned && way.since > RUSTLE_AGAIN) Object.assign(way, { rustle: 1, since: 0 });
        way.rustle = Math.max(0, way.rustle - RUSTLE.fade * seconds);
        way.glow += ((way.warned ? 1 : 0) - way.glow) * (1 - Math.exp(-(way.warned ? GLOW_RATE.in : GLOW_RATE.out) * seconds));
        way.flight = way.flight < 0 || way.flight > FLIGHT.seconds + 1 ? -1 : way.flight + seconds;
        danger[index] = way.glow;
        flying += flyBirds(index, way, flying);
      });
      birds.count = flying;
      // A plant shakes for its own way in and for others of other land that gather at the same trees.
      shakers.forEach((shaker, index) => {
        const rustle = Math.max(...(RUSTLES_WITH[index] ?? []).map((other) => ways[other]?.rustle ?? 0));
        shaker.strength.value = rustle * rustle;
        shaker.clock.value += seconds;
      });
      birds.instanceMatrix.needsUpdate = true;
    },
  };
}
