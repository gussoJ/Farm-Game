import { type Connection, Server, type WSMessage } from "partyserver";
import { applyAction } from "../../shared/actions";
import { vanArrives } from "../../shared/economy";
import { forgetPicker } from "../../shared/harvest";
import { dawnAfterFall } from "../../shared/lastFall";
import { cleanLook } from "../../shared/looks";
import { forOlder } from "../../shared/older";
import { noteSeen } from "../../shared/past";
import { upgradeFarm } from "../../shared/migrate";
import {
  CLOSE_BAD_MESSAGE,
  CLOSE_FARM_FULL,
  CLOSE_IDLE,
  CLOSE_NO_FARM,
  CLOSE_REPLACED,
  type ClientMessage,
  encode,
  parseClientMessage,
} from "../../shared/protocol";
import { stepWorld } from "../../shared/simulation";
import { diff, viewOf } from "../../shared/snapshot";
import { emptyUnpaid } from "../../shared/spending";
import { countTick } from "../../shared/stars";
import { bodyOfSeat, type Farm, newFarm, newPlayer, type Phase, type Player, seatFarm, type Slot, type World } from "../../shared/state";
import { freeSpot } from "../../shared/structures";
import {
  DAY_SECONDS,
  IDLE_LIMIT_MS,
  JOIN_LIMIT_MS,
  MAX_MESSAGES_PER_SECOND,
  SAVE_EVERY_MS,
  SILENT_LIMIT_MS,
  TICK_HZ,
} from "../../shared/tuning";
import { fortified, gearedFor, sureDrop, withFinds, withPoints, withPurse, withToys } from "./dev";
import { pickSeat, type Seats } from "./seats";

export interface Env extends Cloudflare.Env {
  readonly Farm: DurableObjectNamespace<FarmServer>;
  /** Local testing only: how many times faster day and dusk, or the night, pass. Never set on the live server. */
  readonly DEV_DAY_SPEED?: string;
  readonly DEV_NIGHT_SPEED?: string;
  /** Local testing only: how many times faster dusk passes. Left out, dusk goes at DEV_DAY_SPEED. */
  readonly DEV_DUSK_SPEED?: string;
  /** Local testing only: new farms start on this day, with the gear of an average pair (see dev.ts), and from this seed. */
  readonly DEV_START_DAY?: string;
  readonly DEV_SEED?: string;
  /** Local testing only: new farms are the measured farm of round 21 with this many scarecrow turrets, 200 walls and 300 thornbushes (see dev.ts), whatever DEV_START_DAY says. */
  readonly DEV_TURRETS?: string;
  /** Local testing only: with DEV_TURRETS, the turrets are the four makes in turn. */
  readonly DEV_MAKES?: string;
  /** Local testing only: new farms start with this much money and ten of everything pests leave, to try what the shop sells. */
  readonly DEV_PURSE?: string;
  /** Local testing only: every pest that dies leaves the Pink Wobbler while none lies there, and new farms start with it at this level for both. 0 for none. */
  readonly DEV_DROP?: string;
  /** Local testing only: on new farms the first player alone starts with the Pink Wobbler at this level. */
  readonly DEV_TOY?: string;
  /** Local testing only: the book of new farms proves at least this many skill points. */
  readonly DEV_POINTS?: string;
  /** Local testing only: every pest that dies leaves a crate with something to wear while none lies there, and on new farms both have found these: ids with commas between, "all", or nothing. */
  readonly DEV_WEAR?: string;
}

interface Save {
  /** Written as the current version, but may be read back as an older one. */
  readonly farm: unknown;
  readonly seats: Seats;
}

/** One open connection. `slot` is null until it has joined. */
interface Session {
  readonly slot: Slot | null;
  readonly token: string;
  /** When the last message of any kind arrived. */
  readonly heardAt: number;
  /** When the player last did something. Heartbeats do not count. */
  readonly activeAt: number;
  /** Messages received during the clock second of `heardAt`. */
  readonly messagesThisSecond: number;
  /** The newest phase whose events and drops the client said in joining it can take; 0 from one before phase 16. It breaks on later ones. */
  readonly knows: number;
}

