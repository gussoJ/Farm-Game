import type { Action } from "../../shared/actions";
import { routeTo } from "../../shared/route";
import type { View } from "../../shared/snapshot";
import { type Axis, distance, type MoveInput, type Player, type Point, type Tool } from "../../shared/state";
import { canDo, decide, type Intent } from "./bot/decide";
import { type FarmClient, joinFarm } from "./net/farmClient";

const THINK_MS = 150;
/** Close enough to a goal to stop walking, in meters. */
const CLOSE_ENOUGH = 1.2;
/** A corner of the route closer than this is passed, and the bot heads for the goal, in meters. */
const CORNER_PASSED = 0.3;
/** Smallest change of aim worth a message, in radians and in meters. */
const AIM_STEP = 0.04;
const FAR_STEP = 0.5;

const RELEASE = { type: "interact", down: false, tile: null, dish: null } as const;
const STAND: MoveInput = { x: 0, z: 0 };

/** What the body last told the server, so it only sends changes. */
interface Body {
  seq: number;
  walking: MoveInput;
  tool: Tool | null;
  firing: boolean;
  holding: boolean;
  aimed: { angle: number; distance: number };
}

const axis = (gap: number): Axis => (Math.abs(gap) < 0.3 ? 0 : gap > 0 ? 1 : -1);

/** Toward the goal by the way around obstacles and through the fence's ways in. */
function wayTo(from: Point, to: Point): MoveInput {
  if (distance(from, to) < CLOSE_ENOUGH) return STAND;
  const corner = routeTo(from, to).next;
  const next = distance(from, corner) < CORNER_PASSED ? to : corner;
  return { x: axis(next.x - from.x), z: axis(next.z - from.z) };
}

function act(bot: FarmClient, body: Body, intent: Intent, view: View, self: Player): void {
  const send = (action: Action) => {
    bot.send(action);
  };
  const move = (way: MoveInput, type: "move" | "roll" = "move") => {
    if (type === "move" && way.x === body.walking.x && way.z === body.walking.z) return;
    body.walking = type === "move" ? way : STAND;
    body.seq += 1;
    send({ type, ...way, seq: body.seq });
  };
  const hold = (tool: Tool | undefined) => {
    if (!tool || body.tool === tool) return;
    body.tool = tool;
    send({ type: "tool", tool });
  };
  const fire = (down: boolean) => {
    if (body.firing === down) return;
    body.firing = down;
    send({ type: "shoot", down });
  };
  const aim = (at: Point) => {
    const next = { angle: Math.atan2(at.z - self.z, at.x - self.x), distance: distance(self, at) };
    if (Math.abs(next.angle - body.aimed.angle) < AIM_STEP && Math.abs(next.distance - body.aimed.distance) < FAR_STEP) return;
    body.aimed = next;
    send({ type: "aim", ...next });
  };
  // A press is let go of on the next thought, unless the bot is reviving or clearing.
  if (body.holding && intent.kind !== "revive" && intent.kind !== "keep") {
    body.holding = false;
    send(RELEASE);
  }
  if (intent.kind !== "shoot") fire(false);
  const press = (action: Action) => {
    if (!canDo(view, self, action)) return;
    send(action);
    body.holding = action.type === "interact";
  };
  run(intent, { move, hold, fire, aim, press, self });
}

interface Limbs {
  readonly move: (way: MoveInput, type?: "move" | "roll") => void;
  readonly hold: (tool: Tool | undefined) => void;
  readonly fire: (down: boolean) => void;
  readonly aim: (at: Point) => void;
  readonly press: (action: Action) => void;
  readonly self: Point;
}

function run(intent: Intent, { move, hold, fire, aim, press, self }: Limbs): void {
  switch (intent.kind) {
    case "wait":
      move(STAND);
      return;
    case "ready":
      move(STAND);
      press({ type: "ready", ready: true });
      return;
    case "go":
      hold(intent.tool);
      move(wayTo(self, intent.to));
      if (intent.then) press(intent.then);
      return;
    case "shoot":
      move(STAND);
      hold("shooter");
      aim(intent.at);
      fire(true);
      return;
    case "dodge":
      move(intent.way, intent.roll ? "roll" : "move");
      return;
    case "keep":
      move(STAND);
      return;
    case "revive":
      move(wayTo(self, intent.partner));
      press({ type: "interact", down: true, tile: null, dish: null });
      return;
  }
}

/**
 * A simple partner for testing alone, switched on with `?bot=1`. It joins like any other player and has no special powers:
 * presses Ready, follows, farms near its partner, helps at the stoves, shoots what comes close, steps out of attacks and revives.
 */
export function startBot(code: string, signal: AbortSignal): void {
  /** The day on which the partner last planted something. */
  let partnerSowedOn = 0;
  const bot: FarmClient = joinFarm({
    code,
    identity: { token: crypto.randomUUID(), name: "Bot" },
    create: false,
    onStatus: () => undefined,
    onEvent: (event) => {
      if (event.type === "planted" && event.slot !== bot.self()?.slot) partnerSowedOn = bot.view()?.day ?? 0;
    },
    signal,
  });
  const body: Body = { seq: 1_000_000, walking: STAND, tool: null, firing: false, holding: false, aimed: { angle: Infinity, distance: Infinity } };
  const thinking = setInterval(() => {
    const view = bot.view();
    const self = bot.self();
    if (!view || !self) return;
    act(bot, body, decide(view, self, bot.partner(), Math.random(), partnerSowedOn === view.day), view, self);
  }, THINK_MS);
  signal.addEventListener("abort", () => {
    clearInterval(thinking);
  });
}
