import type { Connection } from "partyserver";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  CLOSE_BAD_MESSAGE,
  CLOSE_FARM_FULL,
  CLOSE_IDLE,
  CLOSE_NO_FARM,
  CLOSE_REPLACED,
  type ClientMessage,
  KNOWS,
  type ServerMessage,
} from "../../shared/protocol";
import {
  BOTH_DOWN_CROPS_LOST,
  HEARTBEAT_MS,
  IDLE_LIMIT_MS,
  JOIN_LIMIT_MS,
  LAST_FALL_SECONDS,
  MAX_MESSAGES_PER_SECOND,
  NOTICE_BOARD,
  PLAYER_RADIUS,
  SAVE_EVERY_MS,
  SILENT_LIMIT_MS,
} from "../../shared/tuning";
import { DEFAULT_LOOKS, type Look } from "../../shared/looks";
import { SAVED_IN_M1 } from "../../shared/savedInM1";
import { SAVED_IN_M3 } from "../../shared/savedInM3";
import { SAVED_IN_P1 } from "../../shared/savedInP1";
import { SAVED_IN_P3, SAVED_IN_P3_AT_NIGHT } from "../../shared/savedInP3";
import { SAVED_IN_P4, SAVED_IN_P4_AT_NIGHT } from "../../shared/savedInP4";
import { SAVED_IN_P5, SAVED_IN_P5_AT_NIGHT } from "../../shared/savedInP5";
import { SAVED_IN_P16, SAVED_IN_P16_AT_NIGHT } from "../../shared/savedInP16";
import { SAVED_IN_P17, SAVED_IN_P17_AT_NIGHT } from "../../shared/savedInP17";
import { squareAt, tileCenter } from "../../shared/field";
import { upgradeFarm } from "../../shared/migrate";
import { isInside } from "../../shared/movement";
import { NEW_BOOK } from "../../shared/book";
import { EMPTY_TREE, type Tree } from "../../shared/skills";
import { skillsMessage } from "../../shared/spending";
import { type Farm, newFarm, newPlayer, NO_OUTFIT, type Player, type Structure, type World } from "../../shared/state";
import { solidsOf } from "../../shared/structures";
import { FarmServer } from "./farm";

interface FakeConnection {
  readonly id: string;
  readonly received: ServerMessage[];
  closedWith: number | null;
  send: (message: string) => void;
  close: (code: number) => void;
}

const connections = vi.hoisted(() => new Map<string, FakeConnection>());

// PartyServer only runs inside Cloudflare, so this stands in for the few things the farm uses.
vi.mock("partyserver", () => ({
  Server: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
    getConnection(id: string) {
      return connections.get(id);
    }
  },
}));

const TOKENS = { ann: "a", bob: "b", cat: "c" } as const;
type Who = keyof typeof TOKENS;
const tokenOf = (who: Who) => `0000000${TOKENS[who]}-0000-4000-8000-000000000000`;

let saved: Map<string, unknown>;
let farm: FarmServer;
let nextConnection = 0;

async function boot(switches: Readonly<Record<string, string>> = {}): Promise<FarmServer> {
  const storage = {
    get: (key: string) => Promise.resolve(structuredClone(saved.get(key))),
    put: (key: string, value: unknown) => {
      saved.set(key, structuredClone(value));
      return Promise.resolve();
    },
  };
  const server = new FarmServer({ storage } as never, switches as never);
  await server.onStart();
  return server;
}

function connect(): FakeConnection {
  const id = `connection-${++nextConnection}`;
  const connection: FakeConnection = {
    id,
    received: [],
    closedWith: null,
    send: (message) => connection.received.push(JSON.parse(message) as ServerMessage),
    close: (code) => {
      connection.closedWith = code;
      connections.delete(id);
    },
  };
  connections.set(id, connection);
  farm.onConnect(connection as unknown as Connection);
  return connection;
}

function say(connection: FakeConnection, message: ClientMessage): void {
  farm.onMessage(connection as unknown as Connection, JSON.stringify(message));
}

function join(who: Who, create = true): FakeConnection {
  const connection = connect();
  say(connection, { type: "join", token: tokenOf(who), name: who, create });
  return connection;
}

function leave(connection: FakeConnection): void {
  connections.delete(connection.id);
  farm.onClose(connection as unknown as Connection);
}

/** Lets time pass while the given players keep sending heartbeats. */
function wait(ms: number, heartbeats: readonly FakeConnection[] = []): void {
  for (let passed = 0; passed < ms; passed += HEARTBEAT_MS) {
    for (const connection of heartbeats) say(connection, { type: "ping", t: 0 });
    vi.advanceTimersByTime(HEARTBEAT_MS);
  }
}

function startDay(...players: readonly FakeConnection[]): void {
  for (const player of players) say(player, { type: "ready", ready: true });
  vi.advanceTimersByTime(100);
}

const slotOf = (connection: FakeConnection) => {
  const [first] = connection.received;
  return first?.type === "welcome" ? first.slot : null;
};
const snapshots = (connection: FakeConnection) =>
  connection.received.flatMap((message) => (message.type === "snapshot" ? [message] : []));

beforeEach(async () => {
  vi.useFakeTimers();
  connections.clear();
  saved = new Map();
  farm = await boot();
});
afterEach(() => {
  vi.useRealTimers();
});

