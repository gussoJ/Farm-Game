import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene } from "three";
import type { Look } from "../../../shared/looks";
import type { Models } from "../art/models";
import { MOODS } from "../art/palette";
import { createFarmer, type Farmer, type FarmerState } from "./farmer";

/** Seen from a little above, so a hat shows its crown as it does on the farm. In meters, for a farmer as tall as today's with a hat on. */
const EYE = { x: 0, y: 1.75, z: 6.4, at: 1.12, angle: 24 } as const;
/** The farmer turns this far to either side, in radians, once every so many seconds, so a pack or a braid is seen too. */
const SWAY = { turn: 0.55, seconds: 9 } as const;
/** Standing still, a mirror shows the front and a little of the side. */
const STILL = 0.32;
/** Clear morning sky, the lightest thing a mirror on a farm could hold. */
const BACKDROP = 0xcfe6e4;

const STANDING: Omit<FarmerState, "angle"> = {
  ...{ x: 0, z: 0, tool: "wall", emptyHanded: true, rolling: false, downed: false },
  ...{ carrying: null, chopping: null, helping: null, bigCan: false, weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 } },
};

/** The farmer one sees in the mirror, in a small scene of its own: lit as by day, whatever the hour on the farm. */
export function createGlass(models: Models) {
  const scene = new Scene();
  scene.background = new Color(BACKDROP);
  const { day } = MOODS;
  const sun = new DirectionalLight(day.sun, day.sunStrength);
  sun.position.set(-4, 7, 8);
  scene.add(sun, new HemisphereLight(day.fill, day.bounce, day.fillStrength));
  const eye = new PerspectiveCamera(EYE.angle, 1, 1, 20);
  eye.position.set(EYE.x, EYE.y, EYE.z);
  eye.lookAt(0, EYE.at, 0);
  let farmer: Farmer | null = null;
  let worn = "";
  let clock = 0;

  return {
    scene,
    eye,
    /** `shape` is the glass's width over its height. */
    update(look: Look, shape: number, isCalm: boolean, seconds: number): void {
      if (String(look) !== worn) {
        worn = String(look);
        farmer?.dispose();
        farmer = createFarmer(models.farmerOf(look), () => undefined);
        scene.add(farmer.root);
      }
      if (eye.aspect !== shape) {
        eye.aspect = shape;
        eye.updateProjectionMatrix();
      }
      clock += seconds;
      const turn = isCalm ? STILL : Math.sin((clock / SWAY.seconds) * Math.PI * 2) * SWAY.turn;
      farmer?.update({ ...STANDING, angle: Math.PI / 2 - turn }, () => eye.position, seconds);
    },
  };
}
