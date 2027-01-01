// The play script's pair without a browser: its night jobs, its dodges and its skill levels, played tick by tick on the
// shared rules, so twenty rounds on many farms take minutes. Its eyes keep looking while its hands shoot, as a person's do,
// and an average or good player walks round what hunts it with the trigger down. A clumsy one stands still to shoot.
// It comes to every dusk with the farm an average pair has by that round, and puts up its walls as the play script does.
// What a person does that this player does not: sprint out of a crowd, put a wall or an oak between, lead pests to a turret or to
// the partner, stay close to the partner, break off shooting to kick a stunned pest (it gets there too late), and tire, panic or
// lose sight of a pest in the dark. It has its skill tree and all that this gives, but plays as if it had none: it keeps no
// distance for Sharp, picks no weapon for its build, moves no walls and never waits for a Skirmisher's shot; and its ammunition
// is set by the round, so a Handy harvest gives it no more. With the Pink Wobbler it stands still to swing, which a person need not.
import { type Action, applyAction } from "../../shared/actions";
import { starsOf } from "../../shared/book";
import { gone } from "../../shared/counting";
import { settledAtDusk } from "../../shared/heldFarm";
import { routeTo } from "../../shared/route";
import { planNight } from "../../shared/nights";
import { stepWorld } from "../../shared/simulation";
import { EMPTY_TREE } from "../../shared/skills";
import { type View, viewOf } from "../../shared/snapshot";
import { countTick, starCount } from "../../shared/stars";
import { bodyOfSeat, distance, type Farm, type GameEvent, type MoveInput, newFarm, newPlayer, type NightKind, type Player, type Point, seatFarm, type Slot, type World } from "../../shared/state";
import { PLAYER_SLOTS, TICK_HZ, WORKBENCH } from "../../shared/tuning";
import { owedChoices, specialsOf } from "../../shared/workshop";
import { squareAt } from "../../shared/world";
import { gearedFor, withToys } from "../../server/src/dev";
import { type Attack, createWatch, wayOutOf } from "./danger";
import type { Hands } from "./hands";
import { duskJob, nightJob, strafe, waitSpot } from "./night";
import { createDice, type Skill, type SkillLevel, SKILLS, SWEEP_SECONDS, TURNS } from "./options";

/** Ticks between two looks for danger: the play script's tenth of a second. */
const LOOK_TICKS = 2;
/** Ticks a dodge is walked before standing still again: the play script's 350 ms. */
const DODGE_TICKS = 7;
/** Stamina a roll needs, roughly. Below it the player walks out of the way. */
const ROLL_STAMINA = 30;
/** Ticks from moving the mouse to pressing it, to change tools, and of rest after any deed, as the play script's hands take. */
const AIM_TICKS = 3;
const TOOL_TICKS = 5;
const REST_TICKS = 4;
/** Ticks between two corrections of the aim and the way walked while holding the trigger. */
const TRACK_TICKS = 4;
/** How long a key is held when the job does not say, in ms. */
const KEY_MS = 60;
/** Ticks between two looks for work when there is none. */
const IDLE_TICKS = 6;
/** Seconds of dusk the pair has for its walls: the play script's dusk, which runs at twice the clock's speed. */
const DUSK_LEFT = 22;
/** Walls tried at one way in before the pair leaves it be, as in the play script. */
const MOST_TRIES = 4;
/** A night still going after this many seconds is cut short, so a stuck one cannot hang a test. */
const LONGEST_SECONDS = 400;
/**
 * Ticks late the server judges a hit on a player in the same room, measured in the browser. The play script reads the
 * socket and so sees nothing late, which gives its players this much longer to step aside; the pair here gets the same.
 */
const LAG_TICKS = 3;
const STILL: MoveInput = { x: 0, z: 0 };
const NO_POINTS: Farm["skills"] = [EMPTY_TREE, EMPTY_TREE];

/** Something an agent has decided to do at a later tick. */
interface Planned {
  readonly at: number;
  readonly make: (now: World) => readonly Action[];
}

/** One simulated player. Its fields change as it plays, like the play script's own notes. */
export interface Agent {
  readonly slot: Slot;
  readonly skill: Skill;
  readonly dice: () => number;
  /** Its eye for danger, and the attacks it knew of at the last look. */
  readonly watch: ReturnType<typeof createWatch>;
  known: readonly Attack[];
  /** Which way round it walks while shooting. */
  side: 1 | -1;
  seq: number;
  /** The tick from which the hands may start something new. */
  free: number;
  /** The tick at which the dodge under way is over. */
  dodged: number;
  job: string;
  planned: Planned[];
  /** Walls it has tried to put up, by way in. */
  readonly walls: Map<string, number>;
}

