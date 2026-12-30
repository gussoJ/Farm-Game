import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 } from "three";
import type { Slot, Weapon } from "../../../../shared/state";
import { PLAYER_SLOTS } from "../../../../shared/tuning";
import { PALETTE } from "../../art/palette";

interface FlashLook {
  readonly spikes: number;
  /** Longest spike in meters, and how much longer the spikes are ahead (1) or across the barrel (-1) than elsewhere. */
  readonly reach: number;
  readonly lean: number;
  readonly hot: Color;
  readonly tip: Color;
  readonly seconds: number;
  /** Size at the first frame; it shrinks to `end` of that. */
  readonly size: number;
  readonly end: number;
  /** Stays where the shot left, instead of riding a barrel that a big kick throws up past the farmer's head. */
  readonly stays?: boolean;
}

/** The weapons that shoot. A swing has a swoosh instead. */
export type Flashing = Exclude<Weapon, "wobbler">;

/** The Seed Shooter spits a small quick star, the crossbow snaps a pale line across its string, the mortar blooms wide and red, the blunderbuss roars a long gold fan. */
const LOOKS: Readonly<Record<Flashing, FlashLook>> = {
  shooter: { spikes: 7, reach: 0.42, lean: 1, hot: new Color(PALETTE.cream).multiplyScalar(1.9), tip: new Color(PALETTE.gold).multiplyScalar(1.5), seconds: 0.08, size: 1.2, end: 0.6 },
  crossbow: { spikes: 4, reach: 0.5, lean: -1, hot: new Color(PALETTE.cream).multiplyScalar(1.8), tip: new Color(PALETTE.cream).multiplyScalar(1.1), seconds: 0.08, size: 1, end: 1.4 },
  mortar: { spikes: 11, reach: 0.55, lean: 0.25, hot: new Color(PALETTE.gold).multiplyScalar(1.8), tip: new Color(PALETTE.red).multiplyScalar(1.4), seconds: 0.16, size: 1.5, end: 0.6, stays: true },
  blunderbuss: { spikes: 13, reach: 0.95, lean: 0.85, hot: new Color(PALETTE.cream).multiplyScalar(2), tip: new Color(PALETTE.carrot).multiplyScalar(1.5), seconds: 0.11, size: 1.4, end: 0.75, stays: true },
};

/** A flat, spiky burst around +x, hot in the middle and colored at the tips. */
function star({ spikes, reach, lean, hot, tip }: FlashLook): BufferGeometry {
  const points: number[] = [];
  const colors: number[] = [];
  const corner = (index: number) => {
    const angle = (index / (spikes * 2)) * Math.PI * 2;
    const facing = lean > 0 ? Math.max(0, Math.cos(angle)) ** 2 : Math.sin(angle) ** 2;
    const long = reach * (1 - Math.abs(lean) + Math.abs(lean) * facing);
    const length = index % 2 === 0 ? Math.max(long, reach * 0.3) : reach * 0.24;
    return [Math.cos(angle) * length, 0, -Math.sin(angle) * length] as const;
  };
  for (let index = 0; index < spikes * 2; index += 1) {
    points.push(0, 0, 0, ...corner(index), ...corner(index + 1));
    colors.push(...hot.toArray(), ...tip.toArray(), ...tip.toArray());
  }
  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(points, 3))
    .setAttribute("color", new Float32BufferAttribute(colors, 3));
}

/** The flash at the end of each player's weapon. It stays on the barrel while the player runs. */
export function createMuzzleFlashes(muzzle: (slot: Slot, target: Vector3) => number) {
  const shapes: Readonly<Record<Flashing, BufferGeometry>> = { shooter: star(LOOKS.shooter), crossbow: star(LOOKS.crossbow), mortar: star(LOOKS.mortar), blunderbuss: star(LOOKS.blunderbuss) };
  const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const flashes = PLAYER_SLOTS.map((slot) => {
    const mesh = new Mesh(shapes.shooter, material);
    mesh.visible = false;
    const weapon: Flashing = "shooter";
    return { slot, mesh, left: 0, weapon, angle: 0 };
  });
  return {
    meshes: flashes.map(({ mesh }) => mesh),
    show(slot: Slot, weapon: Flashing): void {
      const flash = flashes.find((each) => each.slot === slot);
      if (!flash) return;
      // Placed now, before the shot's kick moves the barrel.
      Object.assign(flash, { left: LOOKS[weapon].seconds, weapon, angle: muzzle(slot, flash.mesh.position) });
      flash.mesh.geometry = shapes[weapon];
    },
    update(seconds: number): void {
      for (const flash of flashes) {
        const { mesh, slot, left, weapon } = flash;
        mesh.visible = left > 0;
        if (left <= 0) continue;
        const look = LOOKS[weapon];
        const angle = look.stays === true ? flash.angle : muzzle(slot, mesh.position);
        const share = left / look.seconds;
        // Rolled around the barrel, so no two flashes look the same.
        mesh.rotation.set(Math.random() * 1.2 - 0.6, -angle, 0);
        mesh.scale.setScalar(look.size * (look.end + (1 - look.end) * share));
        flash.left = left - seconds;
      }
    },
  };
}
