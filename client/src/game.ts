import type { Action } from "../../shared/actions";
import { extraOf, type Look, lookOf } from "../../shared/looks";
import type { View } from "../../shared/snapshot";
import { type GameEvent, type Player, type Point, seatFarm, type Tool } from "../../shared/state";
import { reviveTime } from "../../shared/combat";
import { isCalm, isSafe, isSprinting, puddlesOf, rollStage, shoved, walkingSpeed } from "../../shared/movement";
import { bodyIn } from "../../shared/skills";
import { inStock, solidsOf } from "../../shared/structures";
import { CROW, HARVESTER, INTERPOLATION_TICKS, MOLE, SLUG, SPITTER } from "../../shared/tuning";
import { flightDistance, gunOf, isSprung, isWeapon, recoil, shotEvents } from "../../shared/weapons";
import { fittedTo } from "../../shared/workshop";
import type { GameAudio } from "./audio/audio";
import { startBot } from "./bot";
import { createControls, type Pointing } from "./controls";
import { foundAt, rememberFound, saveLook } from "./identity";
import { trackMovement } from "./input";
import type { Identity, Status } from "./net/connection";
import { createEarly } from "./net/early";
import { createOwnShots } from "./net/ownShots";
import { joinFarm } from "./net/farmClient";
import { createServerClock, createTrack, type Track } from "./net/interpolation";
import { createWalker, type Walker } from "./net/walker";
import { createPain } from "./scene/effects/feel";
import { phase2EventOf, phase2Of } from "./scene/phase2";
import { beetleRadius } from "../../shared/beetles";
import { isUp } from "../../shared/moles";
import { hasRoom } from "../../shared/mushrooms";
import type { Actor, EventSource } from "./scene/frame";
import type { GameScene } from "./scene/scene";
import { vanTimes } from "./scene/van";
import { isBuildable } from "./toolbelt";
import { createDebugOverlay } from "./ui/debugOverlay";
import { element } from "./ui/elements";
import { isLow } from "./ui/health";
import { createHud } from "./ui/hud";

/** How long the stamina bar blinks after a dodge it could not pay for, in milliseconds. */
const TIRED_MS = 400;
/** Longest step one frame may cover, so a tab that was hidden does not jump. */
const MAX_FRAME_SECONDS = 0.1;
/** A change in how far the player moves from one frame to the next smaller than this does not show, in meters. */
const SEEN_MOVE = 0.002;

/** Everything about a player that shows, except where they are. `farm` is the farm as that player owns it. */
const looks = (player: Player, farm: View) => {
  const { slot, tool, hp, revive, carrying, chopping, roll } = player;
  const body = bodyIn(farm);
  return {
    knacks: body.knacks,
    empowered: player.empowered > 0,
    weapons: farm.weapons,
    bigCan: farm.tech.bigCan > 0,
    fits: farm.outfit.fitted,
    worn: farm.outfit.worn,
    skills: farm.skills,
    emptyHanded: isBuildable(tool) && inStock(farm, tool) === 0,
    // A spring stock's throw flings the farmer back without a tumble.
    rolling: roll > 0 && !player.thrown,
    thrown: roll > 0 && player.thrown,
    dodge: rollStage(player),
    sprinting: isSprinting(player, body),
    safe: isSafe(player),
    ...{ slot, tool, hp, carrying, chopping },
    look: lookOf(player),
    downed: hp === 0,
    // The helper is the partner, whose own things are the other seat's.
    revive: revive / reviveTime(seatFarm(farm, 1)),
  };
};

interface Options {
  readonly code: string;
  readonly identity: Identity;
  readonly create: boolean;
  readonly scene: GameScene;
  readonly audio: GameAudio;
  readonly canvas: HTMLCanvasElement;
  readonly withBot: boolean;
  /** Called with every status until the farm opens, then once more with "connected". */
  readonly onStatus: (status: Status) => void;
}

export interface Game {
  /** Lets go of every held key and ignores the player until called again with false. The farm itself carries on. */
  readonly setPaused: (paused: boolean) => void;
  /** Leaves the farm and removes everything this game started. */
  readonly stop: () => void;
}

