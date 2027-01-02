import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { Material, Point, Slot } from "../../../shared/state";
import type { ItemKind, Items } from "./items";

const DROP_ITEMS: Readonly<Record<Material, ItemKind>> = { slime: "DropSlime", feathers: "DropFeathers", shell: "DropShell" };
/** Seconds it pops up and turns in the air, so it is seen and wanted, then seconds it flies to the hands. */
const SHOW = { rise: 0.25, hang: 0.45, fly: 0.4 } as const;
/** How high it pops, in meters, how big it is there, and how many turns a second it spins. */
const LOOK = { up: 1.1, size: 1.9, end: 0.6, spin: 1.6, arc: 0.8 } as const;
const LIFE = SHOW.rise + SHOW.hang + SHOW.fly;
/** Meters between two that fall together. */
const APART = 0.8;

interface Drop {
  readonly item: ItemKind;
  readonly from: Vector3;
  readonly slot: Slot;
  age: number;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Where a drop is `age` seconds after it fell: up from `from`, turning in the air, then over to `to`. */
export function dropSpot(from: Vector3, to: Vector3, age: number, into: Vector3): number {
  const up = Math.min(1, age / SHOW.rise);
  const away = Math.min(1, Math.max(0, (age - SHOW.rise - SHOW.hang) / SHOW.fly));
  const t = smooth(away);
  into.copy(from).lerp(to, t);
  into.y = (from.y + (1 - (1 - up) ** 2) * LOOK.up) * (1 - t) + to.y * t + Math.sin(Math.PI * t) * LOOK.arc;
  return LOOK.size + (LOOK.end - LOOK.size) * t;
}

/** What enemies leave: it jumps up where the enemy fell, turns for a moment, and flies to whoever earned it. */
export function createDrops(hands: (slot: Slot, target: Vector3) => Vector3, onArrive: (at: Vector3, material: Material) => void) {
  let flying: Drop[] = [];
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const euler = new Euler();
  const at = new Vector3();
  const to = new Vector3();
  const size = new Vector3();
  const materialOf = (item: ItemKind): Material => (item === "DropSlime" ? "slime" : item === "DropShell" ? "shell" : "feathers");

  return {
    add(material: Material, where: Point, slot: Slot): void {
      // Side by side with those that fell here in the same moment, or two would look like one.
      const beside = flying.filter(({ from, age }) => age === 0 && Math.hypot(from.x - where.x, from.z - where.z) < APART * 2).length;
      flying = [...flying, { item: DROP_ITEMS[material], from: new Vector3(where.x + beside * APART, 0.3, where.z), slot, age: 0 }];
    },
    update(items: Items, seconds: number): void {
      for (const drop of flying) {
        drop.age += seconds;
        const scale = dropSpot(drop.from, hands(drop.slot, to), Math.min(drop.age, LIFE), at);
        turn.setFromEuler(euler.set(0.3, drop.age * LOOK.spin * Math.PI * 2, 0));
        if (drop.age < LIFE) items.draw(drop.item, matrix.compose(at, turn, size.setScalar(scale)));
        else onArrive(at, materialOf(drop.item));
      }
      flying = flying.filter(({ age }) => age < LIFE);
    },
    reset(): void {
      flying = [];
    },
  };
}
