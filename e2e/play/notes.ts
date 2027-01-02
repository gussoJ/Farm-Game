// What the player writes down while it plays: a few numbers per night, and anything that looked wrong.
import { starsOf } from "../../shared/book";
import { gone } from "../../shared/counting";
import type { View } from "../../shared/snapshot";
import { STAR_NAMES } from "../../shared/stars";
import { distance, type GameEvent, type Point, type Slot } from "../../shared/state";
import { ROW_LENGTH } from "../../shared/tuning";

/** An enemy closer than this counts as something to do, in meters. */
const NEAR = 15;
/** An enemy that moved less than this in STUCK_SECONDS is stuck, in meters. */
const STILL = 0.1;
const STUCK_SECONDS = 5;
/** A hit with no warning this recent is a hit out of nowhere, in seconds. */
const WARNED_WITHIN = 2.5;
/** A sign on screen longer than this has stayed too long, in seconds. */
const SIGN_SECONDS = 20;
/** Acts in which an enemy stands still on purpose. */
const RESTING = new Set(["eat", "peck", "windup", "recover", "hurt", "scrape", "raise", "slam", "open", "flipped", "swell", "spit", "dig", "rise", "blink", "bite"]);
const WARNING_ACTS = new Set(["windup", "lunge", "mark", "dive", "scrape", "charge", "raise", "swell", "rise", "blink"]);
const WARNINGS = new Set(["windup", "lunged", "marked", "dived", "scraped", "raised", "swelled", "surfaced"]);

export interface Night {
  readonly day: number;
  readonly kind: string;
  readonly waves: number;
  hpLost: number;
  partnerHpLost: number;
  /** Eaten or carried off as it happens; with the morning's report, trampled ones and the queen's too. */
  cropsLost: number;
  /** Those of them trampled because both were down, once the morning after has come. */
  trampled: number;
  dodges: number;
  perfect: number;
  finishes: number;
  kills: number;
  downs: number;
  seconds: number;
  quiet: number;
  stuck: number;
  /** The stars earned, by name, once the morning after has come. */
  stars: readonly string[] | null;
}

const STAR_TITLES = { field: "Field", standing: "Standing", craft: "Craft" } as const;

/** The stars of the night that just ended, read off the book the morning brings. */
function starsIn({ phase, day, book }: View, ended: Night): readonly string[] | null {
  if (phase !== "morning" || day <= ended.day || !book.lastNight) return null;
  const stars = starsOf(book.lastNight);
  return STAR_NAMES.filter((name) => stars[name].earned).map((name) => STAR_TITLES[name]);
}

/** Phase 3 work done by this player in a day. */
interface Work {
  made: number;
  spread: number;
  guards: number;
  rows: number;
  good: number;
}

const NO_WORK: Readonly<Work> = { made: 0, spread: 0, guards: 0, rows: 0, good: 0 };

interface Still extends Point {
  readonly since: number;
}

const round = (value: number) => Math.round(value);

