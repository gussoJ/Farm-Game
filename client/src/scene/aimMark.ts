import { Color } from "three";
import type { Phase, Player, Point, Slot } from "../../../shared/state";
import { MORTAR } from "../../../shared/tuning";
import { flightDistance } from "../../../shared/weapons";
import { PALETTE } from "../art/palette";
import { createGroundMark } from "./groundMark";

const COLOR = new Color(PALETTE.red).lerp(new Color(PALETTE.carrot), 0.4).multiplyScalar(1.6);

interface Aiming {
  readonly self: Slot;
  readonly phase: Phase;
  readonly focus: Point;
  readonly aim: Point | null;
  readonly aimDistance: number;
  readonly actors: readonly (Pick<Player, "slot" | "angle" | "tool" | "carrying"> & { readonly downed: boolean })[];
  readonly weapons: { readonly mortar: number };
}

/** Where this player's tomato would come down, and how far it would splash. Null without a mortar in hand. */
export function landingSpot({ self, phase, focus, aim, aimDistance, actors, weapons }: Aiming): (Point & { readonly size: number }) | null {
  const me = actors.find(({ slot }) => slot === self);
  const level = MORTAR.levels[weapons.mortar - 1];
  if (!level || me?.tool !== "mortar" || me.downed || me.carrying || phase === "morning") return null;
  // The pointer is ahead of what the server has heard.
  const far = flightDistance("mortar", aim ? Math.hypot(aim.x - focus.x, aim.z - focus.z) : aimDistance);
  return { x: focus.x + Math.cos(me.angle) * far, z: focus.z + Math.sin(me.angle) * far, size: level.splash };
}

/** The ring on the ground that shows where this player's mortar will hit. Nobody else sees it. */
export function createAimMark() {
  const mark = createGroundMark("landing", Math.max(...MORTAR.levels.map(({ splash }) => splash)) + 0.3);
  return {
    mesh: mark.mesh,
    update(aiming: Aiming, seconds: number): void {
      const spot = landingSpot(aiming);
      mark.update(spot && { ...spot, color: COLOR, strength: 0.9 }, seconds);
    },
    reset(): void {
      mark.hide();
    },
  };
}
