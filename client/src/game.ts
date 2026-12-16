import type { Action } from "../../shared/actions";
import { walkingSpeed } from "../../shared/movement";
import type { View } from "../../shared/snapshot";
import type { Player } from "../../shared/state";
import { INTERPOLATION_TICKS, REVIVE_SECONDS } from "../../shared/tuning";
import { startBot } from "./bot";
import { createControls } from "./controls";
import { trackMovement } from "./input";
import type { Identity, Status } from "./net/connection";
import { createEarly } from "./net/early";
import { joinFarm } from "./net/farmClient";
import { createServerClock, createTrack, type Track } from "./net/interpolation";
import { createPrediction, type Prediction } from "./net/prediction";
import type { Actor, GameScene } from "./scene/scene";
import { createDebugOverlay } from "./ui/debugOverlay";
import { element } from "./ui/elements";
import { createHud } from "./ui/hud";

/** Longest step one frame may cover, so a tab that was hidden does not jump. */
const MAX_FRAME_SECONDS = 0.1;

/** Everything about a player that shows, except where they are. */
const looks = ({ slot, tool, hp, revive, chopping }: Player) => ({
  ...{ slot, tool, hp },
  downed: hp === 0,
  revive: revive / REVIVE_SECONDS,
  chopping: chopping?.dish ?? null,
});

interface Options {
  readonly code: string;
  readonly identity: Identity;
  readonly create: boolean;
  readonly scene: GameScene;
  readonly canvas: HTMLCanvasElement;
  readonly withBot: boolean;
  /** Called with every status until the farm opens, then once more with "connected". */
  readonly onStatus: (status: Status) => void;
}

export function startGame({ code, identity, create, scene, canvas, withBot, onStatus }: Options): void {
  const clock = createServerClock();
  const early = createEarly();
  let status: Status = "connecting";
  let prediction: Prediction | null = null;
  let partnerTrack: Track = createTrack();
  let slugTracks = new Map<number, Track>();
  let started = false;

  const client = joinFarm({ code, identity, create, onStatus: changeStatus, onView: receive, onEvent: (event) => {
    scene.react(event, early.confirm(event, performance.now()) ? "confirmed" : "server");
  } });
  const movement = trackMovement((input) => {
    if (!prediction) return;
    client.send({ type: "move", ...input, seq: prediction.setInput(input, performance.now()) });
  });
  /** Sends an action, and shows at once what the rules say it will do. */
  const act = (action: Action) => {
    const view = client.view();
    const self = client.self();
    const event = view && self && early.foresee(view, self, action, performance.now());
    if (event) scene.react(event, "early");
    client.send(action);
  };
  const controls = createControls({ canvas, send: act, groundAt: scene.groundAt });
  let hud: ReturnType<typeof createHud> | null = null;

  function changeStatus(next: Status): void {
    status = next;
    onStatus(next);
    if (next !== "connected") return;
    controls.resend();
    if (started) return;
    started = true;
    hud = createHud({
      code,
      onReady: (ready) => {
        client.send({ type: "ready", ready });
      },
      onPick: controls.pick,
    });
    if (withBot) startBot(code);
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function receive(view: View, joined: boolean): void {
    const now = performance.now();
    const self = client.self();
    const partner = client.partner();
    if (joined) {
      partnerTrack = createTrack();
      slugTracks = new Map();
      early.clear();
      prediction = self ? createPrediction(self) : null;
      // Keys may already be held when a dropped connection comes back.
      if (prediction) client.send({ type: "move", ...movement(), seq: prediction.setInput(movement(), now) });
    }
    if (joined) clock.restart();
    clock.hear(view.tick, now);
    if (self) prediction?.reconcile(self);
    if (partner) partnerTrack.push(view.tick, partner);
    else partnerTrack = createTrack();
    const tracked = new Map<number, Track>();
    for (const slug of view.slugs) {
      const track = slugTracks.get(slug.id) ?? createTrack();
      track.push(view.tick, { ...slug, angle: 0 });
      tracked.set(slug.id, track);
    }
    slugTracks = tracked;
  }

  const overlay = createOverlay();
  function createOverlay() {
    let sentBefore = 0;
    let sentAt = performance.now();
    const describe = (player: Player | undefined) =>
      player ? `${player.x.toFixed(2)}, ${player.z.toFixed(2)}` : "away";
    return createDebugOverlay(element("#debug", HTMLElement), () => {
      const now = performance.now();
      const perSecond = ((client.sentCount() - sentBefore) * 1000) / (now - sentAt);
      sentBefore = client.sentCount();
      sentAt = now;
      const ping = client.ping();
      return {
        ping: ping === null ? "none" : `${ping.toFixed(0)} ms`,
        sent: `${perSecond.toFixed(1)}/s`,
        you: describe(client.self()),
        partner: describe(client.partner()),
        slugs: String(client.view()?.slugs.length ?? 0),
      };
    });
  }

  let last = 0;
  function frame(now: number): void {
    requestAnimationFrame(frame);
    const seconds = Math.min(MAX_FRAME_SECONDS, Math.max(0, now - last) / 1000);
    last = now;
    overlay.countFrame();
    const known = client.view();
    const knownSelf = client.self();
    if (!known || !knownSelf || !prediction) return;
    const view = early.apply(known, knownSelf, now);
    const self = view.players.find(({ slot }) => slot === knownSelf.slot) ?? knownSelf;

    const partner = client.partner();
    const at = prediction.step(now, seconds, walkingSpeed(self.hp));
    const pointing = controls.update(view, self, at, now);
    const tick = clock.tickAt(now) - INTERPOLATION_TICKS;
    const partnerPose = partner && partnerTrack.at(tick);
    const angle = self.hp > 0 ? (pointing.angle ?? self.angle) : self.angle;
    const actors: Actor[] = [{ ...at, angle, ...looks(self), tool: pointing.tool }];
    if (partner && partnerPose) {
      actors.push({ ...partnerPose, ...looks(partner) });
    }

    scene.render({
      seconds,
      self: self.slot,
      phase: view.phase,
      focus: at,
      aim: pointing.aim,
      actors,
      slugs: view.slugs.map((slug) => ({ ...(slugTracks.get(slug.id)?.at(tick) ?? slug), id: slug.id, eating: slug.eating > 0 })),
      tiles: view.tiles,
      highlight: pointing.highlight,
    });
    hud?.update({
      status,
      view,
      self,
      partner,
      secondsLeft: client.secondsLeft(),
      tool: pointing.tool,
      prompt: pointing.prompt,
      crop: pointing.crop,
      partnerAt: partnerPose ? scene.screenAt(partnerPose) : null,
    });
  }
}
