import { Color, Vector3 } from "three";
import { distance, type Point, type Slot } from "../../../../shared/state";
import type { Decals } from "../decals";
import type { Heavy, Phase2Event } from "../phase2";
import { GLOWING, PUFFS, SOLID } from "./bursts";
import type { createShake } from "./feel";
import type { createMuzzleFlashes } from "./muzzle";
import type { createNumbers } from "./numbers";
import type { Particles } from "./particles";
import { felt, SHAKES } from "./shakes";

/** How strongly each thing shakes this player's view, from 0 to 1. The blunderbuss and the slam have shakes of their own in shakes.ts. */
const SHAKE = { finish: 0.9, crash: 0.5 } as const;
/** Meters above the ground: the middle of each, and where numbers start. */
const MIDDLE = { beetle: 0.6, spitter: 0.55, mole: 0.6 } as const;
const ABOVE = 1.2;
/** What flies off each when it is hit, and when it dies. */
const CHIPS = { beetle: SOLID.chipped, spitter: SOLID.spit, mole: SOLID.dirt } as const;
const REMAINS = { beetle: SOLID.shell, spitter: SOLID.slimed, mole: SOLID.heave } as const;
/** A weak point's number is this much bigger again than a gold one. */
const WEAK_SIZE = 1.45;
/** Glints a second out of the barrel while the next shot is doubled after a perfect dodge. */
const GLINTS = 30;
const PERFECT_HOLD = 0.15;
const PUDDLE = { color: new Color(0x7fb34a), size: 1.9, strength: 0.7, life: 3 } as const;
const PUSH = { hit: 1.4, kill: 2.2 } as const;

interface Tools {
  readonly solid: Particles;
  readonly puffs: Particles;
  readonly glowing: Particles;
  readonly numbers: ReturnType<typeof createNumbers>;
  readonly stains: Decals;
  readonly shake: ReturnType<typeof createShake>;
  readonly flashes: ReturnType<typeof createMuzzleFlashes>;
  /** Holds the enemies and effects still for this long on this screen. */
  readonly hold: (seconds: number) => void;
  readonly muzzle: (slot: Slot, target: Vector3) => number;
  /** Where a beetle, a spitter or a mole is drawn. */
  readonly enemyAt: (kind: Heavy, id: number) => Point | null;
  /** Where this player stands, or null before there is one. */
  readonly ownSpot: () => Point | null;
}

/** A player, and whether the doubled shot of a perfect dodge is in their hands. */
export interface Shooter {
  readonly slot: Slot;
  readonly empowered?: boolean;
}

type Struck = Extract<Phase2Event, { type: "struck" }>;
type Felled = Extract<Phase2Event, { type: "felled" }>;

