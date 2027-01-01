import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { distance, type Farm, NO_TECH, type Player } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { COMPOST, DAY_SECONDS, KITCHEN, KITCHEN_REACH, OBSTACLES, PLAYER_RADIUS } from "../../../shared/tuning";
import { SOLIDS } from "../scene/layout";
import { NEW_BOOK } from "../../../shared/book";
import { BOARD_AT, bookButtonName, bookHasNews, bookNewsTab, canReadBoard, fieldWords, forecastWords, nextFocus, pricesToday, SEED_SHELVES, shopWords, staysOpen, stillReading, vanWords } from "./board";
import { tipFor } from "./order";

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

  test("lists what the first of a kind also costs, and no longer once the farm has one", () => {
    const mortarOf = (mortarTurret: number) => pricesToday(viewOf(worldWith({ day: 14, tech: { ...NO_TECH, mortarTurret } }), 0)).find(({ tech }) => tech === "mortarTurret");

    expect(mortarOf(0)?.also).toEqual({ material: "slime", count: 3 });
    expect(mortarOf(1)?.also).toBeNull();
  });

  test("stands where nobody can reach it and a kitchen station at once, so one E does one thing", () => {
    for (const station of [KITCHEN.board, ...KITCHEN.stoves, KITCHEN.crate]) expect(distance(BOARD_AT, station)).toBeGreaterThan(2 * KITCHEN_REACH);
  });

  test("stands where the board is drawn, and can be read from the path side of it", () => {
    const post = OBSTACLES.find(({ kind }) => kind === "noticeBoard");
    const reader = worldWith({}, { x: BOARD_AT.x + (post?.halfWidth ?? 0), z: BOARD_AT.z + (post?.halfDepth ?? 0) + PLAYER_RADIUS });

    expect(SOLIDS.some((solid) => solid.model === "NoticeBoard" && solid.x === BOARD_AT.x && solid.z === BOARD_AT.z)).toBe(true);
    expect(canReadBoard(viewOf(reader, 0), selfOf(reader))).toBe(true);
  });

  test("closes when its reader is hit", () => {
    const world = worldWith({}, { hp: 60 });
    const view = viewOf(world, 0);

    expect(staysOpen(view, selfOf(world), 60)).toBe(true);
    expect(staysOpen(view, selfOf(world), 80)).toBe(false);
  });

  test("opened from the morning sign shows the book until the day begins, wherever its reader stands", () => {
    const morning = worldWith({ phase: "morning" }, { x: BOARD_AT.x - 9 });
    const day = worldWith({}, { x: BOARD_AT.x - 9 });

    expect(stillReading("morning", viewOf(morning, 0), selfOf(morning), 100)).toBe("morning");
    expect(stillReading("morning", viewOf(day, 0), selfOf(day), 100)).toBeNull();
  });

  test("opened at its post closes like before: walking away, a hit, or the next morning", () => {
    const at = worldWith({}, { hp: 60 });
    const away = worldWith({}, { x: BOARD_AT.x - 4 });
    const morning = worldWith({ phase: "morning" });

    expect(stillReading("post", viewOf(at, 0), selfOf(at), 60)).toBe("post");
    expect(stillReading("post", viewOf(at, 0), selfOf(at), 80)).toBeNull();
    expect(stillReading("post", viewOf(away, 0), selfOf(away), 100)).toBeNull();
    expect(stillReading("post", viewOf(morning, 0), selfOf(morning), 100)).toBeNull();
    expect(stillReading(null, viewOf(at, 0), selfOf(at), 60)).toBeNull();
  });

  test("keeps Tab going round inside it, and brings a focus from outside back in", () => {
    expect([nextFocus(3, 0, false), nextFocus(3, 2, false), nextFocus(3, 0, true)]).toEqual([1, 0, 2]);
    expect([nextFocus(3, -1, false), nextFocus(3, -1, true)]).toEqual([0, 2]);
  });

  test("says what a dish put in the crate now earns: full pay when the van comes, then its share as it falls", () => {
    const coming = viewOf(worldWith({ secondsLeft: DAY_SECONDS - 60 }), 0);
    const here = viewOf(worldWith({ secondsLeft: 45 }), 0);

    expect(vanWords(coming, DAY_SECONDS - 60)).toBe(`The van comes in 1:30 and pays in full for every dish in the crate. A full order by then earns a tip of ${tipFor(coming)}`);
    expect(vanWords(here, 45)).toBe("Every dish handed over now earns 75% of its price, until the van leaves in 0:45");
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

  const tonight = { kind: "swarm", elite: null, waves: 3, next: 0, from: [], ways: ["west"], warning: false, brings: [] } as const;

  test("has no forecast before the dusk line is known", () => {
    expect(forecastWords({ phase: "dusk", night: null })).toEqual({ text: "The forecast is pinned up at dusk", from: "" });
  });

  test("gives tonight's forecast as the dusk line does", () => {
    expect(forecastWords({ phase: "dusk", night: tonight })).toEqual({ text: "A swarm tonight", from: "From the west" });
    expect(forecastWords({ phase: "night", night: tonight })).toEqual({ text: "A swarm tonight", from: "From the west" });
  });

  test("does not give last night's forecast as tonight's by day", () => {
    expect(forecastWords({ phase: "day", night: { ...tonight, next: 3 } })).toEqual({ text: "The forecast is pinned up at dusk", from: "" });
  });
});