export function startGame({ code, identity, create, scene, audio, canvas, withBot, onStatus }: Options): Game {
  const leaving = new AbortController();
  const { signal } = leaving;
  const hudElement = element("#hud", HTMLElement);
  const unusedHud = hudElement.cloneNode(true);
  const clock = createServerClock();
  let status: Status = "connecting";
  let walker: Walker | null = null;
  let partnerTrack: Track = createTrack();
  /** Slugs and crows never share an id. */
  let enemyTracks = new Map<number, Track>();
  /** Beetles and spitters a finishing blow just landed on, so their death shows as one. */
  const finishing = new Set<number>();
  let started = false;
  let partnerBefore: Player | undefined;
  /** The farm as the last message left it. */
  let viewBefore: View | null = null;
  let toolBefore: Tool | null = null;
  /** The rare things last heard of, as text. */
  let foundBefore: string | null = null;
  /** Tried on at the mirror, and shown over the look the server last told until it tells another. */
  let tried: { readonly look: Look; readonly over: Look | undefined } | null = null;
  /** When a dodge was last refused for want of stamina. */
  let tiredAt = -Infinity;
  const feels = createPain();

  const client = joinFarm({
    code,
    identity,
    create,
    signal,
    onStatus: changeStatus,
    onView: receive,
    onEvent: (event) => {
      const alreadyShown = early.confirm(event, performance.now());
      show(event, alreadyShown ? "confirmed" : "server");
      const view = client.view();
      if (!alreadyShown) audio.react(event, client.self()?.slot, view?.players ?? [], waitOf(event));
      const slot = client.self()?.slot;
      if (view && slot !== undefined) hud?.react(event, view, slot);
    },
  });
  const early = createEarly(client.ping);
  const ownShots = createOwnShots();
  /** When a movement key changed and nothing has moved on screen for it yet. For the F3 panel. */
  let pressedAt: number | null = null;
  let reaction = 0;
  let drawnBefore: Point = { x: 0, z: 0 };
  let stepBefore: Point = { x: 0, z: 0 };
  const movement = trackMovement(
    (input) => {
      const now = performance.now();
      pressedAt ??= now;
      walker?.press(input, now);
    },
    signal,
    (held) => walker?.setSprint(held, performance.now()),
  );
  /** The server tick whose enemies are on screen now. The server measures how late this player sees things from it. */
  const seen = (): number => Math.max(0, Math.floor(clock.tickAt(performance.now()) - INTERPOLATION_TICKS));
  /** Sends an action, and shows at once what the rules say it will do. */
  const act = (bare: Action) => {
    // Nothing can be sent now, so nothing may look as if it worked.
    if (status !== "connected") return;
    const isTimed = bare.type === "move" || bare.type === "roll" || bare.type === "aim" || bare.type === "shoot";
    const action: Action = isTimed ? { ...bare, seen: seen() } : bare;
    const view = client.view();
    const self = client.self();
    for (const event of view && self ? early.foreseeAll(view, self, action, performance.now()) : []) {
      show(event, "early");
      audio.react(event, self?.slot, view?.players ?? [], waitOf(event));
    }
    client.send(action);
  };
  const controls = createControls({
    canvas,
    send: act,
    groundAt: scene.groundAt,
    roll: (facing) => {
      if (walker?.roll(facing, performance.now()) !== "tired") return;
      tiredAt = performance.now();
      const slot = client.self()?.slot;
      // A dry click, the same as an empty weapon, until the dodge has a sound of its own.
      if (slot !== undefined) audio.react({ type: "empty", slot }, slot, client.view()?.players ?? []);
    },
    signal,
  });
  let hud: ReturnType<typeof createHud> | null = null;

  function changeStatus(next: Status): void {
    status = next;
    onStatus(next);
    if (next !== "connected") return;
    const self = client.self();
    if (!started && self) controls.takeUp(self.tool);
    controls.resend();
    // Only now can anything be sent: keys held through a lost connection, or changed during one, are still unknown to the server.
    walker?.resend(movement.direction(), movement.sprinting(), performance.now());
    if (started) return;
    started = true;
    hud = createHud({
      code,
      signal,
      onReady: (ready) => {
        client.send({ type: "ready", ready });
        if (ready) audio.ui("ready");
      },
      onPick: controls.pick,
      onPickCrop: controls.pickCrop,
      onPickDish: controls.pickDish,
      onBuy: (crop, count) => {
        act({ type: "buy", crop, count });
      },
      onPickSlot: controls.pickSlot,
      onPickRecipe: controls.pickRecipe,
      onPickSpecial: controls.pickSpecial,
      onTakeSpecial: controls.takeSpecial,
      onBuyTech: (tech) => {
        act({ type: "buyTech", tech });
      },
      onBuyBlueprint: (blueprint) => {
        act({ type: "buyBlueprint", blueprint });
      },
      onFit: (holder, blueprint) => {
        act({ type: "fit", holder, blueprint });
      },
      onBuyGear: (gear) => {
        act({ type: "buyGear", gear });
      },
      onWear: (gearSlot, gear) => {
        act({ type: "wear", gearSlot, gear });
      },
      onChooseOrder: (special) => {
        act({ type: "chooseOrder", special });
      },
      onBuyLand: (land) => {
        act({ type: "buyLand", land });
      },
      onMakeGadget: (gadget) => {
        act({ type: "makeGadget", gadget });
      },
      onSpend: client.spend,
      onSkillSound: (sound) => {
        audio.ui(sound);
      },
      atMirror: {
        onTry: (look, kept) => {
          // Kept at once, so even a connection lost at the mirror brings it along on joining again.
          saveLook(kept);
          tried = { look, over: client.self()?.look };
        },
        onWear: (look) => {
          act({ type: "look", look });
        },
      },
    });
    if (withBot) startBot(code, signal);
    last = performance.now();
    requestAnimationFrame(frame);
  }

  /** The server sends no event when the partner comes, goes or gets ready, so this compares. */
  function hearPartner(now: Player | undefined): void {
    if (!partnerBefore && now) audio.ui("partnerJoined");
    else if (partnerBefore && !now) audio.ui("partnerLeft");
    else if (!partnerBefore?.ready && now?.ready) audio.ui("ready");
  }

  /** Keeps what this player's own seat has found here, so the title can offer it when this farm's code is typed. */
  function keepFound(found: NonNullable<View["found"]>): void {
    if (String(found) === foundBefore) return;
    foundBefore = String(found);
    if (String(foundAt(code)) !== foundBefore) rememberFound(code, found);
  }

  function receive(view: View, joined: boolean): void {
    const now = performance.now();
    keepFound(view.found ?? []);
    const self = client.self();
    const partner = client.partner();
    if (joined) {
      partnerTrack = createTrack();
      enemyTracks = new Map();
      early.clear();
      walker = self ? createWalker(self, now, act) : null;
    }
    if (!joined) hearPartner(partner);
    if (!joined && self && viewBefore) hud?.compare(viewBefore, view, self.slot);
    viewBefore = view;
    partnerBefore = partner;
    audio.setPhase(view.phase);
    if (joined) clock.restart();
    clock.hear(view.tick, now);
    if (self) walker?.reconcile(self, now);
    if (partner) partnerTrack.push(view.tick, partner);
    else partnerTrack = createTrack();
    const tracked = new Map<number, Track>();
    for (const { id, x, z, angle } of [...view.slugs, ...view.crows, ...view.beetles, ...view.spitters, ...view.moles, ...view.harvesters]) {
      const track = enemyTracks.get(id) ?? createTrack();
      track.push(view.tick, { x, z, angle });
      tracked.set(id, track);
    }
    enemyTracks = tracked;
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
        "key to screen": `${reaction.toFixed(0)} ms`,
        correction: `${((walker?.largestCorrection() ?? 0) * 100).toFixed(1)} cm`,
      };
    }, signal);
  }

  /** The farm as whoever fired a shot owns it: the partner's weapons are the other seat's. */
  function kitOf(event: GameEvent): View | null {
    const view = client.view();
    return view && (event.type === "shot" && event.slot !== client.self()?.slot ? seatFarm(view, 1) : view);
  }

  /** Seconds a shot's weapon waits before its next, so its reload is heard for exactly that long. */
  function waitOf(event: GameEvent): number | undefined {
    const kit = kitOf(event);
    return event.type === "shot" && kit ? gunOf(event.weapon, kit)?.cooldown : undefined;
  }

  /** Draws a game event. The blunderbuss and the phase 2 moves have pictures of their own. */
  function show(event: GameEvent, source: EventSource): void {
    const kit = kitOf(event);
    // A slug shot is one heavy ball, drawn like any other shot.
    if (event.type === "shot" && event.weapon === "blunderbuss" && (!kit || fittedTo(kit, "blunderbuss") !== "slugShot")) {
      if (source !== "confirmed") scene.blunderbuss(event.slot, event, kit?.weapons.blunderbuss ?? 1);
      return;
    }
    scene.react(event, source);
    const pictured = source !== "confirmed" && !document.hidden ? phase2EventOf(event, finishing) : null;
    if (pictured) scene.reactPhase2(pictured);
  }

  /** The player's own shot or swing, shown at once: the server does the same, and its copies are not shown again. Twin bolts and triple shells are several. */
  function fireOwn(self: Player, { x, z, angle }: Point & { readonly angle: number }, { tool, aim }: Pointing, now: number): void {
    const own = client.view();
    if (!isWeapon(tool) || !own) return;
    // A spring stock's shot goes as a move, so its throw is shown at once; none can start mid-dodge.
    if (isSprung(own, tool) && walker?.spring(angle, now) !== true) return;
    const aimDistance = aim ? Math.hypot(aim.x - x, aim.z - z) : self.aimDistance;
    const events = shotEvents(own, { slot: self.slot, x, z, angle, aimDistance }, tool);
    for (const event of events) {
      early.fired(event, now);
      if (event.type === "shot") ownShots.add(event, now, flightDistance(tool, aimDistance, own));
      show(event, "early");
    }
    // The server throws the shooter back by the same rule, so the step is shown now and its word takes over.
    const back = recoil(own, tool, angle);
    if (back.x !== 0 || back.z !== 0) walker?.kick(back, now);
    const [first] = events;
    if (first) audio.react(first, self.slot, own.players, gunOf(tool, own)?.cooldown);
  }

  let last = 0;
  function frame(now: number): void {
    if (signal.aborted) return;
    requestAnimationFrame(frame);
    const seconds = Math.min(MAX_FRAME_SECONDS, Math.max(0, now - last) / 1000);
    last = now;
    overlay.countFrame();
    const known = client.view();
    const knownSelf = client.self();
    if (!known || !knownSelf || !walker) return;
    const view = early.apply(known, knownSelf, now);
    const told = view.players.find(({ slot }) => slot === knownSelf.slot) ?? knownSelf;
    walker.wet(puddlesOf(view.patches));
    walker.calm(isCalm(view));
    const body = bodyIn(view);
    walker.body(body);
    const predicted = walker.frame(now, solidsOf(view));
    const { stamina, sprinting, roll, thrown, safe, rest, velocity } = predicted.state;
    // The predicted body: where it is, how out of breath, how far into a dodge, and whether a spring stock threw it.
    const self: Player = { ...told, stamina, sprinting, roll, thrown, safe, rest, velocity };

    const partner = client.partner();
    const at = predicted.drawn;
    const step = { x: at.x - drawnBefore.x, z: at.z - drawnBefore.z };
    if (pressedAt !== null && Math.hypot(step.x - stepBefore.x, step.z - stepBefore.z) > SEEN_MOVE) {
      reaction = now - pressedAt;
      pressedAt = null;
    }
    drawnBefore = at;
    stepBefore = step;
    const pointing = controls.update(view, self, at, now);
    if (toolBefore !== null && pointing.tool !== toolBefore) audio.ui("switched");
    toolBefore = pointing.tool;
    if (pointing.loaded) {
      audio.ui("reloaded");
      scene.loaded(self.slot);
    }
    if (feels(self.hp, seconds) && self.hp > 0) audio.ui("bitten");
    const tick = clock.tickAt(now) - INTERPOLATION_TICKS;
    const partnerPose = partner && partnerTrack.at(tick);
    // Standing inside the partner, the server nudges us out: show it now, the same way.
    const nudge = partner && partnerPose && !walker.isKicked() ? shoved(predicted.state, { ...partner, ...partnerPose }) : null;
    if (nudge) walker.kick(nudge, now);
    const angle = self.hp > 0 ? (pointing.angle ?? self.angle) : self.angle;
    // A shot that cannot be sent is never fired, so it is not seen, heard or felt either.
    if (pointing.fired && status === "connected" && isWeapon(pointing.tool)) fireOwn(self, { ...at, angle }, pointing, now);
    const look = tried?.over === self.look && tried ? tried.look : lookOf(self);
    const glass = hud?.glass();
    if (glass) scene.drawGlass(glass, look, seconds);
    const actors: Actor[] = [{ ...at, angle, ...looks({ ...self, look, tool: pointing.tool }, view) }];
    if (partner && partnerPose) {
      // The view holds this player's own kit; with the kits changed over it is the partner's.
      actors.push({ ...partnerPose, ...looks(partner, seatFarm(view, 1)) });
    }

    const spotOf = ({ id, x, z }: Point & { readonly id: number }): Point => enemyTracks.get(id)?.at(tick) ?? { x, z };
    const drawnEnemies = [
      ...view.slugs.map((slug) => ({ ...spotOf(slug), id: slug.id, radius: SLUG.radius })),
      ...view.crows.filter((crow) => crow.height < CROW.reachHeight).map((crow) => ({ ...spotOf(crow), id: crow.id, radius: CROW.radius })),
      ...view.beetles.map((beetle) => ({ ...spotOf(beetle), id: beetle.id, radius: beetleRadius(beetle) })),
      ...view.spitters.map((spitter) => ({ ...spotOf(spitter), id: spitter.id, radius: SPITTER.radius })),
      ...view.moles.filter(isUp).map((mole) => ({ ...spotOf(mole), id: mole.id, radius: MOLE.radius })),
      ...view.harvesters.map((harvester) => ({ ...spotOf(harvester), id: harvester.id, radius: HARVESTER.radius })),
    ];
    const impacts = ownShots.frame(now, drawnEnemies);
    audio.listenAt({ ...at, downed: self.hp === 0, sprinting: self.sprinting, stamina: self.stamina, isLow: isLow(self.hp, body.hp), extra: extraOf(look) }, partnerPose ?? null);
    // Without a connection everything stands still, and so do its sounds.
    audio.setKitchen(view.stoves, status === "connected" ? view.players : []);
    audio.setNight(status === "connected" ? view : null);
    const portrait = hud?.portrait();
    if (portrait) scene.drawPortrait(portrait.canvas, portrait.sitter, seconds);
    scene.render({
      seconds,
      self: self.slot,
      phase: view.phase,
      focus: at,
      aim: pointing.aim,
      pace: walkingSpeed({ ...self, sprinting: true, firing: false, chopping: null, roll: 0, input: { x: 1, z: 0 } }, body),
      actors,
      slugs: view.slugs.map((slug) => ({ ...slug, ...spotOf(slug), slowed: slug.slowed > 0 })),
      crows: view.crows.map((crow) => ({ ...crow, ...spotOf(crow), slowed: crow.slowed > 0 })),
      impacts,
      structures: view.structures,
      weapons: view.weapons,
      tech: view.tech,
      // With none left there is nothing to show a ghost of, only things to pick up.
      build: pointing.build?.click === "nothing" && (pointing.build.item === "thornbush" ? view.seeds.thornbush : inStock(view, pointing.build.item)) === 0 ? null : pointing.build,
      aimDistance: self.aimDistance,
      tiles: view.tiles,
      land: view.land,
      fitted: view.fitted,
      clearing: view.clearing,
      highlight: pointing.highlight,
      target: pointing.target,
      secondsLeft: view.secondsLeft,
      phase2: phase2Of(view, spotOf),
      thorns: view.thorns,
      finds: view.finds,
      hasRoom: self.hp > 0 && hasRoom(view),
      compost: view.compost,
      van: vanTimes(view),
      stoves: view.stoves,
      crate: view.crate,
    });
    hud?.update({
      status,
      view,
      self,
      tired: now - tiredAt < TIRED_MS,
      partner,
      secondsLeft: view.secondsLeft,
      seconds,
      stoves: view.stoves,
      tool: pointing.tool,
      prompt: pointing.prompt,
      crop: pointing.crop,
      tile: pointing.hovered,
      recipe: pointing.recipe,
      craft: pointing.craft,
      choice: pointing.choice,
      build: pointing.build,
      partnerAt: partnerPose ? scene.screenAt(partnerPose) : null,
      screenAt: scene.screenAt,
      skills: view.phase === "morning" ? client.skills() : null,
    });
  }

  return {
    setPaused(paused) {
      movement.setPaused(paused);
      controls.setPaused(paused);
    },
    stop() {
      leaving.abort();
      audio.leave();
      // The HUD cannot be stopped, so its buttons go, and a copy nothing has touched takes their place.
      hudElement.replaceWith(unusedHud);
    },
  };
}
