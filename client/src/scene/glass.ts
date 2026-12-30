import { Box3, Color, DirectionalLight, HemisphereLight, MathUtils, PerspectiveCamera, Scene } from "three";
import type { Look } from "../../../shared/looks";
import { shapeOf, type Tree } from "../../../shared/skills";
import type { Models } from "../art/models";
import { GLASS, MOODS } from "../art/palette";
import { createFarmer, type Farmer, type FarmerState } from "./farmer";

/** The glass is seen through a long lens, in degrees, from this much above the farmer's middle, so a hat shows its crown as it does on the farm. */
const EYE = { angle: 24, above: 0.62 } as const;
/** Free glass over the highest point of a farmer and under the soles, in meters. */
const ROOM = { over: 0.16, under: 0.14 } as const;
/** How quickly the glass steps back for a taller hat, per second. */
const STEP_BACK = 9;
/** The farmer turns this far to either side, in radians, once every so many seconds, so the side of a head is seen too. */
const SWAY = { turn: 0.55, seconds: 9 } as const;
/** Standing still, a mirror shows the front and a little of the side. */
const STILL = 0.32;

const STANDING: Omit<FarmerState, "angle"> = {
  ...{ x: 0, z: 0, tool: "wall", emptyHanded: true, rolling: false, downed: false },
  ...{ carrying: null, chopping: null, helping: null, bigCan: false, weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 } },
};

/** Who stands before the mirror: what they have on, and the skill tree that shapes them. */
interface Mirrored {
  readonly look: Look;
  readonly tree: Tree;
}

/** The farmer one sees in the mirror, in a small scene of its own: lit as by day, whatever the hour on the farm. */
export function createGlass(models: Models) {
  const scene = new Scene();
  scene.background = new Color(GLASS);
  const { day } = MOODS;
  const sun = new DirectionalLight(day.sun, day.sunStrength);
  sun.position.set(-4, 7, 8);
  scene.add(sun, new HemisphereLight(day.fill, day.bounce, day.fillStrength));
  const eye = new PerspectiveCamera(EYE.angle, 1, 1, 20);
  const box = new Box3();
  let farmer: Farmer | null = null;
  let worn = "";
  let clock = 0;
  /** How high the farmer is with everything on and how far it reaches to a side, and half the height the glass shows by now. In meters. */
  let tall = 0;
  let reach = 0;
  let half = 0;

  const stand = (tree: Tree, seconds: number, isCalm: boolean): void => {
    const turn = isCalm ? STILL : Math.sin((clock / SWAY.seconds) * Math.PI * 2) * SWAY.turn;
    farmer?.update({ ...STANDING, angle: Math.PI / 2 - turn, skills: [tree, tree] }, () => eye.position, seconds);
  };

  return {
    scene,
    eye,
    /** `shape` is the glass's width over its height. */
    update({ look: chosen, tree }: Mirrored, shape: number, isCalm: boolean, seconds: number): void {
      clock += seconds;
      const look = models.wearable(chosen);
      const { wide, tall: high } = shapeOf(tree);
      const wearing = String([...look, wide, high]);
      if (wearing !== worn) {
        worn = wearing;
        farmer?.dispose();
        farmer = createFarmer(models.farmerOf(look), () => undefined);
        scene.add(farmer.root);
        stand(tree, 0, isCalm);
        // The body is stretched last of all, after its bones were placed, and would be measured stretched twice.
        farmer.root.updateMatrixWorld(true);
        box.setFromObject(farmer.root, true);
        tall = box.max.y;
        reach = Math.max(-box.min.x, box.max.x);
      }
      stand(tree, seconds, isCalm);
      const wanted = Math.max((tall + ROOM.over + ROOM.under) / 2, reach / shape);
      half = half === 0 || isCalm ? wanted : half + (wanted - half) * (1 - Math.exp(-STEP_BACK * seconds));
      const middle = half - ROOM.under;
      eye.aspect = shape;
      eye.position.set(0, middle + EYE.above, half / Math.tan(MathUtils.degToRad(EYE.angle / 2)));
      eye.lookAt(0, middle, 0);
      eye.updateProjectionMatrix();
    },
  };
}