test("seats two players, turns away a third, and reuses a freed seat", () => {
  const ann = join("ann");
  const bob = join("bob", false);
  const cat = join("cat", false);

  expect([slotOf(ann), slotOf(bob)]).toEqual([0, 1]);
  expect(cat.closedWith).toBe(CLOSE_FARM_FULL);

  leave(ann);
  expect(snapshots(bob).at(-1)?.playersGone).toEqual([0]);
  expect(slotOf(join("cat", false))).toBe(0);
});

test("a code nobody created is refused, and nothing is saved for it", () => {
  expect(join("ann", false).closedWith).toBe(CLOSE_NO_FARM);
  expect(saved.size).toBe(0);
});

test("the same player joining again takes their seat back at once, where they left off", () => {
  const ann = join("ann");
  const bob = join("bob");
  startDay(ann, bob);
  say(ann, { type: "move", x: 1, z: 0, seq: 1 });
  vi.advanceTimersByTime(500);

  const again = join("ann");

  expect(ann.closedWith).toBe(CLOSE_REPLACED);
  const [welcome] = again.received;
  if (welcome?.type !== "welcome") throw new Error("expected a welcome");
  expect(welcome.slot).toBe(0);
  expect(welcome.view.players.find((player) => player.slot === 0)?.x).toBeGreaterThan(0);
  expect(welcome.view.players).toHaveLength(2);
});

test("dropping out while downed does not heal a player who comes straight back", () => {
  const ann = join("ann");
  join("bob");
  const hurt = farm as unknown as { world: World };
  hurt.world = {
    ...hurt.world,
    farm: { ...hurt.world.farm, phase: "night", secondsLeft: 60 },
    players: hurt.world.players.map((player) => (player.slot === 0 ? { ...player, hp: 0 } : player)),
  };
  leave(ann);

  const [welcome] = join("ann").received;

  if (welcome?.type !== "welcome") throw new Error("expected a welcome");
  expect(welcome.view.players.find((player) => player.slot === 0)?.hp).toBe(0);
});

describe("in the moment after the last player fell", () => {
  /** Both down on a night with a field of crops, the tick after the second fell. */
  function bothFall(): { readonly players: readonly FakeConnection[]; readonly server: { world: World }; readonly crops: (tiles: World["farm"]["tiles"]) => number } {
    const players = [join("ann"), join("bob")];
    const server = farm as unknown as { world: World };
    const tiles = server.world.farm.tiles.map((tile) => ({ ...tile, crop: "carrot" as const, overgrown: false }));
    server.world = { ...server.world, farm: { ...server.world.farm, phase: "night", secondsLeft: 60, slugsToCome: 0, tiles }, players: server.world.players.map((player) => ({ ...player, hp: 0 })) };
    vi.advanceTimersByTime(100);
    return { players, server, crops: (of) => of.filter(({ crop }) => crop).length };
  }

  test("the night goes on for that moment, and then both get the morning", () => {
    const { players, server } = bothFall();
    const [ann] = players;

    expect(server.world.farm.phase).toBe("night");
    vi.advanceTimersByTime(LAST_FALL_SECONDS * 1000 + 100);

    expect(server.world.farm.phase).toBe("morning");
    expect(ann && snapshots(ann).some(({ header }) => header?.phase === "morning")).toBe(true);
  });

  test("leaving, and a server that restarts then, still ends the night at its usual cost, counted in the book", async () => {
    const { players, server, crops } = bothFall();
    const before = crops(server.world.farm.tiles);
    for (const player of players) leave(player);

    farm = await boot();
    join("ann", false);

    const { farm: morning } = (farm as unknown as { world: World }).world;
    expect(morning).toMatchObject({ phase: "morning", day: 2, report: { trampled: BOTH_DOWN_CROPS_LOST }, book: { nights: 1 } });
    expect(crops(morning.tiles)).toBe(before - BOTH_DOWN_CROPS_LOST);
  });

  test("the one who stays gets the morning when the partner leaves", () => {
    const { players, server } = bothFall();
    const [, bob] = players;
    if (bob) leave(bob);

    vi.advanceTimersByTime(LAST_FALL_SECONDS * 1000 + 100);

    expect(server.world.farm).toMatchObject({ phase: "morning", day: 2 });
  });
});

describe("a player who drops out with a dish in hand", () => {
  /** Puts the farm in the middle of a day, with a cooked pie in Ann's hands. */
  function handAnnAPie(): void {
    const inside = farm as unknown as { world: World };
    const withPie = (player: Player): Player =>
      player.slot === 0 ? { ...player, carrying: { dish: "pie", cooked: true } } : player;
    inside.world = { ...inside.world, players: inside.world.players.map(withPie) };
  }
  function annsHands(connection: FakeConnection): unknown {
    const [welcome] = connection.received;
    if (welcome?.type !== "welcome") throw new Error("expected a welcome");
    return welcome.view.players.find((player) => player.slot === 0)?.carrying;
  }

  test("still has it when coming back the same day", () => {
    const players = [join("ann"), join("bob")] as const;
    startDay(...players);
    handAnnAPie();
    leave(players[0]);

    expect(annsHands(join("ann"))).toEqual({ dish: "pie", cooked: true });
  });

  test("comes back with empty hands once that day is over", () => {
    const players = [join("ann"), join("bob")] as const;
    startDay(...players);
    handAnnAPie();
    leave(players[0]);
    const cat = join("cat");
    const inside = farm as unknown as { world: World };
    inside.world = { ...inside.world, farm: { ...inside.world.farm, secondsLeft: 0.01 } };
    wait(200, [players[1], cat]);
    inside.world = { ...inside.world, farm: { ...inside.world.farm, day: 4, phase: "day", secondsLeft: 100 } };
    wait(200, [players[1], cat]);
    leave(cat);

    expect(annsHands(join("ann"))).toBeNull();
  });
});

