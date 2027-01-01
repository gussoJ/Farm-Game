// Plays the real game in the browser like a person, and writes down how the nights went. Run with `npm run play`.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { type Browser, type Page, test } from "@playwright/test";
import type { Phase } from "../../shared/state";
import { dayJob, type Job, shop, shopForSelf, shopForTurrets } from "./day";
import { type Eyes, watch } from "./eyes";
import { createHands, type Hands, sleep } from "./hands";
import { duskJob, nightJob, waitSpot } from "./night";
import { createNotes, type Notes } from "./notes";
import { createDice, type Options, readOptions, SKILLS } from "./options";
import { spendPoints } from "./skills";
import { turretJob } from "./turrets";

/** Looks at the farm this often, in ms. */
const LOOK_MS = 100;
/** Gives up on a job tried this many times with nothing changing. */
const MOST_TRIES = 4;
/** Stamina a roll needs, roughly. Below it the player walks out of the way. */
const ROLL_STAMINA = 30;
/** How long the morning's sign may take to come up, and to finish drawing once it has, in ms. */
const SIGN_UP_MS = 5000;
const SIGN_SETTLES_MS = 1300;
/** How long the farm may take to hear that a player is ready, in ms. */
const READY_HEARD_MS = 10_000;
const SIGNS = "#news.shown, #signs > .shown, #alarm:not(.unseen)";
/** Headless Chrome reads back its own frames and warns about it. Real browsers don't. */
const HEADLESS_NOISE = "GPU stall due to ReadPixels";

/** The job last worked on, how many times it was done without changing, and whether this step did it. */
interface Done {
  readonly key: string;
  readonly tries: number;
  readonly acted: boolean;
}

interface Player {
  readonly name: string;
  readonly page: Page;
  readonly eyes: Eyes;
  readonly notes: Notes;
  readonly hands: Hands;
  readonly dice: () => number;
}

/** Opens the title, starts watching, and creates or joins the farm. */
async function arrive(browser: Browser, name: string, path: string, button: string, options: Options, salt: number): Promise<Player> {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    localStorage.setItem("farm-settings", JSON.stringify({ quality: "low", effects: 0, music: 0 }));
  });
  const page = await context.newPage();
  const who = player(page, name.toLowerCase(), options, salt);
  await page.goto(path);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: button }).click();
  return who;
}

function player(page: Page, name: string, options: Options, salt: number): Player {
  const dice = createDice(options.seed * 31 + salt);
  const eyes = watch(page);
  const notes = createNotes(() => eyes.me()?.slot ?? null);
  page.on("pageerror", (error) => {
    notes.problem(error.message);
  });
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type()) && !message.text().includes(HEADLESS_NOISE)) notes.problem(message.text());
  });
  return { name, page, eyes, notes, dice, hands: createHands(page, eyes, notes, SKILLS[options.skill], dice) };
}