const SAVE_KEY = "save";
/** Ticks played at once at most to catch up after a stall; beyond that the clock starts over. */
const MOST_CATCH_UP = 5;
/** A tick loop this many milliseconds late means the server itself stood still. */
const STALL_MS = 1000;

/** One farm, shared by two players. The server owns all game state. */
export class FarmServer extends Server<Env> {
  /** Keyed by connection id, which is never sent to the other player. */
  private readonly sessions = new Map<string, Session>();
  /** Null until someone creates this farm. */
  private world: World | null = null;
  private seats: Seats = {};
  /** Players who dropped out during this phase, so reconnecting does not heal them or empty their hands. Not saved. */
  private readonly away = new Map<string, Player>();
  private tickCount = 0;
  /** The last world players were told about. */
  private published: World | null = null;
  private savedAt = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  /** When tick 0 would have been, had every tick come on time. */
  private clockFrom: number | undefined;
  /** When the tick loop last ran. */
  private loopAt: number | undefined;

  override async onStart(): Promise<void> {
    const save = await this.ctx.storage.get<Save>(SAVE_KEY);
    if (!save) return;
    const farm = upgradeFarm(save.farm);
    // Keeps the old save, so the game can go back to its previous version without losing farms. Only when the version rose: a farm of this version that opening changed would take the old save's place.
    if ((save.farm as { readonly version?: unknown }).version !== farm.version) await this.ctx.storage.put(`save-before-version-${farm.version}`, save);
    // Nobody is here to hold E after a restart, so a grip saved mid-pick must not pick by itself.
    this.world = { farm: { ...farm, pickers: [] }, players: [], shots: [], events: [] };
    this.seats = save.seats;
  }

  override onConnect(connection: Connection): void {
    const now = Date.now();
    this.sessions.set(connection.id, { slot: null, token: "", heardAt: now, activeAt: now, messagesThisSecond: 0, knows: 0 });
    setTimeout(() => {
      if (this.sessions.get(connection.id)?.slot === null) this.drop(connection.id, CLOSE_IDLE, "Did not join");
    }, JOIN_LIMIT_MS);
  }

  override onMessage(connection: Connection, raw: WSMessage): void {
    const { id } = connection;
    const before = this.sessions.get(id);
    if (!before) return;
    const now = Date.now();
    const session = { ...before, heardAt: now, messagesThisSecond: countMessage(before, now) };
    this.sessions.set(id, session);
    if (session.messagesThisSecond > MAX_MESSAGES_PER_SECOND) {
      this.drop(id, CLOSE_BAD_MESSAGE, "Too many messages");
      return;
    }
    const message = parseClientMessage(raw);
    // The first message must be a join, and there is only one.
    if (!message || (message.type === "join") !== (session.slot === null)) {
      this.drop(id, CLOSE_BAD_MESSAGE, "Message not understood");
      return;
    }
    if (message.type === "join") {
      this.join(connection, message);
    } else if (message.type === "ping" && "t" in message) {
      connection.send(encode({ type: "pong", t: message.t }));
    } else if (session.slot !== null && this.world) {
      this.sessions.set(id, { ...session, activeAt: now });
      const seen = "seen" in message ? message.seen : undefined;
      // The message is applied in the next step, so that is when the player acted.
      this.world = applyAction(noteSeen(this.world, session.slot, seen, this.tickCount + 1), session.slot, message);
    }
  }

  override onClose(connection: Connection): void {
    this.remove(connection.id);
  }

  override onError(connection: Connection, error: unknown): void {
    console.error("Connection error", error);
    this.remove(connection.id);
  }