test("someone whose spot was built on while they were away comes back next to it, not inside the wall", () => {
  const ann = join("ann");
  join("bob");
  leave(ann);
  const inside = farm as unknown as { world: World };
  const square = squareAt(newPlayer(0, "Ann"));
  if (square === null) throw new Error("no square there");
  const wall: Structure = { id: 1, kind: "wall", square, hp: 100, cooldown: 0 };
  inside.world = { ...inside.world, farm: { ...inside.world.farm, structures: [wall] } };

  const [welcome] = join("ann").received;

  if (welcome?.type !== "welcome") throw new Error("expected a welcome");
  const back = welcome.view.players.find((player) => player.slot === 0);
  expect(back && solidsOf({ structures: [wall] }).some((box) => isInside(back, box, PLAYER_RADIUS))).toBe(false);
});

test("only ticks while someone is on the farm", () => {
  const ann = join("ann");
  const bob = join("bob");
  vi.advanceTimersByTime(JOIN_LIMIT_MS);
  expect(vi.getTimerCount()).toBe(1);

  leave(ann);
  expect(vi.getTimerCount()).toBe(1);
  leave(bob);
  expect(vi.getTimerCount()).toBe(0);
});

test("sends snapshots to both players while one moves, and nothing once they stop", () => {
  const ann = join("ann");
  const bob = join("bob");

  // Away from Bob: walking into him would leave them nudging each other apart for a moment after.
  say(ann, { type: "move", x: 0, z: 1, seq: 1 });
  vi.advanceTimersByTime(500);
  // Only what changed is sent, so the new move shows up once and the walking after it in later snapshots.
  expect(snapshots(bob).flatMap((each) => each.players ?? [])).toContainEqual(expect.objectContaining({ slot: 0, moveSeq: 1 }));
  expect(snapshots(bob).at(-1)?.players).toMatchObject([{ slot: 0 }]);

  say(ann, { type: "move", x: 0, z: 0, seq: 2 });
  vi.advanceTimersByTime(100);
  const count = bob.received.length;
  vi.advanceTimersByTime(500);
  expect(bob.received).toHaveLength(count);
});

test("a farm comes back after everyone leaves and the server restarts", async () => {
  const ann = join("ann");
  const bob = join("bob");
  startDay(ann, bob);
  say(ann, { type: "move", x: 0, z: 1, seq: 1 });
  vi.advanceTimersByTime(200);
  say(ann, { type: "use", tool: "seeds", tile: 2, crop: "carrot" });
  leave(ann);
  leave(bob);

  farm = await boot();
  const [welcome] = join("bob", false).received;

  if (welcome?.type !== "welcome") throw new Error("expected a welcome");
  expect(welcome.slot).toBe(1);
  expect(welcome.view.phase).toBe("day");
  expect(welcome.view.tiles[2]?.crop).toBe("carrot");
});

test("whoever sits down is as healthy and rested as their own seat's skills allow", async () => {
  const strong = { ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, grit: 4, wind: 2 } };
  saved.set("save", { farm: { ...newFarm(1), skills: [EMPTY_TREE, strong] }, seats: {} });
  farm = await boot();

  join("ann", false);
  const [welcome] = join("bob", false).received;

  if (welcome?.type !== "welcome") throw new Error("expected a welcome");
  expect(welcome.view.players.map(({ hp, stamina }) => [hp, stamina])).toEqual([[100, 100], [108, 110]]);
});

test("a server that stopped while someone held E to pick comes back with nobody picking", async () => {
  const grip = { slot: 0, holding: true, wait: 0, streak: 2, since: 0.1, queued: 3 } as const;
  saved.set("save", { farm: { ...newFarm(1), phase: "day", secondsLeft: 100, pickers: [grip] }, seats: {} });

  farm = await boot();

  expect((farm as unknown as { world: World }).world.farm.pickers).toEqual([]);
});

test("saves every thirty seconds during play, not every tick", () => {
  const players = [join("ann"), join("bob")];
  startDay(...players);
  const put = vi.spyOn(saved, "set");

  wait(SAVE_EVERY_MS * 2 + HEARTBEAT_MS, players);

  expect(put).toHaveBeenCalledTimes(2);
});

test("a farm saved in milestone 1 opens, keeps its carrots, and is saved in the new form", async () => {
  const before = { farm: SAVED_IN_M1, seats: { 0: tokenOf("ann") } };
  saved.set("save", before);
  farm = await boot();

  const [welcome] = join("ann", false).received;

  if (welcome?.type !== "welcome") throw new Error("expected a welcome");
  // It was saved at night, so it wakes up the next morning.
  expect(welcome.view).toMatchObject({ day: 6, phase: "morning", crops: { carrot: 9 }, seeds: { carrot: 7 } });
  expect(saved.get("save")).toMatchObject({ farm: { version: 10, crops: { carrot: 9 } } });
  // The old save stays, in case the new version of the game has to be taken back.
  expect(saved.get("save-before-version-10")).toEqual(before);
});

