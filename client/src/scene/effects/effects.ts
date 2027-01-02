import { type BufferGeometry, Group, IcosahedronGeometry, MeshBasicMaterial, OctahedronGeometry, Vector3 } from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { Point, Pot } from "../../../../shared/state";
import type { Models } from "../../art/models";
import { hash } from "../../art/noise";
import { paint, toonMaterial } from "../../art/toon";
import { createDecals, splat } from "../decals";
import type { Heavy } from "../phase2";
import { createCombatEffects, type Shooter } from "./combat";
import { GLOWING } from "./bursts";
import { createHitStop, createShake } from "./feel";
import { createFlights } from "./flights";
import { createKnackSigns } from "./knacks";
import { createMuzzleFlashes } from "./muzzle";
import { createNumbers } from "./numbers";
import { createParticles } from "./particles";
import { createReactions, overBody, SLUG_MIDDLE, type Surroundings } from "./reactions";
import { createReviveRings, type Downed } from "./rings";

const SOLID_PIECES = 480;
/** Splashes of the mortar that can be seen at once. */
const STAINS = 16;
const GLOWING_PIECES = 160;
const PUFF_PIECES = 80;
/** A thief lands under its stars and its boot mark, so its number comes up next to them. In meters. */
const BESIDE = new Vector3(0.95, 0, 0);
/** Bursts per second off a crop being eaten, and off the board while chopping. */
const NIBBLES = 3;
const CHOPS = 5;

interface Moment {
  readonly seconds: number;
  readonly actors: readonly (Downed & Shooter & { readonly chopping: Pot | null })[];
  /** Slugs and crows. */
  readonly pests: readonly (Point & { readonly eating: boolean })[];
}

interface Options extends Surroundings {
  readonly models: Models;
  readonly enemyAt: (kind: Heavy, id: number) => Point | null;
  /** Where a slug or crow is that was just thrown off its crop, or null for one that is not in the air. */
  readonly aloftAt: (id: number) => Point | null;
  /** Where any pest is drawn, or null once it is gone. */
  readonly pestAt: (id: number) => Point | null;
  readonly canShake: () => boolean;
  readonly canFreeze: () => boolean;
}

/** A rough little lump, so nothing thrown up looks like a ball. */
function lump(): BufferGeometry {
  const geometry = new IcosahedronGeometry(1, 0);
  // Corners that meet must move together, so the size depends on where they are.
  swell(geometry, (x, y, z) => 0.65 + 0.6 * hash(Math.round(x * 9) + Math.round(y * 9) * 7, Math.round(z * 9)));
  geometry.computeVertexNormals();
  return paint(geometry, 0xffffff);
}

/** A soft, bulging bit of cloud. */
function wisp(): BufferGeometry {
  const faceted = new IcosahedronGeometry(1, 2).deleteAttribute("normal").deleteAttribute("uv");
  const geometry = mergeVertices(faceted);
  swell(geometry, (x, y, z) => 0.95 + 0.16 * Math.sin(x * 4 + 1) * Math.sin(y * 5) + 0.12 * Math.sin(z * 4 + x * 2));
  geometry.computeVertexNormals();
  return paint(geometry, 0xffffff);
}

function swell(geometry: BufferGeometry, sizeAt: (x: number, y: number, z: number) => number): void {
  const position = geometry.getAttribute("position");
  for (let index = 0; index < position.count; index += 1) {
    const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
    const size = sizeAt(x, y, z);
    position.setXYZ(index, x * size, y * size, z * size);
  }
}

/** Everything that flies, flashes or shakes when something happens. The rules never hear about any of it. */
export function createEffects({ models, hands, muzzle, turretMuzzle, crowAt, enemyAt, aloftAt, pestAt, ownSpot, canShake, canFreeze }: Options) {
  // Drawn after the farm and left out of the depth buffer, because an outline would swallow pieces this small.
  const loose = { transparent: true, depthWrite: false };
  const solid = createParticles(lump(), Object.assign(toonMaterial(), loose), SOLID_PIECES);
  // Solid and shaded like cartoon clouds, so overlapping puffs make one billow instead of see-through balls. They fade by shrinking.
  const puffs = createParticles(wisp(), toonMaterial(), PUFF_PIECES);
  const glowing = createParticles(new OctahedronGeometry(1, 0), new MeshBasicMaterial(loose), GLOWING_PIECES);
  const numbers = createNumbers((pest) => {
    const at = aloftAt(pest);
    return at && overBody(crowAt(pest) ?? new Vector3(at.x, SLUG_MIDDLE, at.z)).add(BESIDE);
  }, pestAt);
  const flashes = createMuzzleFlashes(muzzle);
  const rings = createReviveRings();
  const stains = createDecals(splat(), STAINS);
  const flights = createFlights(models, hands, (at, quality) => {
    glowing.emit(quality === "normal" ? GLOWING.twinkle : GLOWING.ready, at);
  });
  const shake = createShake(canShake);
  const hitStop = createHitStop(canFreeze);
  const frozen = [solid, puffs, glowing, numbers, flights, stains];
  const group = new Group();
  group.add(stains.mesh, solid.mesh, puffs.mesh, glowing.mesh, numbers.mesh, rings.group, ...flashes.meshes, ...flights.meshes);
  const reactions = createReactions({
    ...{ solid, puffs, glowing, numbers, flashes, flights, stains, shake, hands, muzzle, turretMuzzle, crowAt, ownSpot },
    freeze: () => {
      hitStop.start();
    },
  });

  const hold = (seconds: number): void => {
    hitStop.start(seconds);
  };
  const combat = createCombatEffects({ solid, puffs, glowing, numbers, stains, shake, flashes, muzzle, enemyAt, ownSpot, hold });
  const knacks = createKnackSigns({ solid, puffs, glowing, spent: (slot) => { combat.fired(slot); } });

  return {
    ...reactions,
    combat,
    knacks,
    group,
    /** Moves everything on. Returns how much time the slugs should see, which is none during a hit-stop. */
    update({ seconds, actors, pests }: Moment): number {
      const passed = hitStop.pass(seconds);
      for (const pest of pests) if (pest.eating && Math.random() < NIBBLES * passed) reactions.nibble(pest);
      for (const { chopping } of actors) if (chopping && Math.random() < CHOPS * passed) reactions.chop(chopping.dish);
      rings.update(actors, seconds);
      shake.update(seconds);
      flashes.update(seconds);
      combat.update(seconds, actors);
      for (const part of frozen) part.update(passed);
      return passed;
    },
    /** Wipes every stain off the ground at once, when a farm is left. */
    wipe(): void {
      stains.update(Infinity);
    },
    /** How far to nudge the view, in meters. */
    shake: shake.offset,
  };
}