export interface NightResult {
  readonly day: number;
  readonly kind: NightKind;
  /** Whether an elite ended it: every fifth night, not an ordinary one. */
  readonly elite: boolean;
  readonly planted: number;
  /** Walls standing when night fell. */
  readonly walls: number;
  /** Crops eaten, carried off or trampled, as the morning's report has them. */
  readonly crops: number;
  /** Those of them trampled because both were down. */
  readonly trampled: number;
  /** Health both players lost, added up blow by blow as in the play script's log: a blow that downs someone counts in full. */
  readonly health: number;
  /** Times a player went down. */
  readonly downs: number;
  /** Stars earned, as the book counts them at dawn. */
  readonly stars: number;
  readonly seconds: number;
}

const ticksOf = (seconds: number) => Math.max(1, Math.round(seconds * TICK_HZ));
const axis = (gap: number) => (Math.abs(gap) < 0.25 ? 0 : gap > 0 ? 1 : -1);
const toward = (from: Point, to: Point): MoveInput => ({ x: axis(to.x - from.x), z: axis(to.z - from.z) });
const reaction = ({ skill, dice }: Agent) => ticksOf(skill.reaction[0] + dice() * (skill.reaction[1] - skill.reaction[0]));

export const newAgent = (slot: Slot, skill: Skill, dice: () => number): Agent => ({ slot, skill, dice, watch: createWatch(skill, dice), known: [], side: 1, seq: 1, free: 0, dodged: 0, job: "", planned: [], walls: new Map() });

/** A step or a roll, numbered when it is made so later ones always count higher. */
function step(agent: Agent, way: MoveInput, roll = false): Action {
  agent.seq += 1;
  return { type: roll ? "roll" : "move", ...way, seq: agent.seq };
}

/** Each seat takes the first special of every weapon it has made far enough, as the play script's player does at the bench by day. */
function withSpecials(world: World): World {
  const atBench: World = { ...world, players: world.players.map((each) => ({ ...each, ...WORKBENCH })) };
  const pick = (now: World, slot: Slot): World =>
    owedChoices(seatFarm(now.farm, slot)).reduce<World>((each, weapon) => applyAction(each, slot, { type: "choose", blueprint: specialsOf(weapon)[0] ?? "twinBolts" }), now);
  return { ...PLAYER_SLOTS.reduce<World>(pick, atBench), players: world.players, events: [] };
}

/** What the two players of a pair bring beyond what every average pair has by that round. */
export interface Brings {
  readonly skills?: Farm["skills"];
  /** Each one's level of the Pink Wobbler, which they swing at what comes close. */
  readonly toys?: readonly [number, number];
  /** What the farm owns that stands by itself: its turrets, moved to tonight's ways in before the pair takes over. Left out, it has none. */
  readonly turrets?: Farm["tech"];
}

/** The farm at dusk with these turrets of its own standing where the plan's pair puts them. Its walls stay in stock, for the pair to put up. */
const withTurrets = (farm: Farm, tech: Farm["tech"]): Farm => ({ ...settledAtDusk()({ ...farm, tech: { ...tech, bigCan: farm.tech.bigCan }, walls: 0 }), walls: farm.walls });

/** Dusk on round `day`: the gear and the full field an average pair has by then, tonight planned, both players at the house, each with their skill tree. */
export function nightWorld(day: number, seed: number, { skills = NO_POINTS, toys = [0, 0], turrets }: Brings = {}): World {
  const geared = { ...withToys(gearedFor(newFarm(seed), day), ...toys), skills };
  const [tonight, random] = planNight(geared);
  const dusk = { ...geared, tonight, random, phase: "dusk" as const, secondsLeft: DUSK_LEFT };
  // Owned and not standing, it would spend the dusk setting them down, which these hands cannot, and put up no wall.
  const farm = turrets ? withTurrets(dusk, turrets) : { ...dusk, tech: { ...dusk.tech, turret: 0 } };
  const players = [newPlayer(0, "Ann", bodyOfSeat(farm, 0)), newPlayer(1, "Bob", bodyOfSeat(farm, 1))].map((each) => ({ ...each, lag: LAG_TICKS, lagWanted: LAG_TICKS }));
  return withSpecials({ farm, players, shots: [], events: [] });
}

