import { BatchedMesh, BufferAttribute, type BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from "three";
import { squareCenter, tileCenter } from "../../../shared/field";
import { isDropKind } from "../../../shared/rare";
import { type DefenseId, distance, type Find, type FindKind, type Point, type Thorn, type Tile } from "../../../shared/state";
import { COMPOST_HEAP, DEFENSES } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { hash } from "../art/noise";
import { toonMaterial } from "../art/toon";
import type { Outlined } from "./glow";
import { createTosses } from "./tosses";

/** Room for this many things at first: plants on every tile, thorn pricks, baskets and finds. */
const START_ROOM = 320;
const KINDS: readonly DefenseId[] = ["marigold", "thornbush", "puffball"];
const MODEL: Readonly<Record<DefenseId, string>> = { marigold: "Marigold", thornbush: "Thornbush", puffball: "Puffball" };
const FIND_MODEL: Readonly<Record<FindKind, string>> = { branch: "Branch", mushrooms: "Mushrooms", crate: "LostCrate" };
/** Where the pricks of a grown bush stick out: angle around it, height and lean outward, as shares of a turn and meters. */
const PRICKS = [0, 0.2, 0.4, 0.6, 0.8].map((turn, index) => ({ angle: turn * Math.PI * 2 + 0.3, up: 0.3 + (index % 2) * 0.16, out: 0.4 }));
/** A pricked bush shakes for this long, this far, this fast. */
const SHAKE = { seconds: 0.45, turn: 0.22, rate: 42 } as const;
/** A grown puffball swells as an enemy comes within this many meters, by up to this share. */
const SWELL = { meters: 3, most: 0.3, breath: 0.03 } as const;
/** Baskets of compost stand in a row beside the heap, at most this many. */
const BASKETS = { most: 4, first: { x: 0.95, z: 0.35 }, step: 0.5 } as const;
/** Larger than life, as fruit is, so they can be found from across the farm. */
const FIND_SIZE = 1.35;
/** How often, a second: steam off the heap, a glint off each find, a waft off a marigold at a slug close by. */
const RATES = { steam: 1.2, glint: 0.7, scent: 2.5 } as const;
/** A grown marigold wafts at slugs this close, in meters. */
const SCENT_METERS = 2.4;

/** What the garden gives off now and then, drawn by the effects. */
export interface GardenAir {
  readonly steam: (at: Point) => void;
  readonly glint: (at: Point) => void;
  readonly scent: (from: Point, to: Point) => void;
  /** A thrown mushroom came down here. */
  readonly landed: (at: Point) => void;
  /** And is on its way there, `up` meters over the ground. */
  readonly flying: (at: Point & { readonly up: number }, seconds: number) => void;
}

type Stage = 1 | 2 | 3;

export interface GardenState {
  readonly tiles: readonly Tile[];
  readonly thorns: readonly Thorn[];
  readonly finds: readonly Find[];
  readonly compost: number;
  /** Enemies on the ground, so a puffball can swell as one comes near. */
  readonly enemies: readonly Point[];
}

/** Which way a find lies. By its spot for a thrown one: shown early, its id may still change. */
const turnOf = (id: number, { lands, x, z }: Find): number => hash(lands === undefined ? id : Math.round(x * 100) + Math.round(z * 100) * 31, 24) * Math.PI * 2;

const stageOf = (kind: DefenseId, grown: number): Stage => (grown >= DEFENSES[kind].days ? 3 : grown <= 0 ? 1 : 2);

/** The same attributes for every model, as a batch needs. */
export function batchable(geometry: BufferGeometry): BufferGeometry {
  const copy = geometry.clone();
  for (const name of Object.keys(copy.attributes)) if (!["position", "normal", "color"].includes(name)) copy.deleteAttribute(name);
  if (!copy.index) copy.setIndex(new BufferAttribute(Uint32Array.from({ length: copy.getAttribute("position").count }, (_, index) => index), 1));
  return copy;
}

/** Hands out the instances of a batch by number. A full batch doubles its room, so nothing is ever left out. */
export function instancesOf(mesh: BatchedMesh) {
  const pool: number[] = [];
  return {
    at(index: number): number {
      const known = pool[index];
      if (known !== undefined) return known;
      if (pool.length === mesh.maxInstanceCount) mesh.setInstanceCount(pool.length * 2);
      const added = mesh.addInstance(0);
      pool.push(added);
      return added;
    },
    hideFrom(first: number): void {
      for (let index = first; index < pool.length; index += 1) mesh.setVisibleAt(pool[index] ?? 0, false);
    },
  };
}

/** Defensive plants, open-ground thorns, the compost heap and its baskets, and the finds: all in one draw. */
export function createGarden(models: Models, air: GardenAir) {
  const names = [...KINDS.flatMap((kind) => [1, 2, 3].map((stage) => `${MODEL[kind]}_${stage}`)), "ThornSpike", "CompostHeap", "CompostBasket", ...Object.values(FIND_MODEL)];
  const geometries = names.map((name) => batchable(models.prop(name)));
  const vertices = geometries.reduce((sum, each) => sum + each.getAttribute("position").count, 0);
  const indices = geometries.reduce((sum, each) => sum + (each.index?.count ?? 0), 0);
  const mesh = new BatchedMesh(START_ROOM, vertices, indices, toonMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Its bounds are worked out once, before anything stands anywhere; each instance is still culled on its own.
  mesh.frustumCulled = false;
  const ids = new Map(geometries.map((geometry, index) => [names[index] ?? "", mesh.addGeometry(geometry)] as const));
  const geometryOf = (name: string): number => ids.get(name) ?? 0;
  const instances = instancesOf(mesh);
  const shaking = new Map<string, number>();
  const tosses = createTosses(air.landed, air.flying);
  const mushrooms = geometries[names.indexOf(FIND_MODEL.mushrooms)];
  const matrix = new Matrix4();
  const outline = new Matrix4();
  const turn = new Quaternion();
  const tilt = new Euler();
  const at = new Vector3();
  const size = new Vector3();
  let used = 0;
  let time = 0;

  function put(name: string, spot: Point, angle: number, scale = 1, lift = 0, lean = 0): void {
    const instance = instances.at(used);
    used += 1;
    mesh.setGeometryIdAt(instance, geometryOf(name));
    matrix.compose(at.set(spot.x, lift, spot.z), turn.setFromEuler(tilt.set(lean, angle, 0, "YXZ")), size.setScalar(scale));
    mesh.setMatrixAt(instance, matrix);
    mesh.setVisibleAt(instance, true);
  }

  /** A thornbush, and as many pricks as it has uses left. */
  function bush(key: string, spot: Point, stage: Stage, uses: number, seed: number): void {
    const left = shaking.get(key) ?? 0;
    const wobble = left > 0 ? Math.sin(time * SHAKE.rate) * SHAKE.turn * (left / SHAKE.seconds) : 0;
    const angle = seed * Math.PI * 2;
    put(`Thornbush_${stage}`, spot, angle, 1, 0, wobble);
    if (stage < 3) return;
    PRICKS.slice(0, uses).forEach(({ angle: around, up, out }) => {
      const facing = angle + around;
      put("ThornSpike", { x: spot.x + Math.cos(facing) * out, z: spot.z - Math.sin(facing) * out }, facing + Math.PI / 2, 1, up, 0.95 + wobble);
    });
  }

  function puffball(spot: Point, stage: Stage, enemies: readonly Point[], seed: number): void {
    const closest = Math.min(SWELL.meters, ...enemies.map((enemy) => distance(enemy, spot)));
    const swell = stage === 3 ? 1 + SWELL.most * (1 - closest / SWELL.meters) + SWELL.breath * Math.sin(time * 2 + seed * 9) : 1;
    put(`Puffball_${stage}`, spot, seed * Math.PI * 2, swell);
  }

  function plant(index: number, tile: Tile, enemies: readonly Point[]): void {
    if (!tile.guard) return;
    const spot = tileCenter(index);
    const stage = stageOf(tile.guard.kind, tile.grown);
    const seed = hash(index, 21);
    if (tile.guard.kind === "thornbush") bush(`tile${index}`, spot, stage, tile.guard.uses, seed);
    else if (tile.guard.kind === "puffball") puffball(spot, stage, enemies, seed);
    else put(`Marigold_${stage}`, spot, seed * Math.PI * 2);
  }

  function breathe({ tiles, finds, enemies }: GardenState, seconds: number): void {
    if (Math.random() < RATES.steam * seconds) air.steam(COMPOST_HEAP);
    for (const find of finds) if (Math.random() < RATES.glint * seconds) air.glint(find);
    tiles.forEach((tile, index) => {
      if (tile.guard?.kind !== "marigold" || stageOf("marigold", tile.grown) < 3) return;
      const spot = tileCenter(index);
      const slug = enemies.find((enemy) => distance(enemy, spot) < SCENT_METERS);
      if (slug && Math.random() < RATES.scent * seconds) air.scent(spot, slug);
    });
  }

  /** What lies about today, or is on its way there out of somebody's hand. What pests drop is drawn by lying.ts. */
  function drawFind(find: Find): void {
    const { id, kind } = find;
    if (isDropKind(kind)) return;
    const { x, z, up, turn: lean } = (find.lands === undefined ? null : tosses.aloft(find)) ?? { ...find, up: 0, turn: 0 };
    put(FIND_MODEL[kind], { x, z }, turnOf(id, find), FIND_SIZE, up, lean);
  }

  function heap(compost: number): void {
    put("CompostHeap", COMPOST_HEAP, 0);
    for (let basket = 0; basket < Math.min(compost, BASKETS.most); basket += 1) {
      const spot = { x: COMPOST_HEAP.x + BASKETS.first.x + basket * BASKETS.step, z: COMPOST_HEAP.z + BASKETS.first.z };
      put("CompostBasket", spot, hash(basket, 22) * 0.6);
    }
  }

  return {
    mesh,
    /** The bush nearest `spot` was pricked: it shakes. */
    pricked(spot: Point, state: Pick<GardenState, "tiles" | "thorns">): void {
      const bushes = [
        ...state.tiles.flatMap((tile, index) => (tile.guard?.kind === "thornbush" ? [{ key: `tile${index}`, ...tileCenter(index) }] : [])),
        ...state.thorns.map(({ id, square }) => ({ key: `thorn${id}`, ...squareCenter(square) })),
      ];
      const closest = bushes.reduce<(typeof bushes)[number] | null>((best, each) => (!best || distance(each, spot) < distance(best, spot) ? each : best), null);
      if (closest) shaking.set(closest.key, SHAKE.seconds);
    },
    /** Somebody threw a mushroom: it flies from their hand to where it already counts as lying. */
    tossed(from: Point, to: Point): void {
      tosses.add(from, to);
    },
    /** The mushrooms that lie here, for the line around them. Null for one still in the air. */
    outlineAt(find: Find): Outlined | null {
      if (find.kind !== "mushrooms" || !mushrooms || tosses.aloft(find)) return null;
      return { geometry: mushrooms, matrix: outline.compose(at.set(find.x, 0, find.z), turn.setFromEuler(tilt.set(0, turnOf(find.id, find), 0, "YXZ")), size.setScalar(FIND_SIZE)) };
    },
    update(state: GardenState, seconds: number): void {
      time += seconds;
      for (const [key, left] of shaking) {
        if (left <= seconds) shaking.delete(key);
        else shaking.set(key, left - seconds);
      }
      used = 0;
      heap(state.compost);
      tosses.update(seconds);
      state.finds.forEach(drawFind);
      state.tiles.forEach((tile, index) => {
        plant(index, tile, state.enemies);
      });
      for (const thorn of state.thorns) bush(`thorn${thorn.id}`, squareCenter(thorn.square), stageOf("thornbush", thorn.grown), thorn.uses, hash(thorn.id, 23));
      breathe(state, seconds);
      instances.hideFrom(used);
    },
  };
}