  private join(connection: Connection, { token, name, create, look, knows = 0 }: Extract<ClientMessage, { type: "join" }>): void {
    if (!this.world && !create) {
      this.drop(connection.id, CLOSE_NO_FARM, "No farm has this code");
      return;
    }
    const seated = [...this.sessions].flatMap(([id, { slot, token: holder }]) => (slot === null ? [] : [{ id, slot, holder }]));
    const slot = pickSeat(token, this.seats, new Map(seated.map((each) => [each.slot, each.holder])));
    if (slot === null) {
      this.drop(connection.id, CLOSE_FARM_FULL, "This farm already has two players");
      return;
    }
    const previous = seated.find((each) => each.slot === slot);
    if (previous) this.drop(previous.id, CLOSE_REPLACED, "Joined from somewhere else");

    const world = this.world ?? { farm: this.newDevFarm(), players: [], shots: [], events: [] };
    // The tree is the seat's, and the seat may have changed hands or trees since this player was here.
    const full = bodyOfSeat(world.farm, slot);
    const known = this.away.get(token) ?? newPlayer(slot, name, full);
    const { x, z } = freeSpot(world.farm, known, world.players.filter((each) => each.slot !== slot));
    const opened = { firsts: world.farm.book.firsts, found: seatFarm(world.farm, slot).found };
    const fit = { hp: Math.min(known.hp, full.hp), stamina: Math.min(known.stamina, full.stamina) };
    const player: Player = { ...known, ...fit, x, z, slot, name, look: cleanLook(look, slot, opened) };
    this.away.delete(token);
    // Publish what is pending first, so the newcomer's full copy and everyone's differences line up.
    this.world = world;
    this.change({ ...world, players: [...world.players, player] });

    const now = Date.now();
    this.sessions.set(connection.id, { slot, token, heardAt: now, activeAt: now, messagesThisSecond: 1, knows });
    this.seats = { ...this.seats, [slot]: token };
    connection.send(encode({ type: "welcome", slot, view: forOlder(viewOf(this.world, this.tickCount), knows) }));
    this.save();
    this.clockFrom ??= Date.now() - this.tickCount * (1000 / TICK_HZ);
    this.loopAt ??= Date.now();
    this.timer ??= setInterval(() => {
      this.excuseStall();
      // Timers run late on a busy machine; catching up keeps the game's clock on the players' clocks.
      const due = Math.floor((Date.now() - (this.clockFrom ?? 0)) / (1000 / TICK_HZ)) - this.tickCount;
      for (let tick = 0; tick < Math.min(due, MOST_CATCH_UP); tick += 1) this.tick();
      if (due > MOST_CATCH_UP) this.clockFrom = Date.now() - this.tickCount * (1000 / TICK_HZ);
    }, 1000 / TICK_HZ);
  }

  /** While the server itself stood still it could not hear anyone, so that time does not count as their silence. */
  private excuseStall(): void {
    const now = Date.now();
    const late = now - (this.loopAt ?? now) - 1000 / TICK_HZ;
    this.loopAt = now;
    if (late < STALL_MS) return;
    for (const [id, session] of this.sessions) this.sessions.set(id, { ...session, heardAt: session.heardAt + late, activeAt: session.activeAt + late });
  }

