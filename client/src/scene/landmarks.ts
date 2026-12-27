// The barn beyond the north grounds, whose doors slide open when they are bought, and the windmill, whose sails turn from then on.
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import type { Owned } from "../../../shared/world";
import { WINDMILL } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { toonMaterial } from "../art/toon";
import { BARN, eased, MILL_AXLE } from "./layout";
import { withNight, withSeeThrough } from "./seeThrough";

/** The doorway of the barn model, in meters from the barn's middle: its two doors meet at `middle`, each `width` wide. */
const DOORWAY = { middle: -0.05, width: 1.86, height: 2.17 } as const;
/** How far in front of the wall the doors hang, so they slide past it, and how far each slides open, in meters. */
const DOORS = { out: 0.16, slide: 1.95, seconds: 2.4 } as const;
/** The dark inside of the barn, just behind the doorway, in meters. */
const INSIDE = { back: 0.35, color: 0x1c1410 } as const;
/** How fast the sails turn once the mill works, in radians a second, and how many seconds they take to get going. */
const SAILS = { speed: 0.55, spinUp: 4, rest: 0.4 } as const;

export function createLandmarks(models: Models) {
  const material = withNight(withSeeThrough(toonMaterial()));
  const body = new Mesh(models.prop("BarnBody"), material);
  body.position.set(BARN.x, 0, BARN.z);
  const doorway = { x: BARN.x + DOORWAY.middle, z: BARN.front };
  const inside = new Mesh(new PlaneGeometry(DOORWAY.width * 2, DOORWAY.height), new MeshBasicMaterial({ color: INSIDE.color }));
  inside.position.set(doorway.x, DOORWAY.height / 2, doorway.z - INSIDE.back);
  const doors = [-1, 1].map((side) => {
    const door = new Mesh(models.prop("BarnDoor"), material);
    // The model is the right-hand door; the left one is its mirror image.
    door.scale.x = side;
    return { door, side };
  });
  const sails = new Mesh(models.prop("MillSails"), material);
  sails.position.set(WINDMILL.x + MILL_AXLE.x, MILL_AXLE.y, WINDMILL.z + MILL_AXLE.z);
  sails.rotation.z = SAILS.rest;
  for (const each of [body, sails, ...doors.map(({ door }) => door)]) each.castShadow = each.receiveShadow = true;
  const group = new Group().add(body, inside, sails, ...doors.map(({ door }) => door));
  let open = 0;
  let spin = 0;
  let isWorking = false;

  function placeDoors(): void {
    const slid = eased(open) * DOORS.slide;
    for (const { door, side } of doors) door.position.set(doorway.x + side * (DOORWAY.width / 2 + slid), 0, doorway.z + DOORS.out);
  }
  placeDoors();

  return {
    group,
    /** The north grounds are bought or not. `instant` skips the doors sliding and the sails getting going. */
    setLand(land: Owned, instant: boolean): void {
      isWorking = land.north;
      if (!instant) return;
      open = Number(land.north);
      spin = Number(land.north);
      placeDoors();
    },
    update(seconds: number): void {
      const goal = Number(isWorking);
      if (open !== goal) {
        open = Math.min(1, Math.max(0, open + (Math.sign(goal - open) * seconds) / DOORS.seconds));
        placeDoors();
      }
      spin = Math.min(1, Math.max(0, spin + (Math.sign(goal - spin) * seconds) / SAILS.spinUp));
      sails.rotation.z -= eased(spin) * SAILS.speed * seconds;
    },
  };
}
