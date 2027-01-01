import { Color, DirectionalLight, HemisphereLight, MathUtils, PerspectiveCamera, Scene } from "three";
import type { Look } from "../../../shared/looks";
import { shapeOf, type Tree } from "../../../shared/skills";
import type { Slot } from "../../../shared/state";
import type { Models } from "../art/models";
import { MOODS } from "../art/palette";
import { createFarmer, type Farmer, type FarmerState } from "./farmer";

/** Whose farmer stands for their picture, and the tree that shapes them there. */
export interface Sitter {
  readonly slot: Slot;
  readonly tree: Tree;
}

/** The top of the head of a farmer without skill points, in meters. Measured as it stands: both bodies in any hair and the straw hat are within 5 cm of it, and a tall hat goes on above the mark. */
const HAT = 2.24;
/** Meters from the bottom of the picture to its top, as many tenths of it as the post has notches (ui/skills.css). The tallest farmer fits with nearly anything on the head, and it never changes, so that growing shows. */
const HIGH = 3.5;
/** Meters under the soles. */
const UNDER = 0.13;
/** A long lens, in degrees: from straight ahead, so a height in meters is the same share of the picture everywhere. */
const LENS = 12;
/** The farmer stands this far left of the middle, in meters, clear of the post on the page. */
const ASIDE = 0.14;
/** Turned a little to the side, in radians, to show the front and one shoulder. */
const TURNED = 0.35;
/** The morning sky, as behind the farm. */
const { morning } = MOODS;

const STANDING: Omit<FarmerState, "angle" | "skills"> = {
  ...{ x: 0, z: 0, tool: "wall", emptyHanded: true, rolling: false, downed: false },
  ...{ carrying: null, chopping: null, helping: null, bigCan: false, weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 } },
};

/** How high up the picture the hat of a farmer with this tree reaches, from 0 to 1. */
export const hatAt = (tree: Tree): number => (UNDER + HAT * shapeOf(tree).tall) / HIGH;

/** A farmer standing still in a small scene of their own, always seen from the same distance. */
export function createPortrait(models: Models) {
  const scene = new Scene();
  scene.background = new Color(morning.sky);
  const sun = new DirectionalLight(morning.sun, morning.sunStrength);
  sun.position.set(-4, 7, 8);
  scene.add(sun, new HemisphereLight(morning.fill, morning.bounce, morning.fillStrength));
  const eye = new PerspectiveCamera(LENS, 1, 1, 40);
  eye.position.set(ASIDE, HIGH / 2 - UNDER, HIGH / 2 / Math.tan(MathUtils.degToRad(LENS / 2)));
  const farmers = new Map<Slot, { readonly farmer: Farmer; readonly worn: string }>();

  /** The farmer of a seat in these clothes. Others need another farmer. */
  function farmerIn(slot: Slot, look: Look): Farmer {
    const known = farmers.get(slot);
    const worn = String(look);
    if (known?.worn === worn) return known.farmer;
    known?.farmer.dispose();
    const farmer = createFarmer(models.farmerOf(look), () => undefined);
    farmers.set(slot, { farmer, worn });
    scene.add(farmer.root);
    return farmer;
  }

  return {
    scene,
    eye,
    /** `look` is what the sitter has on, all of it loaded, and `shape` the picture's width over its height. */
    update({ slot, tree }: Sitter, look: Look, shape: number, seconds: number): void {
      const sitting = farmerIn(slot, look);
      for (const { farmer } of farmers.values()) farmer.root.visible = farmer === sitting;
      sitting.update({ ...STANDING, angle: Math.PI / 2 - TURNED, skills: [tree, tree] }, () => eye.position, seconds);
      if (eye.aspect === shape) return;
      eye.aspect = shape;
      eye.updateProjectionMatrix();
    },
  };
}