  private tick(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (now - session.heardAt > SILENT_LIMIT_MS || now - session.activeAt > IDLE_LIMIT_MS) {
        this.drop(id, CLOSE_IDLE, "Away for too long");
      }
    }
    if (!this.world) return;
    this.tickCount += 1;
    const phase = this.world.farm.phase;
    const stepped = stepWorld(this.world, 1 / TICK_HZ);
    const armed = this.env.DEV_DROP === undefined ? stepped : sureDrop(stepped);
    this.change(this.fastForward(this.env.DEV_WEAR === undefined ? armed : sureDrop(armed, "ribbonCrate")));
    if (phase !== this.world.farm.phase || now - this.savedAt > SAVE_EVERY_MS) this.save();
  }

  /** Makes `next` the current world and tells every player what is different since the last time. */
  private change(next: World): void {
    // What someone held or suffered belongs to the phase they left in.
    if (this.published?.farm.phase !== next.farm.phase) this.away.clear();
    const told = this.published ? counted(this.published, next) : next;
    const snapshot = this.published && diff(this.published, told, this.tickCount);
    if (snapshot) {
      const message = encode({ type: "snapshot", ...snapshot });
      // Written out once more only for a client that must be spared some of it.
      const messageFor = (knows: number): string => {
        const plain = forOlder(snapshot, knows);
        return plain === snapshot ? message : encode({ type: "snapshot", ...plain });
      };
      for (const [id, { slot, knows }] of this.sessions) if (slot !== null) this.getConnection(id)?.send(messageFor(knows));
    }
    this.world = { ...told, events: [] };
    this.published = this.world;
  }

  private newDevFarm(): Farm {
    const seed = this.env.DEV_SEED === undefined ? randomSeed() : Number(this.env.DEV_SEED);
    const { DEV_START_DAY, DEV_TURRETS, DEV_MAKES, DEV_PURSE, DEV_WEAR, DEV_DROP, DEV_TOY, DEV_POINTS } = this.env;
    const built = DEV_TURRETS === undefined ? gearedFor(newFarm(seed), Number(DEV_START_DAY ?? 1)) : fortified(newFarm(seed), Number(DEV_TURRETS), DEV_MAKES !== undefined);
    const geared = DEV_PURSE === undefined ? built : withPurse(built, Number(DEV_PURSE));
    const pointed = DEV_POINTS === undefined ? geared : withPoints(geared, Number(DEV_POINTS));
    const farm = DEV_WEAR === undefined ? pointed : withFinds(pointed, DEV_WEAR);
    if (DEV_TOY !== undefined) return withToys(farm, Number(DEV_TOY), 0);
    return DEV_DROP === undefined ? farm : withToys(farm, Number(DEV_DROP));
  }

  private speedOf(phase: Phase): number {
    const { DEV_DAY_SPEED: day, DEV_DUSK_SPEED: dusk, DEV_NIGHT_SPEED: night } = this.env;
    return Number((phase === "night" ? night : phase === "dusk" ? (dusk ?? day) : day) ?? 1);
  }

  private fastForward(world: World): World {
    const { farm } = world;
    const speed = this.speedOf(farm.phase);
    if (speed <= 1 || world.players.length < 2 || farm.phase === "morning") return world;
    // Stops just short of the moment the van comes, because jumping over it would skip the van's pay.
    const vanComes = DAY_SECONDS - vanArrives(farm) + 0.01;
    const stop = farm.phase === "day" && farm.secondsLeft > vanComes ? vanComes : 0.01;
    return { ...world, farm: { ...farm, secondsLeft: Math.max(stop, farm.secondsLeft - (speed - 1) / TICK_HZ) } };
  }

  private save(): void {
    if (!this.world) return;
    this.savedAt = Date.now();
    // Between the last fall and the morning, the morning is saved, or leaving just then would undo what the fall costs.
    const dawn = dawnAfterFall(this.world);
    const { farm } = dawn ? counted(this.world, dawn) : this.world;
    const save: Save = { farm, seats: this.seats };
    this.ctx.storage.put(SAVE_KEY, save).catch((error: unknown) => {
      console.error("Could not save the farm", error);
    });
  }

  private drop(id: string, code: number, reason: string): void {
    console.warn(`Closed a connection: ${reason}`);
    this.getConnection(id)?.close(code, reason);
    this.remove(id);
  }

  private remove(id: string): void {
    const session = this.sessions.get(id);
    if (!session) return;
    this.sessions.delete(id);
    const leaving = this.world?.players.find((player) => player.slot === session.slot);
    if (!this.world || !leaving) return;
    const still = { input: { x: 0, z: 0 }, velocity: { x: 0, z: 0 }, knock: { x: 0, z: 0 }, roll: 0, queued: [] } as const;
    const idle = { ...still, firing: false, tapped: false, reviving: false, chopping: null, repairing: null, ready: false } as const;
    this.change(forgetPicker({ ...this.world, players: this.world.players.filter((player) => player !== leaving) }, leaving.slot));
    this.away.set(session.token, { ...leaving, ...idle });
    if (this.world.players.length > 0) return;
    // An empty farm must not keep ticking: running time counts against the free plan.
    clearInterval(this.timer ?? null);
    this.timer = undefined;
    this.clockFrom = undefined;
    this.loopAt = undefined;
    this.save();
  }
}

/** `next` with its book counting what happened since players were last told, and at dawn with the night's stars paid and no tree left that costs too much. */
function counted(before: World, next: World): World {
  const farm = countTick(before.farm, next.events, next.farm);
  return emptyUnpaid(before.farm, farm === next.farm ? next : { ...next, farm });
}

function countMessage(session: Session, now: number): number {
  const sameSecond = Math.floor(session.heardAt / 1000) === Math.floor(now / 1000);
  return sameSecond ? session.messagesThisSecond + 1 : 1;
}

function randomSeed(): number {
  return crypto.getRandomValues(new Int32Array(1))[0] ?? 1;
}
