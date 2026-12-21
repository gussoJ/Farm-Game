import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { distance, type Farm, type Player } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { COMPOST, KITCHEN, KITCHEN_REACH } from "../../../shared/tuning";
import { SCENES } from "../scene/dressing";
import { BOARD_AT, canReadBoard, fieldWords, forecastWords, SEED_SHELVES, shopWords, staysOpen } from "./board";

const worldWith = (farm: Partial<Farm>, one: Partial<Player> = {}) => testWorld({ farm: { phase: "day", ...farm }, one: { ...BOARD_AT, ...one } });
const selfOf = (world: ReturnType<typeof testWorld>): Player => world.players[0] as Player;

describe("the notice board", () => {
  test("can be read by whoever stands at it, with empty hands, once the day has begun", () => {
    const at = worldWith({});
    const away = worldWith({}, { x: BOARD_AT.x - 4 });
    const morning = worldWith({ phase: "morning" });
    const down = worldWith({}, { hp: 0 });

    expect(canReadBoard(viewOf(at, 0), selfOf(at))).toBe(true);
    expect(canReadBoard(viewOf(away, 0), selfOf(away))).toBe(false);
    expect(canReadBoard(viewOf(morning, 0), selfOf(morning))).toBe(false);
    expect(canReadBoard(viewOf(down, 0), selfOf(down))).toBe(false);
  });

  test("stands where nobody can reach it and a kitchen station at once, so one E does one thing", () => {
    for (const station of [KITCHEN.board, ...KITCHEN.stoves, KITCHEN.crate]) expect(distance(BOARD_AT, station)).toBeGreaterThan(2 * KITCHEN_REACH);
  });

  test("stands where its signpost is drawn", () => {
    expect(SCENES.some((prop) => prop.model === "Signpost" && prop.x === BOARD_AT.x && prop.z === BOARD_AT.z)).toBe(true);
  });

  test("closes when its reader is hit", () => {
    const world = worldWith({}, { hp: 60 });
    const view = viewOf(world, 0);

    expect(staysOpen(view, selfOf(world), 60)).toBe(true);
    expect(staysOpen(view, selfOf(world), 80)).toBe(false);
  });

  test("says when the shop is open", () => {
    expect(shopWords("day")).toBe("Open now, at the crate by the gate. Closed at night");
    expect(shopWords("night")).toBe("Closed for the night. It opens again in the morning");
  });

  test("lists every seed the shop sells, the plants that guard the field after the crops", () => {
    expect(SEED_SHELVES.map(({ label, price }) => `${label} ${price}`)).toEqual([
      "carrot seeds 2", "tomato seeds 4", "pumpkin seeds 10", "marigold seeds 6", "thornbush seeds 5", "puffball seeds 8",
    ]);
  });

  test("keeps the field's notes: compost ready and how the heap makes it, branches in hand, and who likes whom", () => {
    expect(fieldWords({ compost: 2, branches: 1 })).toEqual([
      `2 baskets of compost ready. The heap turns ${COMPOST.byproducts} tops, vines or seeds of one kind into one`,
      "1 branch to mend a wall with",
      "Carrots like tomatoes, tomatoes like marigolds, pumpkins like carrots, mushrooms like pumpkins",
    ]);
    expect(fieldWords({ compost: 1, branches: 0 })[0]).toMatch(/^1 basket of compost ready/);
    expect(fieldWords({ compost: 0, branches: 0 })).toEqual([
      `No compost yet. The heap turns ${COMPOST.byproducts} tops, vines or seeds of one kind into a basket`,
      "Carrots like tomatoes, tomatoes like marigolds, pumpkins like carrots, mushrooms like pumpkins",
    ]);
  });

  test("has no forecast before the dusk line is known", () => {
    expect(forecastWords(null)).toEqual({ text: "The forecast is pinned up at dusk", from: "" });
  });

  test("gives tonight's forecast as the dusk line does", () => {
    const tonight = { kind: "swarm", elite: null, waves: 3, next: 0, from: [], ways: ["west"], warning: false, brings: [] } as const;

    expect(forecastWords(tonight)).toEqual({ text: "A swarm tonight", from: "From the west" });
  });
});