describe("the morning's Book button", () => {
  const news = (book: Partial<Farm["book"]>, day = 5) => bookHasNews({ day, book: { ...NEW_BOOK, ...book } });

  test("has news on the morning after a best fell", () => {
    expect(news({ bests: { van: { value: 300, day: 4, was: 250 } } })).toBe(true);
  });

  test("has news on the morning after something happened for the first time", () => {
    expect(news({ firsts: { "beaten.slug": 1, "beaten.crow": 4 } })).toBe(true);
  });

  test("has none for a first the book has no page for: a tech bought, a weapon made, a wall built, a field bought", () => {
    expect(news({ firsts: { "tech.bigCan": 4, "weapon.crossbow": 4, "built.wall": 4, "land.south": 4 } })).toBe(false);
  });

  test("has news for the land that brings the mushrooms' page", () => {
    expect(news({ firsts: { "land.west": 4 } })).toBe(true);
  });

  test("has news on the morning after a rare thing to wear was first found, on Field and kitchen", () => {
    expect(news({ firsts: { "found.chickenSuit": 4 } })).toBe(true);
    expect(bookNewsTab({ day: 5, book: { ...NEW_BOOK, firsts: { "found.chickenSuit": 4 } } })).toBe("field");
  });

  test("has none when the book only holds older days", () => {
    expect(news({ bests: { van: { value: 300, day: 3, was: 250 } }, firsts: { "beaten.slug": 1 } })).toBe(false);
    expect(news({})).toBe(false);
  });

  test("says in its name that there is news, for whoever cannot see its dot", () => {
    expect(bookButtonName(true)).toBe("Open the farm's book, news inside");
    expect(bookButtonName(false)).toBe("Open the farm's book");
  });

  test("has none for a run of two, which the morning does not announce either", () => {
    expect(news({ bests: { cleanRun: { value: 2, day: 4, was: 1 } } })).toBe(false);
  });
});

describe("the tab the morning's Book button opens the book on", () => {
  const tab = (book: Partial<Farm["book"]>, day = 5) => bookNewsTab({ day, book: { ...NEW_BOOK, ...book } });

  test("is Pests on the morning after a pest was first beaten", () => {
    expect(tab({ firsts: { "beaten.slug": 1, "beaten.beetle": 4 } })).toBe("pests");
    expect(tab({ firsts: { "elite.ironback": 4 } })).toBe("pests");
  });

  test("is Field and kitchen on the morning after a dish, a crop, a blueprint or gear came for the first time", () => {
    expect(tab({ firsts: { "served.stew": 4 } })).toBe("field");
    expect(tab({ firsts: { "land.west": 4 } })).toBe("field");
    expect(tab({ firsts: { "blueprint.twinBolts": 4 } })).toBe("field");
    expect(tab({ firsts: { "gear.light": 4 } })).toBe("field");
  });

  test("is where the newest of yesterday's pages stands", () => {
    expect(tab({ firsts: { "served.stew": 4, "beaten.beetle": 4 } })).toBe("pests");
    expect(tab({ firsts: { "beaten.beetle": 4, "served.stew": 4, "tech.bigCan": 4 } })).toBe("field");
  });

  test("is Farm when a best fell, whatever else is new", () => {
    expect(tab({ bests: { van: { value: 300, day: 4, was: 250 } }, firsts: { "beaten.beetle": 4 } })).toBe("farm");
  });

  test("is none without news: older days, or a first the book has no page for", () => {
    expect(tab({ firsts: { "beaten.slug": 1, "weapon.crossbow": 4 } })).toBeNull();
    expect(tab({})).toBeNull();
  });
});
