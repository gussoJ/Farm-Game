import { describe, expect, test } from "vitest";
import { addPing, FADE_SECONDS, movePings, type Ping, PING_SECONDS } from "./pingList";

const nobody = () => null;
const pinged = (slot: 0 | 1, x: number, id: number | null = null) =>
  ({ type: "pinged", slot, kind: id === null ? "place" : "enemy", id, x, z: 0 }) as const;
const spots = (pings: readonly Ping[]) => pings.map(({ slot, x }) => [slot, x]);

describe("addPing", () => {
  test("replaces the same player's last ping and keeps the partner's", () => {
    const pings = [pinged(0, 1), pinged(1, 2), pinged(0, 3)].reduce<readonly Ping[]>(addPing, []);

    expect(spots(pings)).toEqual([[1, 2], [0, 3]]);
  });
});

describe("movePings", () => {
  test("follows the enemy it was put on", () => {
    const pings = addPing([], pinged(0, 1, 7));

    const moved = movePings(pings, (id) => (id === 7 ? { x: 4, z: 5 } : null), 0.1);

    expect(moved[0]).toMatchObject({ x: 4, z: 5 });
  });

  test("stays where the enemy was last seen, and fades at once when it is gone", () => {
    const [ping] = movePings(addPing([], pinged(0, 1, 7)), nobody, 0.1);

    expect(ping).toMatchObject({ x: 1, age: PING_SECONDS - FADE_SECONDS });
    expect(movePings(ping ? [ping] : [], nobody, FADE_SECONDS)).toEqual([]);
  });

  test("ends after its time", () => {
    const pings = addPing([], pinged(1, 1));

    expect(movePings(pings, nobody, PING_SECONDS - 0.1)).toHaveLength(1);
    expect(movePings(pings, nobody, PING_SECONDS)).toHaveLength(0);
  });
});