/** Looks for danger, and steps or rolls out of what it knows is about to hit. The hands wait until that is done. */
function watch(world: World, agent: Agent, me: Player, tick: number): World {
  if (tick % LOOK_TICKS !== 0) return world;
  agent.known = agent.watch(viewOf(world, tick));
  const way = wayOutOf(agent.known, me);
  if (!way || tick < agent.dodged) return world;
  const rolls = agent.dice() < agent.skill.rolls && me.stamina > ROLL_STAMINA;
  agent.planned.push({ at: tick + DODGE_TICKS, make: () => [step(agent, STILL)] });
  agent.dodged = tick + DODGE_TICKS + 1;
  agent.free = Math.max(agent.free, agent.dodged);
  return applyAction(world, agent.slot, step(agent, way, rolls));
}

function aimAt({ skill, dice }: Agent, me: Player, spot: Point): Action {
  const spread = () => (dice() + dice() + dice() - 1.5) * skill.aimError;
  const at = { x: spot.x + spread(), z: spot.z + spread() };
  return { type: "aim", angle: Math.atan2(at.z - me.z, at.x - me.x), distance: distance(me, at) };
}

/** Something to keep the aim on, for as long as it is there. */
type Follow = (view: View) => Point | undefined;

/** A moving player with the trigger down: goes round what hunts them with the aim on `follow`, until it is gone or `left` ticks are over. */
function sweep(world: World, agent: Agent, tick: number, left: number, follow: Follow): readonly Action[] {
  const view = viewOf(world, tick);
  const me = world.players.find(({ slot }) => slot === agent.slot);
  const spot = follow(view);
  if (!me || me.hp === 0 || !spot || left <= 0) {
    agent.free = Math.max(tick + REST_TICKS, agent.dodged);
    return [{ type: "shoot", down: false }];
  }
  const at = tick + TRACK_TICKS;
  agent.planned.push({ at, make: (then) => sweep(then, agent, at, left - TRACK_TICKS, follow) });
  const isDodging = tick < agent.dodged;
  return [aimAt(agent, me, spot), ...(isDodging ? [] : [step(agent, strafe(view, me, spot, agent.side, agent.known))])];
}

/** The play script's hands on the rules: a tool is in hand at once, a shot or a key is pressed now and let go later. */
function handsOn(start: World, agent: Agent, tick: number) {
  let world = start;
  let busy = REST_TICKS;
  const send = (action: Action) => {
    world = applyAction(world, agent.slot, action);
  };
  const mine = () => world.players.find(({ slot }) => slot === agent.slot);
  const later = (ticks: number, action: Action) => agent.planned.push({ at: tick + ticks, make: () => [action] });
  const nothing = () => Promise.resolve();
  const hands: Hands = {
    reaction: nothing, stop: nothing, walk: nothing, aim: nothing, rest: nothing,
    danger: () => null,
    walkTo: () => Promise.resolve(false),
    choose: () => Promise.resolve(false),
    checkBlocked: () => Promise.resolve(),
    aimedAt: () => null,
    click: (spot) => {
      const square = squareAt(spot);
      if (square !== null && mine()?.tool === "wall") send({ type: "place", item: "wall", square });
      busy += AIM_TICKS;
      return nothing();
    },
    take: (tool) => {
      if (mine()?.tool !== tool) {
        send({ type: "tool", tool });
        busy += TOOL_TICKS;
      }
      return Promise.resolve(mine()?.tool === tool);
    },
    fire: (spot, holdMs, follow) => {
      const me = mine();
      if (!me) return nothing();
      later(AIM_TICKS, { type: "shoot", down: true });
      if (agent.skill.strafes && follow) {
        if (agent.dice() < TURNS) agent.side = agent.side === 1 ? -1 : 1;
        const ticks = AIM_TICKS + ticksOf(SWEEP_SECONDS);
        sweep(world, agent, tick, ticks, follow).forEach(send);
        busy += ticks + TRACK_TICKS;
        return nothing();
      }
      send(aimAt(agent, me, spot));
      later(AIM_TICKS + ticksOf(holdMs / 1000), { type: "shoot", down: false });
      busy += AIM_TICKS + ticksOf(holdMs / 1000);
      return nothing();
    },
    key: (_code, holdMs) => {
      const held = ticksOf((holdMs ?? KEY_MS) / 1000);
      send({ type: "interact", down: true, tile: null, dish: null });
      later(held, { type: "interact", down: false, tile: null, dish: null });
      busy += held;
      return nothing();
    },
  };
  return { hands, world: () => world, busy: () => busy };
}