test("a farm saved in milestone 3 opens with everything it had, and the old save is kept", async () => {
  const before = { farm: SAVED_IN_M3, seats: { 1: tokenOf("bob") } };
  saved.set("save", before);
  farm = await boot();

  const [welcome] = join("bob", false).received;

  if (welcome?.type !== "welcome") throw new Error("expected a welcome");
  const { day, money, raises, seeds, crops, weapons } = SAVED_IN_M3;
  expect(welcome.slot).toBe(1);
  expect(welcome.view).toMatchObject({ day: day + 1, money, raises, seeds, crops, weapons, slugs: [], crows: [] });
  expect(saved.get("save")).toMatchObject({ farm: { version: 10, money } });
  expect(saved.get("save-before-version-10")).toEqual(before);
});

/** What the live game saves: version 4 with phase 2's blunderbuss and enemies, and one kit for the whole farm. */
const LIVE_V4 = { ...SAVED_IN_P1, weapons: { crossbow: 2, mortar: 1, blunderbuss: 1 }, patches: [], beetles: [], spitters: [], lobs: [] };

test.each([
  ["by day", LIVE_V4],
  ["at night", { ...LIVE_V4, phase: "night", secondsLeft: 30 }],
])("a live version 4 farm saved %s opens as version 10 with both seats armed, and the old save is kept", async (_, live) => {
  const before = { farm: live, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } };
  saved.set("save", before);
  farm = await boot();

  const views = [join("ann", false), join("bob", false)].map(({ received: [welcome] }) => (welcome?.type === "welcome" ? welcome.view : null));

  for (const view of views) expect(view).toMatchObject({ money: live.money, weapons: live.weapons });
  expect(saved.get("save")).toMatchObject({ farm: { version: 10, weapons: live.weapons, second: { weapons: live.weapons } } });
  expect(saved.get("save-before-version-10")).toEqual(before);
});

test.each([
  ["by day", SAVED_IN_P3],
  ["at night", SAVED_IN_P3_AT_NIGHT],
])("a live version 5 farm saved %s opens as version 10 with each seat's own things, no blueprints or gear, and the old save kept", async (_, live) => {
  const before = { farm: live, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } };
  saved.set("save", before);
  farm = await boot();

  const views = [join("ann", false), join("bob", false)].map(({ received: [welcome] }) => (welcome?.type === "welcome" ? welcome.view : null));

  for (const view of views) expect(view).toMatchObject({ phase: live.phase, money: live.money, weapons: live.weapons, second: { weapons: live.second.weapons, outfit: NO_OUTFIT }, outfit: NO_OUTFIT });
  expect(saved.get("save")).toMatchObject({ farm: { version: 10, phase: live.phase, second: { weapons: live.second.weapons, bigCan: live.second.bigCan, outfit: NO_OUTFIT }, outfit: NO_OUTFIT } });
  expect(saved.get("save-before-version-10")).toEqual(before);
});

test.each([
  ["by day", SAVED_IN_P4],
  ["in the middle of a night", SAVED_IN_P4_AT_NIGHT],
])("a live version 6 farm saved %s opens as version 10 with its book begun, and the old save is kept", async (_, live) => {
  const before = { farm: live, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } };
  saved.set("save", before);
  farm = await boot();

  const views = [join("ann", false), join("bob", false)].map(({ received: [welcome] }) => (welcome?.type === "welcome" ? welcome.view : null));

  for (const view of views) expect(view).toMatchObject({ day: live.day, phase: live.phase, money: live.money, land: live.land, materials: live.materials });
  expect(saved.get("save")).toMatchObject({ farm: { version: 10, phase: live.phase, blueprints: live.blueprints, book: { nights: live.day - 1, firsts: { "land.south": live.day } } } });
  expect(saved.get("save-before-version-10")).toEqual(before);
});

test.each([
  ["by day", SAVED_IN_P5],
  ["in the middle of a night", SAVED_IN_P5_AT_NIGHT],
])("a live version 7 farm saved %s opens as version 10 with an empty tree for each seat, and both older saves are kept", async (_, live) => {
  const before = { farm: live, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } };
  const older = { farm: SAVED_IN_P4, seats: before.seats };
  saved.set("save", before);
  saved.set("save-before-version-7", older);
  farm = await boot();

  const views = [join("ann", false), join("bob", false)].map(({ received: [welcome] }) => (welcome?.type === "welcome" ? welcome.view : null));

  for (const view of views) expect(view).toMatchObject({ day: live.day, phase: live.phase, money: live.money, book: live.book, outfit: live.outfit, second: live.second });
  expect(saved.get("save")).toMatchObject({ farm: { version: 10, phase: live.phase, skills: [EMPTY_TREE, EMPTY_TREE], book: live.book } });
  expect(saved.get("save-before-version-10")).toEqual(before);
  expect(saved.get("save-before-version-7")).toEqual(older);
});

