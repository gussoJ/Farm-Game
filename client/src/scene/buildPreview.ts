import { type BufferGeometry, Color, Group, Matrix4, Mesh } from "three";
import { squareCenter } from "../../../shared/field";
import type { Buildable } from "../../../shared/state";
import { SPRINKLER_REACH, TILE_SIZE, TURRET } from "../../../shared/tuning";
import { merge, type Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import type { BuildSpot } from "../controls";
import { createGroundMark } from "./groundMark";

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

const partsOf = (models: Models) => (name: string, x: number, y: number, z: number) => models.prop(name).clone().applyMatrix4(new Matrix4().makeTranslation(x, y, z));

/** A turret in one piece, standing still. */
export function wholeTurret(models: Models): BufferGeometry {
  const part = partsOf(models);
  return merge([part("TurretBase", 0, 0, 0), part("TurretBody", 0, 0.74, 0), part("TurretGun", 0, 1.1, 0.1), part("TurretHead", 0, 1.42, 0)]);
}

function ghosts(models: Models): Readonly<Record<Buildable, BufferGeometry>> {
  const part = partsOf(models);
  const corner = -TILE_SIZE * 0.41;
  return {
    wall: models.prop("WallWhole"),
    turret: wholeTurret(models),
    sprinkler: merge([part("Sprinkler", corner, 0, corner), part("SprinklerHead", corner, 0.98, corner)]),
    // shortcut: phase 4 kit borrows the wall's look until it has models of its own.
    glueTrap: models.prop("WallWhole"),
    shellWall: models.prop("WallWhole"),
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
  const range = createGroundMark("range", TURRET.range + 0.3, FOLLOW_RATE);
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
      // shortcut: no ghost for a thornbush until p3-models gives it a model; the square shows where it goes.
      const shape = spot && spot.item !== "thornbush" ? shapes[spot.item] : null;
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
      range.update(center && spot.item === "turret" && click !== "pickUp" ? { ...center, size: TURRET.range, color, strength: strength * 0.8 } : null, seconds);
      const reach = (SPRINKLER_REACH + 0.5) * TILE_SIZE;
      area.update(center && spot.item === "sprinkler" && click !== "pickUp" ? { ...center, size: reach, color, strength: strength * 0.8 } : null, seconds);
    },
    reset(): void {
      material.opacity = 0;
      ghost.visible = false;
      for (const mark of [square, grid, range, area]) mark.hide();
    },
  };
}
