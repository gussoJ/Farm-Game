import { BoxGeometry, Matrix4, Mesh, Quaternion, Vector3 } from "three";
import type { CraftedWeapon, Holder, Recipe, Slot } from "../../../shared/state";
import { WORKBENCH } from "../../../shared/tuning";
import { merge, type Models } from "../art/models";
import { toonMaterial } from "../art/toon";
import { popScale } from "./effects/feel";
import type { Outlined } from "./glow";
import { easeOut } from "./hop";
import type { ItemKind, Items } from "./items";

/** What was made rises from the bench, turns once for everyone to see, and flies into the maker's hands. In seconds and meters. */
const SHOW = { rise: 0.35, hold: 0.6, fly: 0.32, height: 1.05, arc: 0.5, spin: 5.5 } as const;
const SHOW_SECONDS = SHOW.rise + SHOW.hold + SHOW.fly;
const TOP = new Vector3(WORKBENCH.x, 0.95, WORKBENCH.z + 0.1);
const MADE: Readonly<Record<Recipe, { readonly item: ItemKind; readonly scale: number }>> = {
  crossbow: { item: "Crossbow", scale: 1.15 },
  mortar: { item: "Mortar", scale: 1.15 },
  blunderbuss: { item: "Blunderbuss", scale: 1.15 },
  wall: { item: "WallWhole", scale: 0.6 },
};
/** Whether a thing that holds a blueprint is a weapon the bench makes, and so can be shown rising from it. */
export const isBenchWeapon = (holder: Holder): holder is CraftedWeapon => holder in MADE;
const UP = new Vector3(0, 1, 0);
type Triple = readonly [number, number, number];
/** Width, height and depth, and the middle, of the table top, its legs, the wall of tools and the little roof. Solid, without the gaps between the planks. */
const PARTS: readonly (readonly [size: Triple, middle: Triple])[] = [
  [[2.2, 0.13, 1], [0, 0.85, 0.08]],
  [[2.07, 0.82, 0.87], [0, 0.41, 0]],
  [[2.14, 1.86, 0.14], [0, 0.93, -0.45]],
  [[2.3, 0.13, 0.36], [0, 1.9, -0.38]],
];
const solid = () => merge(PARTS.map(([size, middle]) => new BoxGeometry(...size).translate(...middle)));

interface Options {
  readonly hands: (slot: Slot, target: Vector3) => Vector3;
  /** It has reached the maker's hands. */
  readonly onTaken: (at: Vector3) => void;
}

export function createWorkbench(models: Models, { hands, onTaken }: Options) {
  const mesh = new Mesh(models.prop("Workbench"), toonMaterial());
  mesh.position.set(WORKBENCH.x, 0, WORKBENCH.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const outline: Outlined = { geometry: solid(), matrix: new Matrix4().makeTranslation(WORKBENCH.x, 0, WORKBENCH.z) };
  let made: { readonly recipe: Recipe; readonly slot: Slot; age: number } | null = null;
  let thump = 9;
  const at = new Vector3();
  const to = new Vector3();
  const turn = new Quaternion();
  const size = new Vector3();
  const matrix = new Matrix4();

  return {
    mesh,
    outline,
    craft(recipe: Recipe, slot: Slot): void {
      made = { recipe, slot, age: 0 };
      thump = 0;
    },
    update(items: Items, seconds: number): void {
      // The bench jumps under the hammer.
      thump += seconds;
      const { wide, tall } = popScale(0.06 + thump);
      mesh.scale.set(1 + (wide - 1) * 0.16, 1 + (tall - 1) * 0.16, 1 + (wide - 1) * 0.16);
      if (!made) return;
      made.age += seconds;
      const { recipe, slot, age } = made;
      if (age >= SHOW_SECONDS) {
        onTaken(hands(slot, to));
        made = null;
        return;
      }
      const { item, scale } = MADE[recipe];
      const risen = easeOut(Math.min(1, age / SHOW.rise));
      const flown = Math.max(0, (age - SHOW.rise - SHOW.hold) / SHOW.fly) ** 2;
      at.copy(TOP).setY(TOP.y + SHOW.height * risen).lerp(hands(slot, to), flown);
      at.y += Math.sin(Math.PI * flown) * SHOW.arc;
      turn.setFromAxisAngle(UP, age * SHOW.spin);
      items.draw(item, matrix.compose(at, turn, size.setScalar(scale * (0.2 + 0.8 * risen) * (1 - flown * 0.5))));
    },
    reset(): void {
      made = null;
    },
  };
}
