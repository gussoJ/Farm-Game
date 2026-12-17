// shortcut: stands in for ENTRANCES from p1-world's shared/world.ts on the old 24 m farm; delete when world.ts is merged.
import type { Point } from "./state";
import { FARM_HALF_SIZE } from "./tuning";

export type EntranceId = "west" | "southWest" | "south" | "gateway" | "east" | "north";

/** Where enemies on the ground come in. */
export const ENTRANCES: Readonly<Record<EntranceId, Point>> = {
  west: { x: -FARM_HALF_SIZE, z: 2 },
  southWest: { x: -10, z: FARM_HALF_SIZE },
  south: { x: 4, z: FARM_HALF_SIZE },
  gateway: { x: FARM_HALF_SIZE, z: -9.6 },
  east: { x: FARM_HALF_SIZE, z: 7 },
  north: { x: -4, z: -FARM_HALF_SIZE },
};
