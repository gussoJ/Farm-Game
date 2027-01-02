import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { NEW_BOOK } from "../../../shared/book";
import { viewOf } from "../../../shared/snapshot";
import { EMPTY_TREE, type Tree } from "../../../shared/skills";
import { skillsMessage } from "../../../shared/spending";
import { type Farm, NO_OUTFIT, type Outfit, seatFarm, type Slot, type TechId } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { COOK_SECONDS, KITCHEN } from "../../../shared/tuning";
import { fakeSockets, restoreSockets, sockets } from "../testSocket";
import { fakeWindow } from "../testWindow";
import { joinFarm, viewAfter, wouldWork } from "./farmClient";

const atStove = { x: KITCHEN.stoves[0].x, z: KITCHEN.stoves[0].z + 0.9 };
const view = (farm: Partial<Farm>) => viewOf(testWorld({ farm, one: atStove }), 0);

describe("the farm between two messages from the server", () => {
  test("a dish can be taken the moment it is done, not at the next message", () => {
    const almost = view({ stoves: [{ dish: "soup", seconds: COOK_SECONDS - 0.5 }, null] });
    const take = { type: "interact", down: true, tile: null, dish: null } as const;
    const can = (at: typeof almost) => at.players[0] !== undefined && wouldWork(at, at.players[0], take);

    expect(can(almost)).toBe(false);
    expect(can(viewAfter(almost, 0.6))).toBe(true);
  });

  test("the clock and the stoves run on together, and the clock stops at zero", () => {
    const later = viewAfter(view({ secondsLeft: 2, stoves: [{ dish: "soup", seconds: 1 }, null] }), 3);

    expect(later.secondsLeft).toBe(0);
    expect(later.stoves).toEqual([{ dish: "soup", seconds: 4 }, null]);
  });

  test.each([
    ["in the morning", { phase: "morning" } as const, 2],
    ["while a player is missing", {}, 1],
  ])("nothing runs %s", (_when, farm, players) => {
    const before = view({ stoves: [{ dish: "soup", seconds: 1 }, null], ...farm });
    const still = { ...before, players: before.players.slice(0, players) };

    expect(viewAfter(still, 5)).toBe(still);
  });
});

describe("asking the rules as the second seat", () => {
  const kit = (crossbow: number) => ({ weapons: { crossbow, mortar: 0, blunderbuss: 0 }, byproducts: { carrot: 5, tomato: 0, pumpkin: 0, mushroom: 0 }, bigCan: 0, outfit: NO_OUTFIT });
  /** The view as the second player's client holds it: their own kit where the first seat's is. */
  const asSecond = (first: number, second: number) => seatFarm(viewOf(testWorld({ farm: { ...kit(first), second: kit(second) } }), 0), 1);
  const takeUp = { type: "tool", tool: "crossbow" } as const;

  test("taking up a crossbow works with the second seat's own crossbow", () => {
    const own = asSecond(0, 1);
    const me = own.players[1];

    expect(me && wouldWork(own, me, takeUp)).toBe(true);
  });

  test("taking up a crossbow fails when only the first seat has one", () => {
    const own = asSecond(1, 0);
    const me = own.players[1];

    expect(me && wouldWork(own, me, takeUp)).toBe(false);
  });

  test("putting on a belt works with the second seat's own, and not with the partner's", () => {
    const chef = { ...NO_OUTFIT, gear: ["chef" as const] };
    const as = (first: Outfit, second: Outfit) => seatFarm(viewOf(testWorld({ farm: { outfit: first, second: { ...kit(0), outfit: second } } }), 0), 1);
    const wearIt = { type: "wear", gearSlot: "belt", gear: "chef" } as const;
    const [mine, partners] = [as(NO_OUTFIT, chef), as(chef, NO_OUTFIT)];

    expect(mine.players[1] && wouldWork(mine, mine.players[1], wearIt)).toBe(true);
    expect(partners.players[1] && wouldWork(partners, partners.players[1], wearIt)).toBe(false);
  });
});

