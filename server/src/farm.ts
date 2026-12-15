import { type Connection, Server, type WSMessage } from "partyserver";
import { stepPlayer } from "../../shared/movement";
import {
  CLOSE_BAD_MESSAGE,
  CLOSE_FARM_FULL,
  type MoveInput,
  parseClientMessage,
  type PlayerState,
  type ServerMessage,
} from "../../shared/protocol";
import { PLAYER_SLOTS, SPAWN_X, TICK_HZ } from "../../shared/tuning";

export interface Env extends Cloudflare.Env {
  readonly Farm: DurableObjectNamespace<Farm>;
}

interface Player {
  readonly state: PlayerState;
  readonly input: MoveInput;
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
    this.players.set(connection.id, { state, input: { x: 0, z: 0 } });
    send(connection, { type: "welcome", slot, players: this.states() });
    this.publish({ type: "snapshot", players: [state] }, [connection.id]);
    this.timer ??= setInterval(() => {
      this.tick();
    }, 1000 / TICK_HZ);
  }

  override onMessage(connection: Connection, raw: WSMessage): void {
    const player = this.players.get(connection.id);
    if (!player) return;
    const message = parseClientMessage(raw);
    if (!message) {
      connection.close(CLOSE_BAD_MESSAGE, "Message not understood");
      this.remove(connection);
      return;
    }
    switch (message.type) {
      case "move":
        this.players.set(connection.id, { ...player, input: { x: message.x, z: message.z } });
        break;
      case "ping":
        send(connection, { type: "pong", t: message.t });
        break;
    }
  }

  override onClose(connection: Connection): void {
    this.remove(connection);
  }

  override onError(connection: Connection, error: unknown): void {
    console.error("Connection error", error);
    this.remove(connection);
  }

  private tick(): void {
    const changed: PlayerState[] = [];
    for (const [id, player] of this.players) {
      const state = stepPlayer(player.state, player.input, 1 / TICK_HZ);
      if (state === player.state) continue;
      this.players.set(id, { ...player, state });
      changed.push(state);
    }
    if (changed.length > 0) this.publish({ type: "snapshot", players: changed });
  }

  private remove(connection: Connection): void {
    const player = this.players.get(connection.id);
    if (!player) return;
    this.players.delete(connection.id);
    this.publish({ type: "left", slot: player.state.slot }, [connection.id]);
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

function send(connection: Connection, message: ServerMessage): void {
  connection.send(JSON.stringify(message));
}
