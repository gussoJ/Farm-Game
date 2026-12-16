import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry } from "three";
import type { Slot } from "../../../../shared/state";
import { PLAYER_SLOTS } from "../../../../shared/tuning";
import { PALETTE } from "../../art/palette";

const SEGMENTS = 96;
const RADIUS = { inner: 0.92, outer: 1.1 } as const;
/** Above the furrows of the field, which are the highest ground. */
const HEIGHT = 0.19;

export interface Downed {
  readonly slot: Slot;
  readonly x: number;
  readonly z: number;
  /** Which way they face, in radians. They fall onto their back, away from it. */
  readonly angle: number;
  readonly downed: boolean;
  /** Revive progress from 0 to 1. */
  readonly revive: number;
}

const flat = (inner: number, outer: number, color: Color, opacity: number) => {
  // Starts at the top of the screen and fills clockwise.
  const geometry = new RingGeometry(inner, outer, SEGMENTS, 1, Math.PI / 2, -Math.PI * 2);
  const material = new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: DoubleSide });
  const mesh = new Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;
  return mesh;
};

/** How far behind their feet the middle of someone lying down is, in meters. */
const BODY_MIDDLE = 0.95;

/** A ring around a downed player: red and pulsing while they wait, then filling up as their partner helps. */
export function createReviveRings() {
  const group = new Group();
  const waiting = new Color(PALETTE.red).multiplyScalar(1.3);
  const helped = new Color(PALETTE.mud);
  const rings = PLAYER_SLOTS.map((slot) => {
    const track = flat(RADIUS.inner - 0.04, RADIUS.outer + 0.04, waiting.clone(), 0.6);
    const fill = flat(RADIUS.inner, RADIUS.outer, new Color(PALETTE.gold).multiplyScalar(1.5), 1);
    fill.position.y = 0.01;
    const holder = new Group();
    holder.add(track, fill);
    holder.position.y = HEIGHT;
    holder.visible = false;
    group.add(holder);
    return { slot, holder, track, fill };
  });
  let time = 0;

  return {
    group,
    update(players: readonly Downed[], seconds: number): void {
      time += seconds;
      for (const { slot, holder, track, fill } of rings) {
        const player = players.find((each) => each.slot === slot);
        holder.visible = player?.downed === true;
        if (!player?.downed) continue;
        const { x, z, angle, revive } = player;
        holder.position.set(x - Math.cos(angle) * BODY_MIDDLE, HEIGHT, z - Math.sin(angle) * BODY_MIDDLE);
        fill.geometry.setDrawRange(0, Math.round(Math.min(1, revive) * SEGMENTS) * 6);
        const beingHelped = revive > 0;
        track.material.color.copy(beingHelped ? helped : waiting);
        track.material.opacity = beingHelped ? 0.75 : 0.55 + 0.3 * Math.sin(time * 5);
        track.scale.setScalar(beingHelped ? 1 : 1 + 0.05 * Math.sin(time * 5));
      }
    },
  };
}