test.each([
  ["by day", SAVED_IN_P16],
  ["in the middle of a night", SAVED_IN_P16_AT_NIGHT],
])("a version 8 farm saved %s opens as version 10 with all it built and none of the new turrets, and both older saves are kept", async (_, live) => {
  const before = { farm: live, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } };
  const older = { farm: SAVED_IN_P5, seats: before.seats };
  saved.set("save", before);
  saved.set("save-before-version-8", older);
  farm = await boot();

  const views = [join("ann", false), join("bob", false)].map(({ received: [welcome] }) => (welcome?.type === "welcome" ? welcome.view : null));

  const tech = { ...live.tech, mortarTurret: 0, boltThrower: 0, crowRattle: 0 };
  for (const view of views) expect(view).toMatchObject({ day: live.day, phase: live.phase, money: live.money, walls: live.walls, structures: live.structures, tech });
  expect(saved.get("save")).toMatchObject({ farm: { version: 10, phase: live.phase, walls: live.walls, structures: live.structures, tech } });
  expect(saved.get("save-before-version-10")).toEqual(before);
  expect(saved.get("save-before-version-8")).toEqual(older);
});

test.each([
  ["by day", SAVED_IN_P17],
  ["in the middle of a night", SAVED_IN_P17_AT_NIGHT],
])("a version 9 farm saved %s opens as version 10 with all it had, and both older saves are kept", async (_, live) => {
  const before = { farm: live, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } };
  const older = { farm: SAVED_IN_P16, seats: before.seats };
  saved.set("save", before);
  saved.set("save-before-version-9", older);
  farm = await boot();

  const views = [join("ann", false), join("bob", false)].map(({ received: [welcome] }) => (welcome?.type === "welcome" ? welcome.view : null));

  for (const view of views) expect(view).toMatchObject({ day: live.day, phase: live.phase, money: live.money, structures: live.structures, tech: live.tech });
  expect(saved.get("save")).toMatchObject({ farm: { version: 10, phase: live.phase, tech: live.tech, moles: [], harvesters: [] } });
  expect(saved.get("save-before-version-10")).toEqual(before);
  expect(saved.get("save-before-version-9")).toEqual(older);
});

test("a version 10 farm that opening changes leaves the kept older save as it was", async () => {
  const before = { farm: SAVED_IN_P5, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } };
  const live = upgradeFarm(SAVED_IN_P5);
  // What a later obstacle, or a board that moves, makes of a version 10 farm: a wall where the notice board stands.
  const covered = { ...live, structures: [{ id: 999, kind: "wall", square: squareAt(NOTICE_BOARD) ?? -1, hp: 100, cooldown: 0 }] };
  saved.set("save", { ...before, farm: covered });
  saved.set("save-before-version-10", before);

  farm = await boot();

  expect((farm as unknown as { world: World }).world.farm).toMatchObject({ structures: [], walls: live.walls + 1 });
  expect(saved.get("save-before-version-10")).toEqual(before);
});

test("counts what happens into the book it saves, and tells nobody until the phase changes", async () => {
  saved.set("save", { farm: SAVED_IN_P4, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } });
  farm = await boot();
  const players = [join("ann", false), join("bob", false)];
  const [ann] = players;
  const server = farm as unknown as { world: World };
  // The first tile of the saved farm holds a ripe, good carrot.
  server.world = { ...server.world, players: server.world.players.map((player) => (player.slot === 0 ? { ...player, ...tileCenter(0) } : player)) };

  if (!ann) throw new Error("nobody joined");
  say(ann, { type: "interact", down: true, tile: 0, dish: null });
  vi.advanceTimersByTime(200);
  say(ann, { type: "interact", down: false, tile: null, dish: null });

  expect(server.world.farm.book.picked).toEqual({ carrot: { good: 1 } });
  expect(snapshots(ann).some(({ events }) => events?.some(({ type }) => type === "harvested"))).toBe(true);
  expect(snapshots(ann).filter(({ slow }) => slow)).toEqual([]);

  wait((SAVED_IN_P4.secondsLeft + 1) * 1000, players);

  const told = snapshots(ann).filter(({ slow }) => slow);
  expect(told).toHaveLength(1);
  expect(told[0]).toMatchObject({ header: { phase: "dusk" }, slow: { book: { picked: { carrot: { good: 1 } }, nights: SAVED_IN_P4.day - 1 } } });
  expect(saved.get("save")).toMatchObject({ farm: { phase: "dusk", book: { picked: { carrot: { good: 1 } } } } });
});

test("a night that earned three stars pays one more find and one material as it ends, and says so in the same message", async () => {
  saved.set("save", { farm: SAVED_IN_P4_AT_NIGHT, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } });
  farm = await boot();
  const players = [join("ann", false), join("bob", false)];
  const [ann] = players;
  const server = farm as unknown as { world: World };
  const { farm: night } = server.world;
  const tally = { crops: night.tiles.filter((tile) => tile.crop).length, lost: 0, downs: 0, beaten: { crow: 3 }, byPlayers: 3, skilled: 1 };
  const quiet = { slugs: [], slugsToCome: 0, crows: [], crowsToCome: 0, beetles: [], spitters: [], lobs: [], secondsLeft: 2 };
  server.world = { ...server.world, farm: { ...night, ...quiet, tonight: night.tonight && { ...night.tonight, next: night.tonight.waves.length }, book: { ...night.book, night: tally } } };

  wait(HEARTBEAT_MS, players);

  const { farm: morning } = server.world;
  expect(morning).toMatchObject({ phase: "morning", book: { threeStarNights: 1, lastNight: tally } });
  expect(morning.materials).toEqual({ ...night.materials, feathers: night.materials.feathers + 1 });
  expect(morning.money).toBe(night.money);
  const dawn = ann && snapshots(ann).find(({ header }) => header?.phase === "morning");
  expect(dawn).toMatchObject({ header: { materials: morning.materials }, slow: { book: { lastNight: tally } } });
  // Places are rounded on the wire, so the finds are told apart by their ids.
  expect(dawn?.finds?.map(({ id }) => id)).toEqual(morning.finds.map(({ id }) => id));
  expect(morning.finds.length).toBeGreaterThan(2);
});