describe("without a connection", () => {
  beforeEach(fakeSockets);
  afterEach(restoreSockets);

  test("the book comes with the welcome, and a newer one takes its place when the server sends it", () => {
    fakeWindow();
    const read = { ...NEW_BOOK, perfectDodges: 2 };
    const client = joinFarm({ code: "CARROT", identity: { token: "t", name: "Ann" }, create: false, onStatus: () => undefined, signal: new AbortController().signal });
    sockets[0]?.accept();
    sockets[0]?.hear({ type: "welcome", slot: 0, view: view({ book: read }) });
    expect(client.view()?.book).toEqual(read);

    sockets[0]?.hear({ type: "snapshot", tick: 2, events: [{ type: "perfectDodge", slot: 0 }] });
    expect(client.view()?.book).toEqual(read);

    sockets[0]?.hear({ type: "snapshot", tick: 3, slow: { book: { ...read, perfectDodges: 3, nights: 1 } } });
    expect(client.view()?.book).toMatchObject({ perfectDodges: 3, nights: 1 });
  });

  test("a welcome from the game's version before the book gives an empty book, so the morning sign still draws", () => {
    fakeWindow();
    const { book: _, ...old } = view({});
    const client = joinFarm({ code: "CARROT", identity: { token: "t", name: "Ann" }, create: false, onStatus: () => undefined, signal: new AbortController().signal });
    sockets[0]?.accept();

    sockets[0]?.hear({ type: "welcome", slot: 0, view: old as ReturnType<typeof view> });

    expect(client.view()?.book).toEqual(NEW_BOOK);
  });

  // The server goes live a minute before the client, and a tab stays open: either side can be one release ahead.
  describe("the three kinds of turret phase 17 sells", () => {
    const NEW_KINDS = ["mortarTurret", "boltThrower", "crowRattle"] as const;
    const rich = { phase: "morning", day: 30, money: 9999, materials: { slime: 9, feathers: 9, shell: 9 } } as const;
    const enter = (slot: Slot, welcome: ReturnType<typeof view>) => {
      fakeWindow();
      const client = joinFarm({ code: "CARROT", identity: { token: "t", name: "Ann" }, create: false, onStatus: () => undefined, signal: new AbortController().signal });
      sockets[0]?.accept();
      sockets[0]?.hear({ type: "welcome", slot, view: welcome });
      return client;
    };
    const works = (client: ReturnType<typeof enter>, tech: TechId): boolean => {
      const [seen, self] = [client.view(), client.self()];
      return seen !== null && self !== undefined && wouldWork(seen, self, { type: "buyTech", tech });
    };

    test.each([0, 1] as const)("seat %i can buy each of them on today's server", (slot) => {
      const client = enter(slot, view(rich));

      expect(NEW_KINDS.map((tech) => works(client, tech))).toEqual([true, true, true]);
    });

    test.each([0, 1] as const)("seat %i of a server one release behind is offered none, since it would hang up on the order, and still buys what it knows", (slot) => {
      const { mortarTurret: _m, boltThrower: _b, crowRattle: _c, ...older } = view(rich).tech;
      const client = enter(slot, { ...view(rich), tech: older as Farm["tech"] });

      expect(NEW_KINDS.map((tech) => works(client, tech))).toEqual([false, false, false]);
      expect([works(client, "turret"), works(client, "sprinkler"), works(client, "bigCan")]).toEqual([true, true, true]);
      expect(client.view()?.tech).toEqual(older);
    });

    test("once that server is the new one, joining again brings them", () => {
      const { mortarTurret: _m, boltThrower: _b, crowRattle: _c, ...older } = view(rich).tech;
      const client = enter(0, { ...view(rich), tech: older as Farm["tech"] });

      sockets[0]?.hear({ type: "welcome", slot: 0, view: view(rich) });

      expect(NEW_KINDS.map((tech) => works(client, tech))).toEqual([true, true, true]);
    });
  });

  describe("skill trees", () => {
    const ranks = (some: Partial<Tree["ranks"]>): Tree => ({ ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, ...some } });
    const [first, second] = [ranks({ wind: 1 }), ranks({ grit: 2 })];
    const morning = { phase: "morning", day: 4, money: 20, book: { ...NEW_BOOK, nights: 3 }, skills: [first, second] } as const;
    const enter = (slot: Slot, welcome: ReturnType<typeof view>) => {
      fakeWindow();
      const client = joinFarm({ code: "CARROT", identity: { token: "t", name: "Ann" }, create: false, onStatus: () => undefined, signal: new AbortController().signal });
      sockets[0]?.accept();
      sockets[0]?.hear({ type: "welcome", slot, view: welcome });
      sockets[0]?.send.mockClear();
      return client;
    };

    test.each([
      [0, first, second],
      [1, second, first],
    ] as const)("seat %i finds its own tree, its partner's and the farm's points, and a change of either as it comes", (slot, own, partners) => {
      const client = enter(slot, view(morning));
      expect(client.skills()).toEqual({ own, partners, points: 3 });

      sockets[0]?.hear({ type: "snapshot", tick: 2, slow: { skills: [EMPTY_TREE, EMPTY_TREE] } });

      expect(client.skills()).toEqual({ own: EMPTY_TREE, partners: EMPTY_TREE, points: 3 });
    });

    test("a tree the rules allow is sent whole, once, and one they refuse or that changes nothing is not", () => {
      const client = enter(1, view(morning));

      expect(client.spend(ranks({ grit: 3 }))).toBe(true);
      expect(client.spend(ranks({ grit: 4 }))).toBe(false);
      expect(client.spend(second)).toBe(false);
      // Two points back cost 18 on day 4, and the farm has 20.
      expect(client.spend(EMPTY_TREE)).toBe(true);

      expect(sockets[0]?.send.mock.calls.map(([sent]) => JSON.parse(String(sent)) as unknown)).toEqual([skillsMessage(ranks({ grit: 3 })), skillsMessage(EMPTY_TREE)]);
    });

    test("nothing is sent while the connection is lost", () => {
      const client = enter(1, view(morning));
      sockets[0]?.drop(1006);

      expect(client.spend(ranks({ grit: 3 }))).toBe(false);
    });

    test("a server one release behind offers none, is sent none, and the farm still draws with two empty trees", () => {
      const { skills: _, ...old } = view(morning);
      const client = enter(1, old as ReturnType<typeof view>);

      sockets[0]?.hear({ type: "snapshot", tick: 2, events: [{ type: "bought", slot: 0, crop: "carrot", count: 1 }] });

      expect(client.skills()).toBeNull();
      expect(client.spend(ranks({ grit: 1 }))).toBe(false);
      expect(sockets[0]?.send).not.toHaveBeenCalled();
      expect(client.view()?.skills).toEqual([EMPTY_TREE, EMPTY_TREE]);
    });

    test("a server from before phase 8 sends no moles or harvester pests, and the farm still draws and moves on with none", () => {
      const { moles: _moles, harvesters: _harvesters, ...old } = view(morning);
      const client = enter(0, old as ReturnType<typeof view>);

      sockets[0]?.hear({ type: "snapshot", tick: 2, moved: [], aged: 0.05 });

      expect(client.view()).toMatchObject({ moles: [], harvesters: [] });
    });

    test("once that server is the new one, joining again brings the trees", () => {
      const { skills: _, ...old } = view(morning);
      const client = enter(0, old as ReturnType<typeof view>);

      sockets[0]?.hear({ type: "welcome", slot: 0, view: view(morning) });

      expect(client.skills()).toEqual({ own: first, partners: second, points: 3 });
    });
  });

  test("a thornbush sown and a find taken reach the view one at a time", () => {
    fakeWindow();
    const find = { id: 4, kind: "branch", crop: "carrot", x: 1, z: 1 } as const;
    const bush = { id: 9, square: 300, grown: 0, uses: 5 };
    const client = joinFarm({ code: "CARROT", identity: { token: "t", name: "Ann" }, create: false, onStatus: () => undefined, signal: new AbortController().signal });
    sockets[0]?.accept();
    sockets[0]?.hear({ type: "welcome", slot: 0, view: view({ finds: [find] }) });

    sockets[0]?.hear({ type: "snapshot", tick: 2, thorns: [bush], findsGone: [find.id] });

    expect(client.view()).toMatchObject({ thorns: [bush], finds: [] });
  });

  test("the clock and the stoves stop, so nothing seems to burn, and run on after rejoining", () => {
    fakeWindow();
    const farm = view({ secondsLeft: 100, stoves: [{ dish: "soup", seconds: 5 }, null] });
    const client = joinFarm({
      code: "CARROT",
      identity: { token: "t", name: "Ann" },
      create: false,
      onStatus: () => undefined,
      signal: new AbortController().signal,
    });
    sockets[0]?.accept();
    sockets[0]?.hear({ type: "welcome", slot: 0, view: farm });
    vi.advanceTimersByTime(2000);
    expect(client.view()?.stoves[0]?.seconds).toBeCloseTo(7);

    sockets[0]?.drop(1006);
    vi.advanceTimersByTime(60_000);
    expect(client.view()?.stoves[0]?.seconds).toBeCloseTo(7);
    expect(client.view()?.secondsLeft).toBeCloseTo(98);

    sockets.at(-1)?.accept();
    sockets.at(-1)?.hear({ type: "welcome", slot: 0, view: farm });
    vi.advanceTimersByTime(1000);
    expect(client.view()?.stoves[0]?.seconds).toBeCloseTo(6);
  });
});
