import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 } from "three";
import type { Slot } from "../../../../shared/state";
import { PLAYER_SLOTS } from "../../../../shared/tuning";
import { PALETTE } from "../../art/palette";

const FLASH_SECONDS = 0.075;
const SPIKES = 9;

/** A flat, spiky burst that is longest toward +x, hot in the middle and orange at the tips. */
function star(): BufferGeometry {
  const points: number[] = [];
  const colors: number[] = [];
  const hot = new Color(PALETTE.cream).multiplyScalar(1.9);
  const tip = new Color(PALETTE.carrot).multiplyScalar(1.3);
  const corner = (index: number) => {
    const angle = (index / (SPIKES * 2)) * Math.PI * 2;
    const ahead = 0.55 + 0.45 * Math.max(0, Math.cos(angle)) ** 2;
    const reach = index % 2 === 0 ? ahead * 0.5 : 0.13;
    return [Math.cos(angle) * reach, 0, -Math.sin(angle) * reach] as const;
  };
  for (let index = 0; index < SPIKES * 2; index += 1) {
    points.push(0, 0, 0, ...corner(index), ...corner(index + 1));
    colors.push(...hot.toArray(), ...tip.toArray(), ...tip.toArray());
  }
  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(points, 3))
    .setAttribute("color", new Float32BufferAttribute(colors, 3));
}

/** The flash at the end of each player's weapon. It stays on the barrel while the player runs. */
export function createMuzzleFlashes(muzzle: (slot: Slot, target: Vector3) => number) {
  const geometry = star();
  const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const flashes = PLAYER_SLOTS.map((slot) => {
    const mesh = new Mesh(geometry, material);
    mesh.visible = false;
    return { slot, mesh, left: 0 };
  });
  return {
    meshes: flashes.map(({ mesh }) => mesh),
    show(slot: Slot): void {
      const flash = flashes.find((each) => each.slot === slot);
      if (flash) flash.left = FLASH_SECONDS;
    },
    update(seconds: number): void {
      for (const flash of flashes) {
        const { mesh, slot, left } = flash;
        mesh.visible = left > 0;
        if (left <= 0) continue;
        const angle = muzzle(slot, mesh.position);
        // Rolled around the barrel, so no two flashes look the same.
        mesh.rotation.set(Math.random() * 1.2 - 0.6, -angle, 0);
        mesh.scale.setScalar(0.7 + 0.6 * (left / FLASH_SECONDS));
        flash.left = left - seconds;
      }
    },
  };
}
