import { type BufferGeometry, Color, DynamicDrawUsage, Euler, Group, InstancedMesh, type Material, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { squareCenter } from "../../../shared/field";
import { fullHp, type Point, type Structure } from "../../../shared/state";
import { FIELD_COLUMNS, FIELD_ROWS, GRID, TILE_SIZE } from "../../../shared/tuning";
import { makeOf, TURRET_GUNS } from "../../../shared/turrets";
import type { Models } from "../art/models";
import { toonMaterial } from "../art/toon";
import { popScale } from "./effects/feel";
import type { Outlined } from "./glow";
import type { ItemKind, Items } from "./items";
import { roomFor } from "./room";
import { createTurret, MAKE_PARTS, type Part, type Turret } from "./turret";
import { isColumn, type Join, lookOf, shellLook, wallJoins, type WallLook, wallLook } from "./walls";

/** Every square that a wall fits on. */
const MOST_WALLS = GRID.columns * GRID.rows - FIELD_COLUMNS * FIELD_ROWS;
const LEAVE_SECONDS = 0.16;
/** How long a wall shakes after each bite, how far in meters, and how fast. */
const SHUDDER = { seconds: 0.22, reach: 0.035, rate: 62 } as const;
/** A wall that was mended or cracked springs a little. Share of the full pop to skip, in seconds. */
const BUMP = 0.12;
const TURN_RATE = 9;
/** A sprinkler stands in the corner of its tile, so it never hides the crop. In meters from the middle. */
const CORNER = TILE_SIZE * 0.41;
const SPRINKLER = { head: 0.98, idle: 0.35, spin: 11, seconds: 2.6 } as const;
/** A glue trap's glue shrinks with each use, down to this share, and glistens. */
const GLUE = { least: 0.35, shine: 1.15, rate: 2 } as const;

/** Sprinklers, and turrets, there is room for at first. A farm may have any number: a pool that is full doubles. */
const MACHINES = 4;

type Kind = WallLook | "WallJoin" | "Sprinkler" | "SprinklerHead" | Part;
const ROOM: Readonly<Record<Kind, number>> = {
  ...{ WallWhole: MOST_WALLS, WallCracked: MOST_WALLS, WallBroken: MOST_WALLS, WallJoin: MOST_WALLS * 2 },
  ...{ Sprinkler: MACHINES, SprinklerHead: MACHINES },
  ...{ TurretBase: MACHINES, TurretBody: MACHINES, TurretGun: MACHINES, TurretHead: MACHINES },
  // One model for each of the other makes, on the base they share: a draw each, and none while a farm has none.
  ...{ [MAKE_PARTS.mortar]: MACHINES, [MAKE_PARTS.bolt]: MACHINES, [MAKE_PARTS.rattle]: MACHINES },
};
/** Small and many: drawn once each, not again for a shadow. */
const SHADOWLESS: ReadonlySet<Kind> = new Set(["Sprinkler", "SprinklerHead"]);
/** The slime that stopped a turret: the glue's yellow turned to a spitter's green. */
const SLIME = new Color(0.64, 1.07, 1.1);

/** One thing that stands, or is shrinking away. */
interface Thing {
  state: Structure;
  readonly at: Point;
  readonly turret: Turret | null;
  hp: number;
  age: number;
  shudder: number;
  turn: number;
  /** Seconds left of shrinking away, or null while it stands. */
  leaving: number | null;
  /** Seconds left of spraying, and how far the head has turned. */
  spray: number;
  spun: number;
}

interface Options {
  /** A pest took a bite out of a wall here. Called every frame while it lasts. */
  readonly chewed: (at: Point, seconds: number) => void;
  /** Water leaves a sprinkler here, in both directions along `angle`. Called every frame while it lasts. */
  readonly spray: (at: Vector3, angle: number, seconds: number) => void;
  /** The batch the shell walls and glue traps are drawn in. */
  readonly items: Items;
}

const matrix = new Matrix4();
const place = new Vector3();
const turn = new Quaternion();
const euler = new Euler();
const size = new Vector3();
const outline = new Matrix4();
const tint = new Color();

/** Walls, turrets and sprinklers, one draw for each part. Filled afresh each frame. */
export function createStructures(models: Models, { chewed, spray, items }: Options) {
  const group = new Group();
  const toon = toonMaterial();
  const many = (geometry: BufferGeometry, material: Material, room: number) => {
    const mesh = new InstancedMesh(geometry, material, room);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  };
  const meshes = new Map(
    (Object.entries(ROOM) as [Kind, number][]).map(([kind, room]) => {
      const mesh = many(models.prop(kind), toon, room);
      mesh.castShadow = !SHADOWLESS.has(kind);
      mesh.receiveShadow = true;
      return [kind, mesh] as const;
    }),
  );
  // They shine on their own, so they burn in the dark.
  const eyes = many(models.prop("TurretEyes"), new MeshBasicMaterial({ color: new Color(1, 1, 1) }), MACHINES);
  // Colors are part of the shader, so it has to know about them before the first turret.
  eyes.setColorAt(0, new Color());
  const all = [...meshes.values(), eyes];
  /** By square, because a thing that this player just placed gets its real id only when the server answers. */
  const things = new Map<number, Thing>();
  let joins: readonly Join[] = [];
  let columns: ReadonlySet<number> = new Set();
  let seen: readonly Structure[] | null = null;
  let clock = 0;

  const draw = (kind: Kind, at: Matrix4): void => {
    const mesh = meshes.get(kind);
    if (!mesh) return;
    roomFor(mesh, mesh.count);
    mesh.setMatrixAt(mesh.count, at);
    mesh.count += 1;
    mesh.instanceMatrix.needsUpdate = true;
  };
  const standing = (square: number): Thing | undefined => {
    const thing = things.get(square);
    return thing?.leaving === null ? thing : undefined;
  };

  /** Notices what came and went. Whatever was here before joining simply stands there. */
  function compare(structures: readonly Structure[]): void {
    const isFirst = seen === null;
    seen = structures;
    for (const [square, thing] of things) if (!structures.some((each) => each.square === square)) thing.leaving ??= LEAVE_SECONDS;
    for (const state of structures) {
      const known = standing(state.square);
      if (known?.state.kind === state.kind && makeOf(known.state) === makeOf(state)) {
        known.state = state;
        if (state.hp < known.hp) known.shudder = SHUDDER.seconds;
        if (lookOf(state) !== lookOf({ ...state, hp: known.hp })) known.age = BUMP;
        known.hp = state.hp;
        continue;
      }
      const at = squareCenter(state.square);
      things.set(state.square, {
        ...{ state, at, hp: state.hp, age: isFirst ? 9 : 0, shudder: 0, turn: 0, leaving: null, spray: 0, spun: state.id },
        turret: state.kind === "turret" ? createTurret(at, state.id, makeOf(state)) : null,
      });
      // Waiting longer than between two shots, it was stopped before this player came, and no event will say so.
      if (isFirst && state.cooldown > TURRET_GUNS[makeOf(state)].cooldown) things.get(state.square)?.turret?.jam(false, state.cooldown);
    }
    joins = wallJoins(structures);
    columns = new Set(structures.map(({ square }) => square).filter((square) => isColumn(square, joins)));
    for (const thing of things.values()) if (isFirst && columns.has(thing.state.square)) thing.turn = Math.PI / 2;
  }

  /** How much of its size something has: popping up when new, gone in a moment when taken away. */
  function sizeOf({ age, leaving }: Thing): { readonly wide: number; readonly tall: number } {
    if (leaving === null) return popScale(age);
    const left = leaving / LEAVE_SECONDS;
    return { wide: left, tall: left };
  }

  function drawWall(thing: Thing, seconds: number): void {
    const { at, hp, shudder } = thing;
    const wanted = columns.has(thing.state.square) ? Math.PI / 2 : 0;
    thing.turn += (wanted - thing.turn) * (1 - Math.exp(-TURN_RATE * seconds));
    if (shudder > 0 && thing.leaving === null) chewed(at, seconds);
    const shake = Math.sin(clock * SHUDDER.rate) * SHUDDER.reach * (Math.max(0, shudder) / SHUDDER.seconds);
    const { wide, tall } = sizeOf(thing);
    turn.setFromEuler(euler.set(shake * 1.2, thing.turn, shake));
    matrix.compose(place.set(at.x + shake, 0, at.z), turn, size.set(wide, tall, wide));
    if (thing.state.shell) items.draw(shellLook({ ...thing.state, hp }), matrix);
    else draw(wallLook(hp, fullHp(thing.state)), matrix);
  }

  /** Rails and a small pumpkin across the gap. They grow with the younger of the two walls. */
  function drawJoin({ from, to, along }: Join): void {
    const one = standing(from);
    const other = standing(to);
    if (!one || !other) return;
    const { wide, tall } = popScale(Math.min(one.age, other.age));
    const shake = Math.sin(clock * SHUDDER.rate) * SHUDDER.reach * (Math.max(one.shudder, other.shudder, 0) / SHUDDER.seconds);
    turn.setFromEuler(euler.set(0, along === "x" ? 0 : Math.PI / 2, 0));
    place.set((one.at.x + other.at.x) / 2 + shake, 0, (one.at.z + other.at.z) / 2);
    draw("WallJoin", matrix.compose(place, turn, size.set(wide, tall, wide)));
  }

  /** A tray of glue: less of it with each use, and a slow glisten. */
  function drawGlue(thing: Thing): void {
    const { wide, tall } = sizeOf(thing);
    const left = GLUE.least + (1 - GLUE.least) * (thing.state.hp / fullHp(thing.state));
    items.draw("GlueTray", matrix.compose(place.set(thing.at.x, 0, thing.at.z), turn.identity(), size.set(wide, tall, wide)));
    tint.setScalar(1 + (GLUE.shine - 1) * (0.5 + 0.5 * Math.sin(clock * GLUE.rate + thing.state.id)));
    items.draw("GlueGoo", matrix.compose(place, turn.setFromEuler(euler.set(0, thing.state.id, 0)), size.set(wide * left, tall, wide * left)), tint);
  }

  function drawSprinkler(thing: Thing, seconds: number): void {
    const { wide, tall } = sizeOf(thing);
    const [x, z] = [thing.at.x - CORNER, thing.at.z - CORNER];
    const working = Math.min(1, thing.spray * 2);
    thing.spun += (SPRINKLER.idle + (SPRINKLER.spin - SPRINKLER.idle) * working) * seconds;
    thing.spray = Math.max(0, thing.spray - seconds);
    draw("Sprinkler", matrix.compose(place.set(x, 0, z), turn.identity(), size.set(wide, tall, wide)));
    turn.setFromEuler(euler.set(0, thing.spun, 0));
    draw("SprinklerHead", matrix.compose(place.set(x, SPRINKLER.head * tall, z), turn, size.setScalar(wide)));
    if (working > 0) spray(place, thing.spun, seconds);
  }

  return {
    group,
    turret(id: number): Turret | null {
      for (const { state, turret } of things.values()) if (state.id === id) return turret;
      return null;
    },
    /** One pumpkin seed went in. */
    mend(square: number): void {
      const thing = standing(square);
      if (thing) thing.age = BUMP;
    },
    /** Chewed through: gone at once, because its pieces are flying already. */
    burst(square: number): void {
      things.delete(square);
    },
    sprinkle(square: number): void {
      const thing = standing(square);
      if (thing) thing.spray = SPRINKLER.seconds;
    },
    /** What stands on a square, for the line around it. */
    outlineAt(square: number): Outlined | null {
      const thing = standing(square);
      if (!thing) return null;
      const { state, at } = thing;
      const isSprinkler = state.kind === "sprinkler";
      const kind = state.kind === "wall" ? lookOf({ ...state, hp: thing.hp }) : state.kind === "glueTrap" ? "GlueTray" : isSprinkler ? "Sprinkler" : "TurretBase";
      const corner = isSprinkler ? CORNER : 0;
      return { geometry: models.prop(kind), matrix: outline.makeRotationY(thing.turn).setPosition(at.x - corner, 0, at.z - corner) };
    },
    /** `fit` is the turrets' blueprint fitting, if any. `brutes` are the beetles and spitters a bolt thrower turns to. */
    update(structures: readonly Structure[], slugs: readonly Point[], lamps: number, seconds: number, fit: ItemKind | null = null, brutes: readonly Point[] = []): void {
      const fitted = fit
        ? (head: Matrix4) => {
            items.draw(fit, head);
          }
        : undefined;
      const goo = (lying: Matrix4): void => {
        items.draw("GlueGoo", lying, SLIME);
      };
      clock += seconds;
      for (const mesh of all) mesh.count = 0;
      if (structures !== seen) compare(structures);
      for (const [square, thing] of things) {
        thing.age += seconds;
        thing.shudder -= seconds;
        if (thing.leaving !== null) thing.leaving -= seconds;
        if (thing.leaving !== null && thing.leaving <= 0) things.delete(square);
        else if (thing.state.kind === "wall") drawWall(thing, seconds);
        else if (thing.state.kind === "sprinkler") drawSprinkler(thing, seconds);
        else if (thing.state.kind === "glueTrap") drawGlue(thing);
        else thing.turret?.draw(sizeOf(thing), draw, eyes, { slugs, brutes, lamps, clock, fit: fitted, goo }, seconds);
      }
      for (const join of joins) drawJoin(join);
    },
    /** Forgets the farm that was just left. */
    reset(): void {
      things.clear();
      joins = [];
      seen = null;
      for (const mesh of all) mesh.count = 0;
    },
  };
}