test("a player who joins gets the book in the welcome, whenever that is", async () => {
  saved.set("save", { farm: SAVED_IN_P4, seats: { 0: tokenOf("ann") } });
  farm = await boot();

  const [welcome] = join("ann", false).received;

  expect(welcome).toMatchObject({ type: "welcome", view: { book: { nights: SAVED_IN_P4.day - 1, firsts: { "gear.medic": SAVED_IN_P4.day } } } });
});

describe("skill points", () => {
  const grit = (steps: number): Tree => ({ ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, grit: steps } });
  const inside = () => (farm as unknown as { world: World }).world;
  /** A farm on round 10 with this many points for each seat, and both players on it. */
  async function open(points: number, changes: Partial<Farm> = {}): Promise<readonly [FakeConnection, FakeConnection]> {
    saved.set("save", { farm: { ...newFarm(1), day: 10, money: 200, book: { ...NEW_BOOK, threeStarNights: points }, ...changes }, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } });
    farm = await boot();
    return [join("ann", false), join("bob", false)];
  }

  test("are spent on the seat of whoever sent the tree, saved, and there for whoever sits there next", async () => {
    const [ann, bob] = await open(4);

    say(bob, skillsMessage(grit(4)));
    vi.advanceTimersByTime(100);
    leave(ann);
    leave(bob);

    expect(saved.get("save")).toMatchObject({ farm: { money: 200, skills: [EMPTY_TREE, grit(4)] } });
    farm = await boot();
    join("ann", false);
    const [welcome] = join("cat", false).received;
    expect(welcome).toMatchObject({ slot: 1 });
    expect(inside().players.map(({ hp }) => hp)).toEqual([100, 108]);
  });

  test("both players hear of a new tree at once, by itself and in no event, since a client one release older knows neither", async () => {
    const [ann, bob] = await open(4);
    const heardBefore = [ann, bob].map((each) => snapshots(each).length);

    say(ann, skillsMessage(grit(4)));
    vi.advanceTimersByTime(100);

    for (const [index, each] of [ann, bob].entries()) {
      const heard = snapshots(each).slice(heardBefore[index]);
      expect(heard).toHaveLength(1);
      expect(heard[0]).toEqual({ type: "snapshot", tick: expect.any(Number) as number, slow: { skills: [grit(4), EMPTY_TREE] }, players: [{ slot: 0, hp: 108 }] });
    }
    leave(bob);
    expect(join("bob", false).received[0]).toMatchObject({ type: "welcome", view: { skills: [grit(4), EMPTY_TREE] } });
  });

  test("a tree the farm has no points for is refused, and the player stays connected", async () => {
    const [ann] = await open(3);

    say(ann, skillsMessage(grit(4)));
    vi.advanceTimersByTime(100);

    expect(inside().farm.skills).toEqual([EMPTY_TREE, EMPTY_TREE]);
    expect(ann.closedWith).toBeNull();
  });

  test("someone who comes back to a seat that can have less health since then has no more than that", async () => {
    const [ann] = await open(4, { skills: [grit(4), EMPTY_TREE] });
    const hpOfFirst = () => inside().players.find(({ slot }) => slot === 0)?.hp;
    expect(hpOfFirst()).toBe(108);
    leave(ann);
    const cat = join("cat", false);
    say(cat, skillsMessage(EMPTY_TREE));
    vi.advanceTimersByTime(100);
    leave(cat);

    join("ann", false);

    expect(hpOfFirst()).toBe(100);
  });

  const lastSecond: Partial<Farm> = { phase: "night", secondsLeft: 1 };

  test("dawn empties a tree that costs more than the farm has, for free", async () => {
    const players = await open(1, { ...lastSecond, skills: [grit(4), grit(1)] });

    wait(HEARTBEAT_MS, players);

    expect(inside().farm).toMatchObject({ phase: "morning", money: 200, skills: [EMPTY_TREE, grit(1)] });
  });

  test("the night that just ended pays its point before dawn looks", async () => {
    const players = await open(3, { ...lastSecond, skills: [grit(4), EMPTY_TREE] });

    wait(HEARTBEAT_MS, players);

    expect(inside().farm).toMatchObject({ phase: "morning", book: { nights: 1 }, skills: [grit(4), EMPTY_TREE] });
  });
});