/** With nothing in sight: to where the next wave comes in, and wait. */
function idle(world: World, agent: Agent, me: Player, tick: number): World {
  const spot = waitSpot(viewOf(world, tick));
  agent.free = tick + IDLE_TICKS;
  return applyAction(world, agent.slot, step(agent, spot && distance(me, spot) > 1 ? toward(me, routeTo(me, spot).next) : STILL));
}

/** One step of the job at dusk or at night, as the play script works: a reaction when the job is new, a walk, and the deed once there. */
async function work(world: World, agent: Agent, me: Player, tick: number): Promise<World> {
  const view = viewOf({ ...world, farm: seatFarm(world.farm, agent.slot) }, tick);
  const isDusk = view.phase === "dusk";
  const job = isDusk ? duskJob(view, me, (way) => (agent.walls.get(way) ?? 0) >= MOST_TRIES) : nightJob(view, me, world.players.find(({ slot }) => slot !== agent.slot));
  if (!job) return idle(world, agent, me, tick);
  if (job.key !== agent.job) {
    agent.job = job.key;
    agent.free = tick + reaction(agent);
    return world;
  }
  if (distance(me, job.to) > job.near) {
    const corner = routeTo(me, job.to).next;
    agent.free = tick + ticksOf(Math.min(0.28, distance(me, job.to) / 4 + 0.06));
    return applyAction(world, agent.slot, step(agent, toward(me, distance(me, corner) < 0.3 ? job.to : corner)));
  }
  const on = handsOn(applyAction(world, agent.slot, step(agent, STILL)), agent, tick);
  await job.act(on.hands, view);
  const way = isDusk ? job.key.split(" ")[1] : undefined;
  if (way && job.key.startsWith("wall ")) agent.walls.set(way, (agent.walls.get(way) ?? 0) + 1);
  agent.free = tick + on.busy();
  return on.world();
}

/** What one player does this tick: what it planned earlier, a look for danger, and work if its hands are free. */
export async function act(world: World, agent: Agent, tick: number): Promise<World> {
  const due = agent.planned.filter(({ at }) => at <= tick);
  agent.planned = agent.planned.filter(({ at }) => at > tick);
  const done = due.reduce((each, { make }) => make(each).reduce((next, action) => applyAction(next, agent.slot, action), each), world);
  const me = done.players.find(({ slot }) => slot === agent.slot);
  if (!me || me.hp === 0) return done;
  const now = watch(done, agent, me, tick);
  return tick >= agent.free ? work(now, agent, me, tick) : now;
}

/** One whole night of round `day` on farm `seed`, fought by two players of this skill, each with what they bring. */
export async function playNight(day: number, seed: number, level: SkillLevel, brings?: Brings): Promise<NightResult> {
  let world = nightWorld(day, seed, brings);
  const dice = createDice(seed * 100 + day);
  const agents = PLAYER_SLOTS.map((slot) => newAgent(slot, SKILLS[level], dice));
  const planted = world.farm.tiles.filter(({ crop }) => crop).length;
  const seen: GameEvent[] = [];
  let night = world.farm.tonight;
  let began = -1;
  let walls = 0;
  let tick = 0;
  for (; tick < LONGEST_SECONDS * TICK_HZ && (began < 0 || world.farm.phase === "night"); tick += 1) {
    if (world.farm.phase === "night" && began < 0) {
      began = tick;
      walls = world.farm.structures.filter(({ kind }) => kind === "wall").length;
    }
    night = world.farm.tonight ?? night;
    const before = world.farm;
    world = { ...world, events: [] };
    for (const agent of agents) world = await act(world, agent, tick);
    world = stepWorld(world, 1 / TICK_HZ);
    // The book counts every tick, as on the server, and the night's stars are read off it.
    world = { ...world, farm: countTick(before, world.events, world.farm) };
    seen.push(...world.events);
  }
  const health = seen.reduce((sum, event) => sum + (event.type === "hurt" ? event.damage : 0), 0);
  const { lastNight } = world.farm.book;
  const stars = lastNight ? starCount(starsOf(lastNight)) : 0;
  return { day, kind: night?.kind ?? "swarm", elite: night?.elite !== undefined, planted, walls, crops: gone(world.farm), trampled: world.farm.report.trampled, health, downs: seen.filter(({ type }) => type === "downed").length, stars, seconds: (tick - began) / TICK_HZ };
}
