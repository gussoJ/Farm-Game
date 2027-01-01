import { type BufferGeometry, Color, Group, Matrix4, Mesh } from "three";
import { squareCenter } from "../../../shared/field";
import { BOLT_THROWER, CROW_RATTLE, MORTAR_TURRET, SPRINKLER_REACH, TILE_SIZE, TURRET } from "../../../shared/tuning";
import { merge, type Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import type { BuildSpot } from "../controls";
import { createGroundMark } from "./groundMark";
import { MAKE_PARTS } from "./turret";

type Click = BuildSpot["click"];

/** Brighter than the palette, because the final tone curve dims everything, but too dark to bloom. */
const bright = (hex: number, by: number) => new Color(hex).multiplyScalar(by);
const COLORS: Readonly<Record<Click, Color>> = {
  place: bright(PALETTE.cream, 1.2),
  // Nothing that can be built is blue, so the arrow shows on all of it.
  pickUp: new Color(PALETTE.blue).lerp(new Color(PALETTE.cream), 0.2).multiplyScalar(1.7),
  nothing: bright(PALETTE.red, 1.25),
};
/** The sign on the square, so nothing depends on telling colors apart. */
const LOOKS: Readonly<Record<Click, number>> = { place: 0, pickUp: 1, nothing: 2 };
/** How solid the ghost is. Nothing is added where something stands already. */
const GHOST: Readonly<Record<Click, number>> = { place: 0.72, pickUp: 0, nothing: 0.28 };
const GHOST_TINT: Readonly<Record<Click, Color>> = { place: new Color(1, 1, 1), pickUp: new Color(1, 1, 1), nothing: new Color(PALETTE.slate) };
const GRID_REACH = TILE_SIZE * 4.5;
const FOLLOW_RATE = 26;
/** The ghost floats a little and comes down when placed, in meters. */
const HOVER = { height: 0.09, sway: 0.035, rate: 3.2 } as const;

/** How far each make of turret reaches from its post, in meters, and how near it cannot aim: the mortar turret's ring has a hole. */
const REACH: Readonly<Partial<Record<BuildSpot["item"], { readonly outer: number; readonly hole: number }>>> = {
  turret: { outer: TURRET.range, hole: 0 },
  mortarTurret: { outer: MORTAR_TURRET.range, hole: MORTAR_TURRET.nearest },
  boltThrower: { outer: BOLT_THROWER.range, hole: 0 },
  crowRattle: { outer: CROW_RATTLE.range, hole: 0 },
};
/** The ring shown while this is placed. Null for what has no reach. */
export const reachOf = (item: BuildSpot["item"]): { readonly outer: number; readonly hole: number } | null => REACH[item] ?? null;
/** How far from its middle the ring's mark draws, in meters: past the widest ring. */
export const RING_REACH = Math.max(...Object.values(REACH).map(({ outer }) => outer)) + 0.3;

const partsOf = (models: Models) => (name: string, x: number, y: number, z: number) => models.prop(name).clone().applyMatrix4(new Matrix4().makeTranslation(x, y, z));

/** A turret in one piece, standing still. */
export function wholeTurret(models: Models): BufferGeometry {
  const part = partsOf(models);
  return merge([part("TurretBase", 0, 0, 0), part("TurretBody", 0, 0.74, 0), part("TurretGun", 0, 1.1, 0.1), part("TurretHead", 0, 1.42, 0)]);
}

/** Another make in one piece: its one model on the base it shares with the scarecrow. */
export function wholeMake(models: Models, make: keyof typeof MAKE_PARTS): BufferGeometry {
  const part = partsOf(models);
  return merge([part("TurretBase", 0, 0, 0), part(MAKE_PARTS[make], 0, 0.74, 0)]);
}

function ghosts(models: Models): Readonly<Record<BuildSpot["item"], BufferGeometry>> {
  const part = partsOf(models);
  const corner = -TILE_SIZE * 0.41;
  return {
    wall: models.prop("WallWhole"),
    ...{ turret: wholeTurret(models), mortarTurret: wholeMake(models, "mortar"), boltThrower: wholeMake(models, "bolt"), crowRattle: wholeMake(models, "rattle") },
    sprinkler: merge([part("Sprinkler", corner, 0, corner), part("SprinklerHead", corner, 0.98, corner)]),
    thornbush: models.prop("Thornbush_3"),
    glueTrap: merge([models.prop("GlueTray"), models.prop("GlueGoo")]),
    shellWall: models.prop("ShellWall"),
  };
}

/** What a click would do while something to build is in hand: a ghost, the square it goes on, the grid around it, and what it would reach. */
export function createBuildPreview(models: Models) {
  const shapes = ghosts(models);
  const material = Object.assign(toonMaterial(), { transparent: true, opacity: 0 });
  const ghost = new Mesh(shapes.wall, material);
  ghost.visible = false;
  const square = createGroundMark("square", TILE_SIZE, FOLLOW_RATE);
  const grid = createGroundMark("grid", GRID_REACH);
  const range = createGroundMark("range", RING_REACH, FOLLOW_RATE);
  const area = createGroundMark("area", TILE_SIZE * 3, FOLLOW_RATE);
  const group = new Group();
  group.add(ghost, square.mesh, grid.mesh, range.mesh, area.mesh);
  let clock = 0;

  return {
    group,
    update(spot: BuildSpot | null, seconds: number): void {
      clock += seconds;
      const center = spot && squareCenter(spot.square);
      const ease = 1 - Math.exp(-14 * seconds);
      const click = spot?.click ?? "nothing";
      const shape = spot ? shapes[spot.item] : null;
      material.opacity += ((shape ? GHOST[click] : 0) - material.opacity) * ease;
      material.color.lerp(GHOST_TINT[click], ease);
      const isNew = !ghost.visible;
      ghost.visible = material.opacity > 0.02;
      if (spot && center) {
        if (shape && ghost.geometry !== shape) ghost.geometry = shape;
        const glide = isNew ? 1 : 1 - Math.exp(-FOLLOW_RATE * seconds);
        const { position } = ghost;
        position.set(position.x + (center.x - position.x) * glide, HOVER.height + Math.sin(clock * HOVER.rate) * HOVER.sway, position.z + (center.z - position.z) * glide);
      }
      const color = COLORS[click];
      const strength = click === "nothing" ? 0.55 : 1;
      square.update(center && { ...center, size: TILE_SIZE / 2 - 0.03, color, strength: 0.95, look: LOOKS[click] }, seconds);
      grid.update(center && { x: center.x, z: center.z, size: TILE_SIZE, color: COLORS.place, strength: 0.5 }, seconds);
      const reach = spot && click !== "pickUp" ? reachOf(spot.item) : null;
      range.update(center && reach ? { ...center, size: reach.outer, look: reach.hole, color, strength: strength * 0.8 } : null, seconds);
      const watered = (SPRINKLER_REACH + 0.5) * TILE_SIZE;
      area.update(center && spot.item === "sprinkler" && click !== "pickUp" ? { ...center, size: watered, color, strength: strength * 0.8 } : null, seconds);
    },
    reset(): void {
      material.opacity = 0;
      ghost.visible = false;
      for (const mark of [square, grid, range, area]) mark.hide();
    },
  };
}