describe("looks", () => {
  const SUIT: Look = [0, 7, 7, 7, 4, 3, 1, 9, 0];
  const joinIn = (who: Who, look: unknown): FakeConnection => {
    const connection = connect();
    say(connection, { type: "join", token: tokenOf(who), name: who, create: true, look });
    return connection;
  };
  const looksTold = (connection: FakeConnection) => {
    const [first] = connection.received;
    return first?.type === "welcome" ? first.view.players.map(({ look }) => look) : [];
  };
  const looksSent = (connection: FakeConnection) => snapshots(connection).flatMap(({ players }) => (players ?? []).flatMap(({ look }) => (look ? [look] : [])));

  test("a player joins in the look their browser kept, and both see it", () => {
    const ann = joinIn("ann", SUIT);
    const bob = join("bob");

    expect(looksTold(ann)).toEqual([SUIT]);
    // Bob's client is from before looks and sent none, so he is the blueberry farmer.
    expect(looksTold(bob)).toEqual([SUIT, DEFAULT_LOOKS[1]]);
    expect(looksSent(ann)).toEqual([DEFAULT_LOOKS[1]]);
  });

  test("nobody is refused for a look: what is not in the lists becomes the seat's own", () => {
    const ann = joinIn("ann", "an emperor");
    const bob = joinIn("bob", [0, 99, 7, -1, 4, 3, 1, 0.5]);
    say(ann, { type: "look", look: { crown: true } });
    vi.advanceTimersByTime(100);

    expect([ann.closedWith, bob.closedWith]).toEqual([null, null]);
    expect(looksTold(bob)).toEqual([DEFAULT_LOOKS[0], [0, 0, 7, 0, 4, 3, 1, DEFAULT_LOOKS[1][7], 0]]);
  });

  test("a look changed at the mirror reaches the partner once, at any hour, and the same look again is no news", () => {
    const ann = join("ann");
    const bob = join("bob");

    say(ann, { type: "look", look: SUIT });
    vi.advanceTimersByTime(100);
    say(ann, { type: "look", look: SUIT });
    vi.advanceTimersByTime(100);

    expect(looksSent(bob)).toEqual([SUIT]);
  });

  test("whoever drops out comes back in the look their browser has now", () => {
    leave(joinIn("ann", SUIT));

    expect(looksTold(join("ann"))).toEqual([DEFAULT_LOOKS[0]]);
    expect(looksTold(joinIn("bob", SUIT))).toEqual([DEFAULT_LOOKS[0], SUIT]);
  });

  test("a rare thing is worn by the seat that found it, from a saved farm on, and the partner who sends the same is given none", async () => {
    const fresh = newFarm(1);
    saved.set("save", { farm: { ...fresh, second: { ...fresh.second, found: ["unicornHorn"] } }, seats: { 0: tokenOf("ann"), 1: tokenOf("bob") } });
    farm = await boot();
    const horned: Look = [0, 7, 7, 7, 4, 3, 1, 9, 1];

    joinIn("ann", horned);
    const bob = joinIn("bob", horned);

    expect(looksTold(bob)).toEqual([SUIT, horned]);
    expect(bob.received[0]).toMatchObject({ view: { found: [], second: { found: ["unicornHorn"] } } });
  });

  test("the farm never saves a look", () => {
    leave(joinIn("ann", SUIT));

    expect(JSON.stringify(saved.get("save"))).not.toContain(JSON.stringify(SUIT));
    expect(JSON.stringify(saved.get("save"))).not.toContain('"look"');
  });
});

test("a client from before phase 16 hears of no event and no drop it does not know, and still of all the rest, while its partner hears everything", () => {
  const knowing = (who: Who): FakeConnection => {
    const connection = connect();
    say(connection, { type: "join", token: tokenOf(who), name: who, create: true, knows: KNOWS });
    return connection;
  };
  const [ann, bob] = [knowing("ann"), join("bob")];
  const server = farm as unknown as { world: World };
  const toy = { id: 900, kind: "wobbler", crop: "carrot", x: 30, z: 30 } as const;
  const news: World["events"] = [{ type: "rareDropped", drop: "wobbler", x: 30, z: 30 }, { type: "pinged", slot: 0, kind: "place", id: null, x: 1, z: 1 }];
  server.world = { ...server.world, farm: { ...server.world.farm, finds: [...server.world.farm.finds, toy] }, events: news };

  vi.advanceTimersByTime(100);

  const heard = (connection: FakeConnection) => snapshots(connection).flatMap(({ events }) => events ?? []).map(({ type }) => type);
  const seen = (connection: FakeConnection) => snapshots(connection).flatMap(({ finds }) => finds ?? []).map(({ kind }) => kind);
  expect(heard(ann)).toEqual(["rareDropped", "pinged"]);
  expect(seen(ann)).toEqual(["wobbler"]);
  expect(heard(bob)).toEqual(["pinged"]);
  expect(seen(bob)).toEqual([]);

  leave(bob);
  leave(ann);
  const lying = (connection: FakeConnection) => (connection.received[0]?.type === "welcome" ? connection.received[0].view.finds.map(({ kind }) => kind) : null);
  expect(lying(join("bob", false))).not.toContain("wobbler");
  expect(lying(knowing("ann"))).toContain("wobbler");
});

test("a client one release behind, which knows phase 16 and not 17, still hears of a drop and hears of no clap, while its partner hears both", () => {
  const knowing = (who: Who, knows: number): FakeConnection => {
    const connection = connect();
    say(connection, { type: "join", token: tokenOf(who), name: who, create: true, knows });
    return connection;
  };
  const [ann, bob] = [knowing("ann", KNOWS), knowing("bob", 16)];
  const server = farm as unknown as { world: World };
  const news: World["events"] = [{ type: "rareDropped", drop: "wobbler", x: 30, z: 30 }, { type: "rattled", turret: 7, crow: 9, x: 1, z: 1 }, { type: "boughtTech", slot: 0, tech: "crowRattle" }];
  server.world = { ...server.world, events: news };

  vi.advanceTimersByTime(100);

  const heard = (connection: FakeConnection) => snapshots(connection).flatMap(({ events }) => events ?? []).map(({ type }) => type);
  expect(KNOWS).toBe(17);
  expect(heard(ann)).toEqual(["rareDropped", "rattled", "boughtTech"]);
  expect(heard(bob)).toEqual(["rareDropped"]);
});