export function createNotes(slot: () => Slot | null) {
  const nights: Night[] = [];
  const odd: string[] = [];
  const oddKeys = new Set<string>();
  const still = new Map<string, Still>();
  const warned = new Map<number, number>();
  const signs = new Map<string, number>();
  const problems: string[] = [];
  let idle = 0;
  let last: number | null = null;
  const night = (): Night | undefined => nights.at(-1);
  const note = (key: string, text: string) => {
    if (oddKeys.has(key)) return;
    oddKeys.add(key);
    odd.push(text);
  };
  const days: string[] = [];
  let work: Work = { ...NO_WORK };
  let started: number | null = null;
  let phase = "";
  /** When something happened, as a player would say it: the day or night, and seconds into the run. */
  const clock = (at: number) => `${phase} ${night()?.day ?? days.length + 1}, ${round(at - (started ?? at))} s in`;

  function enemies(view: View, at: number): void {
    const all = [
      ...view.slugs.map((each) => ({ ...each, kind: "slug" })),
      ...view.crows.map((each) => ({ ...each, kind: "crow" })),
      ...view.beetles.map((each) => ({ ...each, kind: "beetle" })),
      ...view.spitters.map((each) => ({ ...each, kind: "spitter" })),
      ...view.moles.map((each) => ({ ...each, kind: "mole" })),
      ...view.harvesters.map((each) => ({ ...each, kind: "harvester" })),
    ];
    for (const enemy of all) {
      if (WARNING_ACTS.has(enemy.act)) warned.set(enemy.id, at);
      const before = still.get(`${enemy.kind} ${enemy.id}`);
      const isResting = RESTING.has(enemy.act) || (enemy.staggered ?? 0) > 0;
      if (!before || distance(before, enemy) > STILL || isResting) still.set(`${enemy.kind} ${enemy.id}`, { x: enemy.x, z: enemy.z, since: at });
      else if (at - before.since > STUCK_SECONDS && view.phase === "night") {
        const key = `stuck ${enemy.kind} ${enemy.id}`;
        if (!oddKeys.has(key)) {
          const tonight = night();
          if (tonight) tonight.stuck += 1;
        }
        note(key, `${clock(at)}: ${enemy.kind} ${enemy.id} did not move for 5 s at ${enemy.x.toFixed(1)}, ${enemy.z.toFixed(1)} (${enemy.act})`);
      }
    }
  }

  function events(list: readonly GameEvent[], at: number): void {
    const me = slot();
    const tonight = night();
    for (const event of list) {
      if (WARNINGS.has(event.type) && "id" in event && event.id !== null) warned.set(event.id, at);
      if (!tonight) continue;
      if (event.type === "hurt" && event.slot === me) {
        tonight.hpLost += event.damage;
        if (at - (warned.get(event.by) ?? -Infinity) > WARNED_WITHIN) note(`hurt ${event.by} ${round(at)}`, `${clock(at)}: hurt for ${event.damage} by enemy ${event.by} with no warning seen`);
      }
      if (event.type === "hurt" && event.slot !== me) tonight.partnerHpLost += event.damage;
      if (event.type === "rolled" && event.slot === me) tonight.dodges += 1;
      if (event.type === "perfectDodge" && event.slot === me) tonight.perfect += 1;
      if (event.type === "finish" && event.slot === me) tonight.finishes += 1;
      if (event.type === "killed" && event.slot === me) tonight.kills += 1;
      if (event.type === "downed" && event.slot === me) tonight.downs += 1;
      if (event.type === "eaten" || event.type === "escaped") tonight.cropsLost += 1;
    }
  }

  /** Compost, guard plants, rows and good crops among one look's events. A row comes up in one go, so its picks arrive together. */
  function farmWork(view: View, list: readonly GameEvent[]): void {
    const mine = list.filter((event) => "slot" in event && event.slot === slot());
    const picked = mine.filter((event) => event.type === "harvested");
    work = {
      made: work.made + mine.filter((event) => event.type === "composted").length,
      spread: work.spread + mine.filter((event) => event.type === "fed").length,
      guards: work.guards + mine.filter((event) => event.type === "planted" && view.tiles[event.tile]?.guard).length,
      rows: work.rows + (picked.length >= ROW_LENGTH ? 1 : 0),
      good: work.good + picked.filter((event) => event.quality !== "normal").length,
    };
  }

  return {
    nightFalls(day: number, kind: string, waves: number): void {
      nights.push({ day, kind, waves, hpLost: 0, partnerHpLost: 0, cropsLost: 0, trampled: 0, dodges: 0, perfect: 0, finishes: 0, kills: 0, downs: 0, seconds: 0, quiet: 0, stuck: 0, stars: null });
    },
    /** Called a few times a second with the latest view, the events since the last call, and where the player is. */
    look(view: View, list: readonly GameEvent[], self: Point, at: number): void {
      const step = last === null ? 0 : at - last;
      last = at;
      started ??= at;
      phase = view.phase;
      enemies(view, at);
      events(list, at);
      farmWork(view, list);
      const tonight = night();
      if (tonight && !tonight.stars) tonight.stars = starsIn(view, tonight);
      if (tonight && view.phase === "morning" && view.day > tonight.day) {
        tonight.cropsLost = gone(view);
        tonight.trampled = view.report.trampled;
      }
      if (view.phase !== "night" || !tonight) return;
      tonight.seconds += step;
      const isNear = [...view.slugs, ...view.crows].some((each) => !each.full && distance(each, self) < NEAR) || [...view.beetles, ...view.spitters, ...view.moles, ...view.harvesters].some((each) => distance(each, self) < NEAR);
      if (!isNear) tonight.quiet += step;
    },
    /** At dusk: how the day went, and what was bought that morning. */
    dayEnds(view: View, bought: string | null): void {
      const { report } = view;
      const met = report.orderMet === null ? "not settled" : report.orderMet ? "met" : "missed";
      const done = `compost made ${work.made}, spread ${work.spread}; guard plants ${work.guards}; rows ${work.rows}; good crops ${work.good}.`;
      days.push(`Day ${view.day}: order ${met}, earned ${report.earned} + ${report.tips} tips, harvested ${report.harvested}, ${view.tiles.filter(({ crop }) => crop).length} tiles planted, bought ${bought ?? "nothing"}; ${done}`);
      work = { ...NO_WORK };
    },
    idle(seconds: number): void {
      idle += seconds;
    },
    blocked(at: number, where: Point): void {
      note(`blocked ${round(where.x)} ${round(where.z)}`, `${clock(at)}: walking, but held at ${where.x.toFixed(1)}, ${where.z.toFixed(1)} with nothing seen in the way`);
    },
    /** A job done again and again with nothing changing: the game did not take it, or the player cannot reach it. */
    failed(at: number, job: string): void {
      note(`failed ${job}`, `${clock(at)}: tried "${job}" 4 times and nothing changed`);
    },
    /** The texts of every sign on screen now. */
    signs(texts: readonly string[], at: number): void {
      for (const text of signs.keys()) if (!texts.includes(text)) signs.delete(text);
      for (const text of texts) {
        const since = signs.get(text) ?? at;
        signs.set(text, since);
        if (at - since > SIGN_SECONDS) note(`sign ${text}`, `${clock(at)}: the sign "${text.slice(0, 80)}" has been up for over 20 s`);
      }
    },
    problem(text: string): void {
      problems.push(text);
    },
    nights: (): readonly Night[] => nights,
    summary(): string {
      const counted = nights.flatMap(({ stars }) => (stars ? [stars] : []));
      const lines = nights.map(
        (each) =>
          `Night ${each.day}, ${each.kind}, ${each.waves} waves: stars ${each.stars ? each.stars.join(", ") || "none" : "not counted"}; lost ${each.hpLost} health (partner ${each.partnerHpLost}), ${each.cropsLost} crops (${each.trampled} trampled); ` +
          `${each.dodges} dodges, ${each.perfect} perfect; ${each.finishes} finishes, ${each.kills} kills, down ${each.downs} times; ` +
          `${round(each.quiet)} of ${round(each.seconds)} s with no enemy within 15 m; ${each.stuck} stuck enemies.`,
      );
      return [
        ...days,
        ...lines,
        `Three stars on ${counted.filter((stars) => stars.length === STAR_NAMES.length).length} of ${counted.length} nights counted.`,
        `By day: ${round(idle)} s with nothing to do.`,
        `Console errors and warnings: ${problems.length}.${problems.length ? ` First: ${problems[0]?.slice(0, 200)}` : ""}`,
        odd.length ? "Odd things:" : "Odd things: none.",
        ...odd.slice(0, 20).map((each) => `- ${each}`),
        ...(odd.length > 20 ? [`- and ${odd.length - 20} more`] : []),
      ].join("\n");
    },
  };
}

export type Notes = ReturnType<typeof createNotes>;
