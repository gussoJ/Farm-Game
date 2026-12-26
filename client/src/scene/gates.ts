import { BufferGeometry, Color, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type Object3D, Quaternion, Vector3 } from "three";
import type { Point } from "../../../shared/state";
import { entranceById, type EntranceId, HOME_ONLY, landKey, type Owned } from "../../../shared/world";
import type { Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import { baked, copies, matrixOf } from "./chunks";
import { besideWay, BUYING_SECONDS, eased, featuresFor, fenceArt, frameOf, lanternsFor, type Placement, signsFor } from "./layout";

/** One half of a gate, fitted to half of a way in. The model is 2.46 meters long from its hinge. */
const HALF_GATE: readonly [number, number, number] = [entranceById("south").width / 2 - 0.04, 1.02, 0.14];
/** The van's gate slides along the outside of the fence, in meters. */
const RAIL = 0.27;
const SLIDE = 2.4;
/** Seconds it takes to open or close. */
const OPEN_SECONDS = 1.1;
/** A heavy gate trembles while it moves. */
const RATTLE = { size: 0.012, rate: 46 } as const;
/** The farm gate stands open, swung out past square so pests and players see it is a way through. */
const SWUNG = Math.PI - 0.18;
/** How bright the lantern glass is by day, and how much brighter at night. Over 1.3 it blooms. */
const GLASS = { day: 0.75, night: 2.6 } as const;
/** How far below the ground a fence that comes down goes, or one that goes up starts, in meters: deeper than a sign is tall. */
const SUNK = 2.1;
/** A fence going up or down shakes as it goes. */
const SHAKE = { size: 0.03, rate: 31 } as const;

const tilt = new Quaternion();
const euler = new Euler();
const scale = new Vector3(1, 1, 1);
const where = new Vector3();

/** A piece placed with a lean as well as a turn, for rails that fell. */
const leaning = (x: number, y: number, z: number, turn: number, lean: number) =>
  new Matrix4().compose(where.set(x, y, z), tilt.setFromEuler(euler.set(0, turn, lean, "YXZ")), scale);

/** Rails and broken posts of the stretch of fence that gave way at a way in. */
function brokenFence(models: Models, id: EntranceId): Group {
  const post = new InstancedMesh(models.prop("BrokenPost"), toonMaterial(), 2);
  [-1, 1].forEach((side, index) => {
    const spot = besideWay(id, side * 1.72, 0);
    post.setMatrixAt(index, leaning(spot.x, 0, spot.z, side, side * 0.18));
  });
  const rails = new InstancedMesh(models.prop("Rail"), toonMaterial(), 4);
  const fallen = [besideWay(id, -1.1, 0.25), besideWay(id, 0.4, 1.9), besideWay(id, 2.6, 2.6)];
  fallen.forEach(({ x, z }, index) => rails.setMatrixAt(index, leaning(x, 0, z, Math.PI / 2 + 0.35 * (index - 1), 0)));
  // One still hangs from the north post, its end in the grass.
  const hanging = besideWay(id, 1.75, 0.08);
  rails.setMatrixAt(3, leaning(hanging.x, 0.28, hanging.z - 1.05, Math.PI / 2, -0.24));
  return new Group().add(post, rails);
}

/** One thing at the fence: a model in its place. */
interface Piece {
  readonly model: string;
  readonly spot: Placement;
}
const keyOf = ({ model, spot }: Piece) => [model, spot.x, spot.z, spot.turn ?? 0, ...(spot.size ?? [])].map((each) => (typeof each === "number" ? each.toFixed(2) : each)).join(",");

/** The farm gate standing open in a way in, both halves swung out. */
function farmGate(id: EntranceId): readonly Piece[] {
  return [-1, 1].map((side) => ({ model: "Gate", spot: { ...besideWay(id, side * (HALF_GATE[0] + 0.04), 0), turn: side < 0 ? -SWUNG : Math.PI + SWUNG, size: HALF_GATE } }));
}

/** Everything standing at the fence with this land owned, apart from the van's sliding gate and the broken fence. */
function piecesFor(land: Owned): readonly Piece[] {
  const marks = featuresFor(land);
  return [
    ...fenceArt(land).map((spot) => ({ model: "Fence", spot })),
    { model: "Arch", spot: { ...frameOf(marks.arch).middle, turn: 0 } },
    { model: "Stile", spot: { ...besideWay(marks.stile, -2.15, 0), turn: 0 } },
    // The hedge parts for a way in through it, with a big bush each side.
    ...marks.hedge.flatMap((id): Piece[] => [
      { model: "Bush_1", spot: { ...besideWay(id, -2.7, 1.2), scale: 1.35, turn: 1 } },
      { model: "Bush_1", spot: { ...besideWay(id, 2.7, 1.3), scale: 1.25, turn: 4 } },
    ]),
    ...farmGate(marks.gate),
    ...lanternsFor(land).map((spot) => ({ model: "Lantern", spot })),
    ...signsFor(land).map((spot) => ({ model: "ForSale", spot })),
  ];
}

/** Pieces that stay, go down into the ground, or come up out of it as the land owned changes. */
function sorted(from: readonly Piece[], to: readonly Piece[]): { readonly staying: readonly Piece[]; readonly going: readonly Piece[]; readonly coming: readonly Piece[] } {
  const [before, after] = [new Set(from.map(keyOf)), new Set(to.map(keyOf))];
  return { staying: to.filter((piece) => before.has(keyOf(piece))), going: from.filter((piece) => !after.has(keyOf(piece))), coming: to.filter((piece) => !before.has(keyOf(piece))) };
}

/** The fence, the ways in with their lanterns and signs, the farm gate standing open, and the van's gate that slides open for it. */
export function createGates(models: Models) {
  const gate = models.prop("Gate");
  const gates = new InstancedMesh(gate, toonMaterial(), 2);
  gates.castShadow = true;
  gates.receiveShadow = true;
  gates.frustumCulled = false;
  const glass = new MeshBasicMaterial({ color: PALETTE.gold, vertexColors: true });
  const material = toonMaterial();
  const broken = new Map(featureWays("broken").map((id) => [id, brokenFence(models, id)]));
  const vanGate = new Group().add(gates);
  /** Fence and the rest, baked into a few draws: glass apart, because it glows. */
  const bake = (pieces: readonly Piece[]): Group => {
    const byModel = (wanted: (model: string) => boolean) => [...new Set(pieces.map(({ model }) => model))].filter(wanted).map((model) => ({ geometry: models.prop(model), spots: pieces.filter((piece) => piece.model === model).map(({ spot }) => spot) }));
    const lanterns = pieces.filter(({ model }) => model === "Lantern").map(({ spot }) => spot);
    const group = new Group().add(baked(byModel(() => true), material));
    if (lanterns.length > 0) group.add(copies(models.prop("LanternGlass"), lanterns, glass, { castShadow: false, chunked: false }));
    return group;
  };
  const group = new Group().add(vanGate, ...broken.values());
  const gold = new Color(PALETTE.gold);
  let land: Owned = HOME_ONLY;
  let pieces = piecesFor(land);
  let staying = bake(pieces);
  let going: readonly Group[] = [];
  let coming: readonly Group[] = [];
  let change = 1;
  let open = 0;
  let drawn = -1;
  let clock = 0;
  group.add(staying);

  function slideVanGate(vanIsNear: boolean, seconds: number): void {
    open = Math.min(1, Math.max(0, open + ((vanIsNear ? 1 : -1) * seconds) / OPEN_SECONDS));
    if (open === drawn) return;
    drawn = open;
    const slid = open * open * (3 - 2 * open) * SLIDE;
    const rattle = open > 0 && open < 1 ? Math.abs(Math.sin(clock * RATTLE.rate)) * RATTLE.size : 0;
    [-1, 1].forEach((side, index) => {
      const hinge = besideWay(featuresFor(land).van, side * (HALF_GATE[0] + 0.04 + slid), RAIL);
      gates.setMatrixAt(index, matrixOf(gate, { ...hinge, y: rattle, turn: side < 0 ? -Math.PI / 2 : Math.PI / 2, size: HALF_GATE }));
    });
    gates.instanceMatrix.needsUpdate = true;
  }

  /** The broken fence and the van's gate are moved, never thrown away; the baked pieces are made anew each time. */
  const isKept = (each: Object3D): boolean => each === vanGate || [...broken.values()].some((fence) => fence === each);
  /** Shows the broken fence where it is with this land, and nowhere else. */
  const showBroken = (): void => {
    for (const [id, fence] of broken) fence.visible = id === featuresFor(land).broken;
  };
  showBroken();

  /** Lifts or sinks what comes and goes, shaking, and lets go of what has gone. */
  function move(seconds: number): void {
    if (change >= 1) return;
    change = Math.min(1, change + seconds / BUYING_SECONDS);
    const shake = change < 1 ? Math.sin(clock * SHAKE.rate) * SHAKE.size : 0;
    for (const each of going) each.position.set(shake, -SUNK * eased(change), 0);
    for (const each of coming) each.position.set(-shake, -SUNK * (1 - eased(change)), 0);
    if (change < 1) return;
    settle();
  }

  /** Puts everything where it rests, and drops what went down. */
  function settle(): void {
    for (const each of [...going, ...coming]) each.position.set(0, 0, 0);
    for (const each of going.filter((one) => !isKept(one))) {
      group.remove(each);
      dispose(each);
    }
    going = [];
    coming = [];
    showBroken();
  }

  return {
    group,
    /**
     * The fence and everything at it for this land owned. Unless `instant`, what is no longer needed sinks into the ground and
     * what is new comes up. Gives back where things moved, for the dust.
     */
    setLand(owned: Owned, instant: boolean): readonly Point[] {
      if (landKey(owned) === landKey(land)) return [];
      settle();
      const [before, after] = [featuresFor(land), featuresFor(owned)];
      const next = piecesFor(owned);
      const { staying: kept, going: gone, coming: come } = sorted(pieces, next);
      [land, pieces, drawn] = [owned, next, -1];
      // What came up last time is part of what stands now, so it goes with the rest and is baked anew.
      for (const each of group.children.filter((child) => child instanceof Group && !isKept(child))) {
        group.remove(each);
        dispose(each);
      }
      staying = bake(instant ? next : kept);
      group.add(staying);
      change = 1;
      if (instant) {
        showBroken();
        return [];
      }
      const [oldBroken, newBroken] = [broken.get(before.broken), broken.get(after.broken)];
      const brokenMoved = oldBroken !== newBroken && oldBroken && newBroken ? [oldBroken, newBroken] : [];
      going = [bake(gone), ...brokenMoved.slice(0, 1)];
      coming = [bake(come), ...brokenMoved.slice(1), ...(before.van === after.van ? [] : [vanGate])];
      for (const each of [...going, ...coming]) {
        each.visible = true;
        if (!group.children.includes(each)) group.add(each);
      }
      change = 0;
      move(0);
      return [...gone, ...come].filter(({ model }) => model !== "Lantern").map(({ spot }) => spot);
    },
    update(vanIsNear: boolean, lamps: number, seconds: number): void {
      clock += seconds;
      slideVanGate(vanIsNear, seconds);
      move(seconds);
      glass.color.copy(gold).multiplyScalar(GLASS.day + (GLASS.night - GLASS.day) * lamps);
    },
  };
}

/** Every way in a feature can be at, whatever land is owned. */
function featureWays(feature: "broken"): readonly EntranceId[] {
  return [...new Set([featuresFor(HOME_ONLY)[feature], featuresFor({ south: true, east: true, west: true, north: true })[feature]])];
}

/** Frees what a baked group drew with: its merged shapes and its copies' places. Models and materials are shared, so they stay. */
function dispose(group: Object3D): void {
  group.traverse((each) => {
    if (each instanceof InstancedMesh) each.dispose();
    else if (each instanceof Mesh && each.geometry instanceof BufferGeometry) each.geometry.dispose();
  });
}