test("a ping on the map reaches the partner, while a heartbeat is only answered", () => {
  const ann = join("ann");
  const bob = join("bob");

  say(ann, { type: "ping", t: 5 });
  expect(ann.received.at(-1)).toEqual({ type: "pong", t: 5 });
  say(ann, { type: "ping", x: 1, z: 9 });
  vi.advanceTimersByTime(100);

  const events = snapshots(bob).flatMap((snapshot) => snapshot.events ?? []);
  expect(events).toEqual([{ type: "pinged", slot: 0, kind: "place", id: null, x: 1, z: 9 }]);
});

test("a player who drops out while holding E to pick comes back not picking, and the save holds no grip or waiting pick", () => {
  const ann = join("ann");
  const bob = join("bob");
  const inside = farm as unknown as { world: World };
  const grip = { slot: 0, holding: true, wait: 0.2, streak: 0, since: 0, queued: 7 } as const;
  inside.world = { ...inside.world, farm: { ...inside.world.farm, pickers: [grip] } };

  leave(ann);
  leave(bob);

  expect(inside.world.farm.pickers).toEqual([]);
  expect((saved.get("save") as { farm: World["farm"] }).farm.pickers).toEqual([]);
});

test("a player who drops out in the middle of a roll comes back standing still", () => {
  const ann = join("ann");
  join("bob");
  say(ann, { type: "roll", x: 1, z: 0, seq: 1 });
  vi.advanceTimersByTime(100);
  leave(ann);

  const [welcome] = join("ann").received;

  if (welcome?.type !== "welcome") throw new Error("expected a welcome");
  expect(welcome.view.players.find((player) => player.slot === 0)).toMatchObject({ roll: 0, queued: [], input: { x: 0, z: 0 }, velocity: { x: 0, z: 0 } });
});

test("a save from an unknown version is left alone", async () => {
  saved.set("save", { farm: { version: 99 }, seats: {} });

  await expect(boot()).rejects.toThrow("Unknown save version 99");
  expect(saved.get("save")).toEqual({ farm: { version: 99 }, seats: {} });
});

test("frees the seat of a player who went silent, and keeps the one still there", () => {
  const gone = join("ann");
  const here = join("bob");

  wait(SILENT_LIMIT_MS + HEARTBEAT_MS, [here]);

  expect(gone.closedWith).toBe(CLOSE_IDLE);
  expect(here.closedWith).toBeNull();
});

test("keeps both players when the server itself stalled, since their messages could not be heard meanwhile", () => {
  const ann = join("ann");
  const bob = join("bob");
  startDay(ann, bob);

  vi.setSystemTime(Date.now() + SILENT_LIMIT_MS * 2);
  vi.advanceTimersByTime(100);

  expect([ann.closedWith, bob.closedWith]).toEqual([null, null]);
});

test("disconnects a forgotten tab that only sends heartbeats, so the farm stops running", () => {
  const forgotten = join("ann");

  wait(IDLE_LIMIT_MS - HEARTBEAT_MS, [forgotten]);
  expect(forgotten.closedWith).toBeNull();

  wait(HEARTBEAT_MS * 2, [forgotten]);
  expect(forgotten.closedWith).toBe(CLOSE_IDLE);
  expect(vi.getTimerCount()).toBe(0);
});

test("a connection that never joins is closed", () => {
  const silent = connect();
  vi.advanceTimersByTime(JOIN_LIMIT_MS);

  expect(silent.closedWith).toBe(CLOSE_IDLE);
});

test("acting before joining, or joining twice, is refused", () => {
  const early = connect();
  say(early, { type: "ready", ready: true });
  expect(early.closedWith).toBe(CLOSE_BAD_MESSAGE);

  const ann = join("ann");
  say(ann, { type: "join", token: tokenOf("cat"), name: "cat", create: false });
  expect(ann.closedWith).toBe(CLOSE_BAD_MESSAGE);
});

test("cuts off a connection that floods the server", () => {
  const flooder = join("ann");

  for (let sent = 1; sent < MAX_MESSAGES_PER_SECOND; sent += 1) say(flooder, { type: "ping", t: 0 });
  expect(flooder.closedWith).toBeNull();

  say(flooder, { type: "ping", t: 0 });
  expect(flooder.closedWith).toBe(CLOSE_BAD_MESSAGE);
});

test("the switch for the measured farm starts a new farm at round 21 with that many turrets, 200 walls and 300 thornbushes, and is not the game's own start", async () => {
  const usual = join("ann").received[0];
  saved = new Map();
  farm = await boot({ DEV_TURRETS: "80" });

  const [welcome] = join("bob").received;
  const count = (kind: Structure["kind"]) => (welcome?.type === "welcome" ? welcome.view.structures.filter((each) => each.kind === kind).length : 0);

  expect(welcome?.type === "welcome" && [welcome.view.day, welcome.view.thorns.length]).toEqual([21, 300]);
  expect([count("turret"), count("wall")]).toEqual([80, 200]);
  expect(usual?.type === "welcome" && [usual.view.day, usual.view.structures]).toEqual([1, []]);
});
