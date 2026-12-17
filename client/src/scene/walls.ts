import type { Structure } from "../../../shared/state";
import { GRID, WALL } from "../../../shared/tuning";

/** How a wall looks: untouched, bitten into, or nearly gone. */
export type WallLook = "WallWhole" | "WallCracked" | "WallBroken";

export function wallLook(hp: number): WallLook {
  const share = hp / WALL.hp;
  return share > 2 / 3 ? "WallWhole" : share > 1 / 3 ? "WallCracked" : "WallBroken";
}

type Wall = Pick<Structure, "kind" | "square">;

/** Two walls side by side. `along` is the way from the first to the second. */
export interface Join {
  readonly from: number;
  readonly to: number;
  readonly along: "x" | "z";
}

/** Every pair of neighboring walls once, so they can be drawn as one. Squares at the right edge have no right neighbor. */
export function wallJoins(structures: readonly Wall[]): readonly Join[] {
  const walls = new Set(structures.filter(({ kind }) => kind === "wall").map(({ square }) => square));
  return [...walls].flatMap((from) => {
    const beside = (from + 1) % GRID.columns !== 0 && walls.has(from + 1);
    return [
      ...(beside ? [{ from, to: from + 1, along: "x" } as const] : []),
      ...(walls.has(from + GRID.columns) ? [{ from, to: from + GRID.columns, along: "z" } as const] : []),
    ];
  });
}

/** A wall on its own or in a row stands along x. In a column it turns, so its posts line up with the rails. */
export function isColumn(square: number, joins: readonly Join[]): boolean {
  const own = joins.filter(({ from, to }) => from === square || to === square);
  return own.length > 0 && own.every(({ along }) => along === "z");
}