/** What beetles, spitters, the blunderbuss and the new moves look like when they happen. */
export function createCombatEffects({ solid, puffs, glowing, numbers, stains, shake, flashes, hold, muzzle, enemyAt, ownSpot }: Tools) {
  const at = new Vector3();
  const push = new Vector3();
  /** Whose barrel glows. */
  const charged = new Set<Slot>();
  /** Red rings that wait for the held breath to end. */
  let standing: { readonly spotOf: () => Point; readonly wait: number }[] = [];

  const middleOf = (enemy: Heavy, id: number, fallback: Point): Vector3 => {
    const { x, z } = enemyAt(enemy, id) ?? fallback;
    return at.set(x, MIDDLE[enemy], z);
  };
  const toward = (angle: number, speed: number) => push.set(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(speed);

  /** A shot off armor clinks and sparks with no number; one that goes through breaks pieces off it; a weak point gets a big gold number and a rich burst. */
  function struck(event: Struck): void {
    middleOf(event.enemy, event.id, event);
    toward(event.angle, PUSH.hit);
    if (event.armored) {
      glowing.emit(GLOWING.clink, at, push.multiplyScalar(-0.6));
      return;
    }
    // A shoulder in the side shoves and hurts nothing: dust, and no number.
    if (event.damage === 0) {
      puffs.emit(PUFFS.scuff, at, push);
      return;
    }
    solid.emit(event.through ? SOLID.shell : CHIPS[event.enemy], at, push);
    if (event.through) glowing.emit(GLOWING.clink, at);
    glowing.emit(event.weak ? GLOWING.weak : GLOWING.impact, at);
    numbers.add(event.damage, at.setY(ABOVE), event.weak, event.weak ? WEAK_SIZE : 1);
  }

  function felled(event: Felled, own: boolean): void {
    middleOf(event.enemy, event.id, event);
    toward(event.angle, event.finished ? PUSH.kill * 1.6 : PUSH.kill);
    solid.emit(REMAINS[event.enemy], at, push);
    puffs.emit(event.enemy === "spitter" ? PUFFS.burp : PUFFS.thud, at.setY(0.2));
    glowing.emit(GLOWING.bang, at.setY(MIDDLE[event.enemy]));
    if (event.finished) glowing.emit(GLOWING.weak, at);
    if (own && event.finished) shake.add(SHAKE.finish);
  }

  function ground({ x, z }: Point): Vector3 {
    return at.set(x, 0.2, z);
  }

  return {
    react(event: Phase2Event, own: boolean): void {
      switch (event.type) {
        case "struck":
          struck(event);
          return;
        case "felled":
          felled(event, own);
          return;
        case "splashed":
          solid.emit(SOLID.spit, ground(event));
          puffs.emit(PUFFS.burp, at);
          stains.add({ x: event.x, z: event.z, angle: Math.random() * Math.PI * 2, length: PUDDLE.size, width: PUDDLE.size, color: PUDDLE.color, strength: PUDDLE.strength, life: PUDDLE.life });
          return;
        case "slammed":
          puffs.emit(PUFFS.shockwave, ground(event));
          solid.emit(SOLID.dirt, at);
          shake.add(felt(SHAKES.slam, distance(ownSpot() ?? event, event)));
          return;
        case "crashed":
          solid.emit(SOLID.splinters, ground(event));
          puffs.emit(PUFFS.thud, at);
          glowing.emit(GLOWING.stars, at.setY(1.3));
          shake.add(SHAKE.crash);
          return;
        case "surfaced":
          solid.emit(SOLID.heave, ground(event));
          puffs.emit(PUFFS.thud, at);
          shake.add(felt(SHAKES.surfaced, distance(ownSpot() ?? event, event)));
          return;
        case "gnawed":
          solid.emit(SOLID.splinters, ground(event).setY(MIDDLE.mole));
          return;
        case "burrowed":
          solid.emit(SOLID.dirt, ground(event));
          puffs.emit(PUFFS.dust, at);
          return;
        case "ricochet":
          glowing.emit(GLOWING.clink, at.set(event.x, MIDDLE.beetle, event.z));
          return;
        case "perfectDodge":
          if (!own) return;
          hold(PERFECT_HOLD);
          charged.add(event.slot);
          return;
        case "finish":
          return;
      }
    },
    /** A ring of light at a perfect dodge. Everyone sees the ring; only the dodger's screen holds still. */
    halo(spot: Point): void {
      glowing.emit(GLOWING.halo, at.set(spot.x, 0.5, spot.z));
    },
    /** Last stand: the same held breath for whoever still stands, and then the perfect dodge's ring in red, for everyone. `spotOf` is where that farmer is by then, since the blow threw them. */
    stood(spotOf: () => Point, own: boolean): void {
      if (own) hold(PERFECT_HOLD);
      standing.push({ spotOf, wait: PERFECT_HOLD });
    },
    /** The blunderbuss goes off: a cloud of seed dust in a cone, and a big kick for the one who fired. */
    blunderbuss(slot: Slot, own: boolean): void {
      const angle = muzzle(slot, at);
      flashes.show(slot, "blunderbuss");
      charged.delete(slot);
      puffs.emit(PUFFS.seedSmoke, at, toward(angle, 3.2));
      solid.emit(SOLID.seeds, at, toward(angle, 5));
      if (own) shake.add(SHAKES.blunderbuss);
    },
    /** A pumpkin pulp patch lands. */
    pulp(spot: Point): void {
      solid.emit(SOLID.pulp, ground(spot));
    },
    /** The glow is used up by the next shot. */
    fired(slot: Slot): void {
      charged.delete(slot);
    },
    /** `actors` say who still has the doubled shot: Steady keeps it longer, and Flow spends it on a dodge. */
    update(seconds: number, actors: readonly Shooter[]): void {
      standing = standing.flatMap(({ spotOf, wait }) => {
        if (wait > seconds) return [{ spotOf, wait: wait - seconds }];
        const { x, z } = spotOf();
        glowing.emit(GLOWING.stood, at.set(x, 0.5, z));
        return [];
      });
      for (const slot of charged) {
        if (!actors.some((each) => each.slot === slot && each.empowered)) {
          charged.delete(slot);
          continue;
        }
        if (Math.random() > GLINTS * seconds) continue;
        muzzle(slot, at);
        glowing.emit(GLOWING.charged, at);
      }
    },
  };
}
