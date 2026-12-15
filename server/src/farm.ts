import { type Connection, Server, type WSMessage } from "partyserver";
import { stepPlayer } from "../../shared/movement";
import {
  CLOSE_BAD_MESSAGE,
  CLOSE_FARM_FULL,
  CLOSE_IDLE,
  type MoveInput,
  parseClientMessage,
  type PlayerState,
  type ServerMessage,
} from "../../shared/protocol";
import {
  IDLE_LIMIT_MS,
  MAX_MESSAGES_PER_SECOND,
  PLAYER_SLOTS,
  SILENT_LIMIT_MS,
  SPAWN_X,
  TICK_HZ,
} from "../../shared/tuning";

export interface Env extends Cloudflare.Env {
  readonly Farm: DurableObjectNamespace<Farm>;
}

interface Player {
  readonly state: PlayerState;
  readonly input: MoveInput;
  /** When the last message of any kind arrived. */
  readonly heardAt: number;
  /** When the player last changed direction. */
  readonly movedAt: number;
  /** Messages received during the clock second of `heardAt`. */
  readonly messagesThisSecond: number;
}

/** One farm, shared by two players. The server owns all game state. */
export class Farm extends Server<Env> {
  /** Keyed by connection id, which is never sent to the other player. */
  private readonly players = new Map<string, Player>();
  private timer: ReturnType<typeof setInterval> | undefined;

  override onConnect(connection: Connection): void {
    const taken = this.states().map((state) => state.slot);
    const slot = PLAYER_SLOTS.find((candidate) => !taken.includes(candidate));
    if (slot === undefined) {
      connection.close(CLOSE_FARM_FULL, "This farm already has two players");
      return;
    }
    const state: PlayerState = { slot, x: SPAWN_X[slot], z: 0 };
    const now = Date.now();
    this.players.set(connection.id, {
      state,
      input: { x: 0, z: 0 },
      heardAt: now,
      movedAt: now,
      messagesThisSecond: 0,
    });
    send(connection, { type: "welcome", slot, players: this.states() });
    this.publish({ type: "snapshot", players: [state] }, [connection.id]);
    this.timer ??= setInterval(() => {
      this.tick();
    }, 1000 / TICK_HZ);
  }

  override onMessage(connection: Connection, raw: WSMessage): void {
    const { id } = connection;
    const before = this.players.get(id);
    if (!before) return;
    const now = Date.now();
    const player = { ...before, heardAt: now, messagesThisSecond: countMessage(before, now) };
    this.players.set(id, player);
    if (player.messagesThisSecond > MAX_MESSAGES_PER_SECOND) {
      this.drop(id, CLOSE_BAD_MESSAGE, "Too many messages");
      return;
    }
    const message = parseClientMessage(raw);
    if (!message) {
      this.drop(id, CLOSE_BAD_MESSAGE, "Message not understood");
      return;
    }
    switch (message.type) {
      case "move":
        this.players.set(id, { ...player, movedAt: now, input: { x: message.x, z: message.z } });
        break;
      case "ping":
        send(connection, { type: "pong", t: message.t });
        break;
    }
  }

  override onClose(connection: Connection): void {
    this.remove(connection.id);
  }

  override onError(connection: Connection, error: unknown): void {
    console.error("Connection error", error);
    this.remove(connection.id);
  }

  private tick(): void {
    const now = Date.now();
    const changed: PlayerState[] = [];
    for (const [id, player] of this.players) {
      if (now - player.heardAt > SILENT_LIMIT_MS || now - player.movedAt > IDLE_LIMIT_MS) {
        this.drop(id, CLOSE_IDLE, "Away for too long");
        continue;
      }
      const state = stepPlayer(player.state, player.input, 1 / TICK_HZ);
      if (state === player.state) continue;
      this.players.set(id, { ...player, state });
      changed.push(state);
    }
    if (changed.length > 0) this.publish({ type: "snapshot", players: changed });
  }

  private drop(id: string, code: number, reason: string): void {
    this.getConnection(id)?.close(code, reason);
    this.remove(id);
  }

  private remove(id: string): void {
    const player = this.players.get(id);
    if (!player) return;
    this.players.delete(id);
    this.publish({ type: "left", slot: player.state.slot }, [id]);
    if (this.players.size > 0) return;
    // An empty farm must not keep ticking: running time counts against the free plan.
    clearInterval(this.timer ?? null);
    this.timer = undefined;
  }

  private states(): PlayerState[] {
    return [...this.players.values()].map((player) => player.state);
  }

  private publish(message: ServerMessage, without?: string[]): void {
    this.broadcast(JSON.stringify(message), without);
  }
}

function countMessage(player: Player, now: number): number {
  const sameSecond = Math.floor(player.heardAt / 1000) === Math.floor(now / 1000);
  return sameSecond ? player.messagesThisSecond + 1 : 1;
}

function send(connection: Connection, message: ServerMessage): void {
  connection.send(JSON.stringify(message));
}