/** One person's whole run: mornings, days, dusks and nights until enough nights are over. */
async function play(who: Player, options: Options): Promise<void> {
  const { eyes, notes, hands, page } = who;
  let phase: Phase | null = null;
  let nights = 0;
  let lastLook = Date.now();
  let lastPicture = 0;
  let lastSigns = 0;
  let job: Done = { key: "", tries: 0, acted: false };
  const walls = new Map<string, number>();
  const pinged = new Set<number>();
  let bought: string | null = null;
  const stop = Date.now() + options.limit * 1000;
  while (nights < options.days && !eyes.closed() && Date.now() < stop) {
    const view = eyes.view();
    const me = eyes.me();
    const now = Date.now();
    if (!view || !me) {
      await sleep(LOOK_MS);
      continue;
    }
    notes.look(view, eyes.events(lastLook).map(({ event }) => event), me, now / 1000);
    lastLook = now;
    if (view.phase !== phase) {
      if (view.phase === "night") notes.nightFalls(view.day, view.night?.kind ?? "?", view.night?.waves ?? 0);
      if (phase === "night") nights += 1;
      if (view.phase === "dusk") walls.clear();
      if (view.phase === "dusk") notes.dayEnds(view, bought);
      const standing = view.structures.filter(({ kind }) => kind === "turret").length;
      process.stdout.write(`${who.name}: day ${view.day} ${view.phase}, money ${view.money}, health ${me.hp}, turrets standing ${standing}\n`);
      phase = view.phase;
      await hands.stop();
    }
    if (now - lastSigns > 1000) {
      lastSigns = now;
      notes.signs(await page.locator(SIGNS).allInnerTexts(), now / 1000);
    }
    if (options.pictureEvery > 0 && now - lastPicture > options.pictureEvery * 1000) {
      lastPicture = now;
      await page.screenshot({ path: `${options.out}/${who.name}-day${view.day}-${view.phase}-${Math.round(view.secondsLeft)}.png` });
    }
    if (view.phase === "morning") {
      bought = (await morning(who, options)) ?? bought;
      continue;
    }
    if (me.hp === 0) {
      await hands.stop();
      await sleep(LOOK_MS * 3);
      continue;
    }
    if (view.phase === "night" && (await dodge(who, options))) continue;
    if (view.phase === "night") await ping(who, pinged);
    const next = pick(who, walls);
    if (!next) {
      const spot = view.phase === "night" || view.phase === "dusk" ? waitSpot(view) : null;
      if (spot) await hands.walkTo(spot, 1);
      else await hands.stop();
      if (view.phase === "day") notes.idle(LOOK_MS * 3 / 1000);
      await sleep(LOOK_MS * 3);
      continue;
    }
    job = await work(who, next, job);
    const way = next.key.startsWith("wall ") ? next.key.split(" ")[1] : undefined;
    if (way && job.acted) walls.set(way, (walls.get(way) ?? 0) + 1);
  }
  // The run ends on its last morning, whose sign may still be coming up: that night's stars belong in the pictures too.
  if (options.pictureEvery > 0 && eyes.view()?.phase === "morning") await signPicture(who, options.out);
  if (eyes.drops() > 0) notes.problem(`the connection to the server dropped ${eyes.drops()} times${eyes.closed() ? " and did not come back" : ""}`);
  await hands.stop();
}

/** Picks what to do, skipping walls at a way in that has had its share. */
function pick(who: Player, walls: Map<string, number>): Job | null {
  const view = who.eyes.view();
  const me = who.eyes.me();
  if (!view || !me) return null;
  if (view.phase === "day") return dayJob(view, me);
  if (view.phase === "dusk") return turretJob(view, me) ?? duskJob(view, me, (id) => (walls.get(id) ?? 0) >= MOST_TRIES);
  return nightJob(view, me, who.eyes.partner());
}

/** One step of a job: a fresh reaction when the job is new, a walk, and the deed once there. */
async function work(who: Player, next: Job, last: Done): Promise<Done> {
  const isNew = next.key !== last.key;
  if (isNew) await who.hands.reaction();
  if (!(await who.hands.walkTo(next.to, next.near))) return { key: next.key, tries: isNew ? 0 : last.tries, acted: false };
  const view = who.eyes.view();
  const before = Date.now();
  if (view) await next.act(who.hands, view);
  await who.hands.rest(LOOK_MS * 2);
  const slot = who.eyes.me()?.slot;
  // Anything the game said this player did counts as the deed working.
  const worked = who.eyes.events(before).some(({ event }) => "slot" in event && event.slot === slot);
  const tries = worked ? 0 : (isNew ? 0 : last.tries) + 1;
  if (tries === MOST_TRIES) who.notes.failed(Date.now() / 1000, next.key);
  return { key: next.key, tries, acted: true };
}

/** Steps or rolls out of an attack it knows of. True if it dodged. */
async function dodge({ eyes, hands, dice }: Player, options: Options): Promise<boolean> {
  const way = hands.danger();
  if (!way) return false;
  await hands.walk(way);
  if (dice() < SKILLS[options.skill].rolls && (eyes.me()?.stamina ?? 0) > ROLL_STAMINA) await hands.key("Space");
  await sleep(350);
  await hands.stop();
  return true;
}

