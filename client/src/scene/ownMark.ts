import { Color } from "three";
import { type Look, looksAlike } from "../../../shared/looks";
import { distance, type Point, type Slot } from "../../../shared/state";
import { PALETTE } from "../art/palette";
import { createGroundMark } from "./groundMark";

const COLOR = new Color(PALETTE.cream).multiplyScalar(1.2);
const RADIUS = 0.62;
/** Farmers can walk through each other. This close together it is hard to tell who is who, in meters. */
const CROWDED = 2.2;

interface Company {
  readonly self: Slot;
  readonly actors: readonly (Point & { readonly slot: Slot; readonly look: Look })[];
}

/** Where this player stands, if their partner could be mistaken for them: so close by, or dressed so alike. */
export function ownSpot({ self, actors }: Company): Point | null {
  const me = actors.find(({ slot }) => slot === self);
  return (me && actors.some((each) => each !== me && (distance(each, me) < CROWDED || looksAlike(each.look, me.look))) && me) || null;
}

/** A ring around this player's own feet. Nobody else sees it. */
export function createOwnMark() {
  const mark = createGroundMark("own", RADIUS + 0.15);
  return {
    mesh: mark.mesh,
    update(company: Company, seconds: number): void {
      const spot = ownSpot(company);
      mark.update(spot && { x: spot.x, z: spot.z, size: RADIUS, color: COLOR, strength: 0.85 }, seconds);
    },
    reset(): void {
      mark.hide();
    },
  };
}
