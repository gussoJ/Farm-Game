import { fullHp, type Structure } from "../../../shared/state";
import { GRID, WALL } from "../../../shared/tuning";

/** How a wall looks: untouched, bitten into, or nearly gone. */
export type WallLook = "WallWhole" | "WallCracked" | "WallBroken";

export function wallLook(hp: number, most: number = WALL.hp): WallLook {
  const share = hp / most;
  return share > 2 / 3 ? "WallWhole" : share > 1 / 3 ? "WallCracked" : "WallBroken";
}

const SHELL_LOOKS = { WallWhole: "ShellWall", WallCracked: "ShellWallCracked", WallBroken: "ShellWallBroken" } as const;
export type ShellLook = (typeof SHELL_LOOKS)[WallLook];

/** A shell wall's own three looks, measured against its own health. */
export const shellLook = (wall: Pick<Structure, "kind" | "shell" | "hp" | "most">): ShellLook => SHELL_LOOKS[wallLook(wall.hp, fullHp(wall))];

/** How any wall looks. */
export const lookOf = (wall: Pick<Structure, "kind" | "shell" | "hp" | "most">): WallLook | ShellLook => (wall.shell ? shellLook(wall) : wallLook(wall.hp, fullHp(wall)));

type Wall = Pick<Structure, "kind" | "square" | "shell">;

/** Two walls side by side. `along` is the way from the first to the second. */
export interface Join {
  readonly from: number;
  readonly to: number;
  readonly along: "x" | "z";
}

/** Every pair of neighboring walls once, so they can be drawn as one. Squares at the right edge have no right neighbor. */
export function wallJoins(structures: readonly Wall[]): readonly Join[] {
  // Shell walls stand alone: the rails and pumpkin between walls are a pumpkin wall's own.
  const walls = new Set(structures.filter(({ kind, shell }) => kind === "wall" && !shell).map(({ square }) => square));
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