/** Points at the first enemy of a wave it sees and pings it, so the partner knows. */
async function ping(who: Player, pinged: Set<number>): Promise<void> {
  const view = who.eyes.view();
  const wave = view?.night?.next ?? 0;
  const seen = view?.slugs[0] ?? view?.crows[0] ?? view?.beetles[0] ?? view?.spitters[0];
  if (!seen || pinged.has(wave)) return;
  pinged.add(wave);
  await who.hands.reaction();
  await who.hands.aim(seen);
  await who.hands.key("KeyF");
}

/** The morning's sign once it is up, one file a morning, so every night's stars can be looked at. */
async function signPicture({ page, name, eyes }: Player, out: string): Promise<void> {
  const path = `${out}/${name}-day${eyes.view()?.day ?? 0}-morning-sign.png`;
  const ready = page.locator("#ready");
  if (existsSync(path)) return;
  await ready.waitFor({ timeout: SIGN_UP_MS }).catch(() => undefined);
  await sleep(SIGN_SETTLES_MS);
  // The partner may have started the day meanwhile, and a picture of the field is no picture of the sign.
  if (await ready.isVisible()) await page.screenshot({ path });
}

/** Buys one sensible thing for the farm and one for this player, spends its skill points if it is to, then says it is ready. */
async function morning(who: Player, { pictureEvery, points, out }: Options): Promise<string | null> {
  const ready = who.page.locator("#ready");
  // Asked afresh: the day may have begun since the loop last looked, and a shop that has closed fails the run.
  const view = who.eyes.view();
  if (view?.phase !== "morning" || who.eyes.me()?.ready || !(await ready.isVisible())) {
    await sleep(LOOK_MS * 3);
    return null;
  }
  await who.hands.reaction();
  if (pictureEvery > 0) await signPicture(who, out);
  const skills = points > 0 ? await spendPoints(who.page, view) : [];
  // One shopper is enough for the farm: two would spend its shared money twice on the same thing. Gear is each player's own.
  const forFarm = who.name === "ann" ? await shop(who.page, view) : null;
  const turrets = who.name === "ann" ? await shopForTurrets(who.page, who.eyes.view) : null;
  const forSelf = await shopForSelf(who.page, who.name === "ann" ? "blueprint" : "wear");
  const bought = [forFarm, turrets, forSelf, skills.length > 0 ? `the skills ${skills.join(", ")}` : null].filter((each) => each !== null).join(" and ") || null;
  if (bought) await sleep(400);
  await ready.click();
  // Until the farm has heard it: on a slow machine the loop came back first and shopped a second time, in a shop that closed meanwhile.
  const until = Date.now() + READY_HEARD_MS;
  while (who.eyes.view()?.phase === "morning" && !who.eyes.me()?.ready && Date.now() < until) await sleep(LOOK_MS);
  return bought;
}

/** Each run's own folder under the one asked for, named by when it started, so a new run never overwrites an old one. */
const runFolder = (out: string): string => `${out}/${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}`;

test("play", async ({ browser }) => {
  const asked = readOptions();
  const options = { ...asked, out: runFolder(asked.out) };
  mkdirSync(options.out, { recursive: true });
  const first = await arrive(browser, "Ann", options.pages === 1 ? "/?bot=1" : "/", "Create a farm", options, 1);
  const players = [first];
  if (options.pages === 2) {
    while (!first.eyes.view()) await sleep(LOOK_MS);
    const { pathname, search } = new URL(first.page.url());
    players.push(await arrive(browser, "Bob", pathname + search, "Join a farm", options, 2));
  }
  await Promise.all(players.map((each) => play(each, options)));
  const log = players.map(({ name, notes }) => `${name}, ${options.skill}, from day ${options.startDay}, seed ${options.seed}:\n${notes.summary()}`).join("\n\n");
  writeFileSync(`${options.out}/play-log.txt`, `${log}\n`);
  process.stdout.write(`\n${log}\n\nPictures and log: ${options.out}\n`);
});
