import { type BufferGeometry, Group, IcosahedronGeometry, MeshBasicMaterial, OctahedronGeometry } from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { DishId, Point } from "../../../../shared/state";
import type { Models } from "../../art/models";
import { hash } from "../../art/noise";
import { paint, toonMaterial } from "../../art/toon";
import { GLOWING } from "./bursts";
import { createHitStop, createShake } from "./feel";
import { createFlights } from "./flights";
import { createMuzzleFlashes } from "./muzzle";
import { createNumbers } from "./numbers";
import { createParticles } from "./particles";
import { createReactions, type Surroundings } from "./reactions";
import { createReviveRings, type Downed } from "./rings";

const SOLID_PIECES = 360;
const GLOWING_PIECES = 160;
const PUFF_PIECES = 60;
const PUFF_OPACITY = 0.8;
/** Bursts per second off a crop being eaten, and off the board while chopping. */
const NIBBLES = 3;
const CHOPS = 5;

interface Moment {
  readonly seconds: number;
  readonly actors: readonly (Downed & { readonly chopping: DishId | null })[];
  readonly slugs: readonly (Point & { readonly eating: boolean })[];
}

interface Options extends Surroundings {
  readonly models: Models;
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
export function createEffects({ models, hands, muzzle, canShake, canFreeze }: Options) {
  // Drawn after the farm and left out of the depth buffer, because an outline would swallow pieces this small.
  const loose = { transparent: true, depthWrite: false };
  const solid = createParticles(lump(), Object.assign(toonMaterial(), loose), SOLID_PIECES);
  const puffs = createParticles(wisp(), Object.assign(toonMaterial(), loose, { opacity: PUFF_OPACITY }), PUFF_PIECES);
  const glowing = createParticles(new OctahedronGeometry(1, 0), new MeshBasicMaterial(loose), GLOWING_PIECES);
  const numbers = createNumbers();
  const flashes = createMuzzleFlashes(muzzle);
  const rings = createReviveRings();
  const flights = createFlights(models, hands, (at) => {
    glowing.emit(GLOWING.twinkle, at);
  });
  const shake = createShake(canShake);
  const hitStop = createHitStop(canFreeze);
  const frozen = [solid, puffs, glowing, numbers, flights];
  const group = new Group();
  group.add(solid.mesh, puffs.mesh, glowing.mesh, numbers.mesh, rings.group, ...flashes.meshes, ...flights.meshes);
  const reactions = createReactions({
    ...{ solid, puffs, glowing, numbers, flashes, flights, shake, hands, muzzle },
    freeze: () => {
      hitStop.start();
    },
  });

  return {
    ...reactions,
    group,
    /** Moves everything on. Returns how much time the slugs should see, which is none during a hit-stop. */
    update({ seconds, actors, slugs }: Moment): number {
      const passed = hitStop.pass(seconds);
      for (const slug of slugs) if (slug.eating && Math.random() < NIBBLES * passed) reactions.nibble(slug);
      for (const { chopping } of actors) if (chopping && Math.random() < CHOPS * passed) reactions.chop(chopping);
      rings.update(actors, seconds);
      shake.update(seconds);
      flashes.update(seconds);
      for (const part of frozen) part.update(passed);
      return passed;
    },
    /** How far to nudge the view, in meters. */
    shake: shake.offset,
  };
}
