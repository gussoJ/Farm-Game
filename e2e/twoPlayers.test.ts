import { type Browser, expect, type Page, test } from "@playwright/test";
import { CLOSE_IDLE } from "../shared/protocol";
import { CAN_USES, CHOP_SECONDS, COOK_SECONDS, KITCHEN, PLAYER_SPEED, SPAWN_Z, START_SEEDS, WELL, WELL_REACH, WORKBENCH } from "../shared/tuning";
import { PLOTS } from "../shared/world";

/** The middle of plot A, with soil all around. */
const PLOT_A = PLOTS[0];

/** Headless Chrome reads back its own software-rendered frames and warns about it. Real browsers don't. */
const HEADLESS_NOISE = "GPU stall due to ReadPixels";

/** The overlay shows new positions once a second, so wait a little longer than that before trusting it. */
const OVERLAY_REFRESH_MS = 1200;
const CAMERA_SETTLE_MS = 1500;

/** Opens the title screen as a separate person and collects anything the console complains about. */
async function visit(browser: Browser, path: string, name: string, problems: string[] = []): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (!["error", "warning"].includes(message.type()) || message.text().includes(HEADLESS_NOISE)) return;
    problems.push(`${message.text()} ${message.location().url}`);
  });
  await page.goto(path);
  await page.getByLabel("Your name").fill(name);
  return page;
}

async function createFarm(browser: Browser, problems?: string[]): Promise<Page> {
  const page = await visit(browser, "/", "Ann", problems);
  await page.getByRole("button", { name: "Create a farm" }).click();
  await expect(page.locator("#status")).toHaveText("Waiting for your partner");
  return page;
}

/** Follows the invite link, which is simply the other player's address. */
async function followInvite(browser: Browser, host: Page, name: string, problems?: string[]): Promise<Page> {
  const { pathname, search } = new URL(host.url());
  const page = await visit(browser, pathname + search, name, problems);
  await page.getByRole("button", { name: "Join a farm" }).click();
  return page;
}

async function position(page: Page, who: "you" | "partner"): Promise<{ x: number; z: number }> {
  const text = await page.locator(`[data-row="${who}"]`).innerText();
  const [x, z] = text.replace(who, "").split(",").map(Number);
  return { x: x ?? NaN, z: z ?? NaN };
}

/** Close enough to a spot to count as there, in meters. */
const ARRIVED = 0.3;
/** Key presses on a busy machine last longer or shorter than asked, so a walk may need a few corrections. */
const WALK_ATTEMPTS = 4;

/**
 * Walks straight to a spot by holding each key for as long as the distance takes, then corrects until it is there.
 * Front to back first, then sideways. Fails where it stopped, so a missed spot is never mistaken for a missing prompt.
 */
async function walkTo(page: Page, goal: { x: number; z: number }): Promise<void> {
  let from = { x: NaN, z: NaN };
  for (let attempt = 0; attempt < WALK_ATTEMPTS; attempt += 1) {
    await page.waitForTimeout(OVERLAY_REFRESH_MS);
    from = await position(page, "you");
    if (Math.hypot(goal.x - from.x, goal.z - from.z) < ARRIVED) return;
    for (const [gap, back, forward] of [
      [goal.z - from.z, "KeyW", "KeyS"],
      [goal.x - from.x, "KeyA", "KeyD"],
    ] as const) {
      if (Math.abs(gap) < 0.2) continue;
      const key = gap < 0 ? back : forward;
      await page.keyboard.down(key);
      await page.waitForTimeout((Math.abs(gap) / PLAYER_SPEED) * 1000);
      await page.keyboard.up(key);
    }
  }
  await page.waitForTimeout(OVERLAY_REFRESH_MS);
  from = await position(page, "you");
  const off = Math.hypot(goal.x - from.x, goal.z - from.z);
  expect(off, `walked to ${goal.x.toFixed(1)}, ${goal.z.toFixed(1)} but stopped at ${from.x.toFixed(1)}, ${from.z.toFixed(1)}`).toBeLessThan(ARRIVED * 2);
}

async function openOverlay(page: Page): Promise<void> {
  await page.keyboard.press("F3");
  await expect(page.locator('[data-row="partner"]')).toContainText(",");
}

async function startDay(...pages: readonly Page[]): Promise<void> {
  for (const page of pages) await page.getByRole("button", { name: "Ready", exact: true }).click();
  for (const page of pages) await expect(page.locator("#clock")).toContainText("Day 1, daytime");
}

// The browser is shared between tests, so windows left open keep rendering and starve the next test.
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("player 2 sees player 1 walk, and both agree where they stopped", async ({ browser }) => {
  const problems: string[] = [];
  const one = await createFarm(browser, problems);
  const two = await followInvite(browser, one, "Bob", problems);
  await expect(one.locator("#status")).toHaveText("Bob is here");
  await expect(two.locator("#status")).toHaveText("Ann is here");
  await openOverlay(one);
  await openOverlay(two);
  const start = await position(two, "partner");

  await one.keyboard.down("KeyD");
  await expect.poll(async () => (await position(two, "partner")).x).toBeGreaterThan(start.x + 2);
  await one.keyboard.up("KeyD");

  await expect
    .poll(async () => {
      const seen = await position(two, "partner");
      const actual = await position(one, "you");
      return seen.x === actual.x && seen.z === actual.z;
    })
    .toBe(true);
  expect((await position(two, "partner")).z).toBe(start.z);
  expect(problems).toEqual([]);
});

test("a seed planted by one player uses up the farm's shared seeds for both", async ({ browser }) => {
  const one = await createFarm(browser);
  const two = await followInvite(browser, one, "Bob");
  await startDay(one, two);
  await openOverlay(one);
  const seeds = (page: Page) => page.locator("#tool-seeds output");
  const before = Number(await seeds(two).innerText());

  await walkTo(one, PLOT_A);
  const { width, height } = one.viewportSize() ?? { width: 1280, height: 720 };
  await one.mouse.move(width / 2, height / 2);
  await one.mouse.down();
  await one.mouse.move(width / 2 + 60, height / 2 + 60, { steps: 10 });
  await one.mouse.up();

  await expect.poll(async () => Number(await seeds(two).innerText())).toBeLessThan(before);
  // Several seeds can go in, one after another. Once nothing changes any more, both must show the same number.
  const counts = async () => [await seeds(one).innerText(), await seeds(two).innerText()];
  await expect(async () => {
    const earlier = await counts();
    await one.waitForTimeout(OVERLAY_REFRESH_MS);
    const now = await counts();
    expect(now).toEqual(earlier);
    expect(now[0]).toBe(now[1]);
  }).toPass();
});

test("a quick tap of E refills the watering can at the well", async ({ browser }) => {
  // Three walks, each with its corrections.
  test.setTimeout(60_000);
  const one = await createFarm(browser);
  const two = await followInvite(browser, one, "Bob");
  await startDay(one, two);
  await openOverlay(one);
  const water = one.locator("#tool-can output");

  // Plant and water whatever is in reach, so the can is no longer full.
  await walkTo(one, PLOT_A);
  const { width, height } = one.viewportSize() ?? { width: 1280, height: 720 };
  await one.mouse.move(width / 2 + 40, height / 2 + 40);
  // The camera drifts toward the pointer. Once it rests, both clicks land on the same tile.
  await one.waitForTimeout(CAMERA_SETTLE_MS);
  for (const tool of ["Digit1", "Digit2"]) {
    await one.keyboard.press(tool);
    await one.mouse.down();
    await expect(tool === "Digit1" ? one.locator("#tool-seeds output") : water).not.toHaveText(String(tool === "Digit1" ? START_SEEDS : CAN_USES));
    await one.mouse.up();
  }

  // Beside the well first, so the walk down to it does not run into it.
  const well = { x: WELL.x + WELL_REACH * 0.8, z: WELL.z };
  await walkTo(one, { x: well.x, z: PLOT_A.z });
  await walkTo(one, well);
  await expect(one.locator("#prompt")).toHaveText("E: Refill the can");
  await one.keyboard.press("KeyE");

  await expect(water).toHaveText(String(CAN_USES));
});

test("a crossbow one player makes costs the farm's shared carrots, and only its maker carries it", async ({ browser }) => {
  const one = await createFarm(browser);
  const two = await followInvite(browser, one, "Bob");
  await startDay(one, two);
  await openOverlay(one);
  const carrots = (page: Page) => page.locator("#stores").getByText(/^\d+$/).first();
  await expect(carrots(two)).toHaveText("4");

  await walkTo(one, { x: WORKBENCH.x + 1.6, z: WORKBENCH.z });
  await expect(one.locator("#prompt")).toHaveText("E: Make a Carrot Crossbow for 4 carrots");
  await one.keyboard.press("KeyE");

  for (const page of [one, two]) await expect(carrots(page)).toHaveText("0");
  await expect(one.getByRole("button", { name: /crossbow/i })).toBeVisible();
  await expect(two.getByRole("button", { name: /crossbow/i })).toHaveCount(0);
});

test("a third player is turned away, and gets in by itself once someone leaves", async ({ browser }) => {
  const one = await createFarm(browser);
  const two = await followInvite(browser, one, "Bob");
  await expect(two.locator("#status")).toHaveText("Ann is here");

  const three = await followInvite(browser, one, "Cat");
  await expect(three.locator("#lobby-message")).toContainText("already has two players");

  await two.context().close();
  await expect(three.locator("#status")).toHaveText("Ann is here");
});

test("a reload goes straight back to the same farm and the same seat", async ({ browser }) => {
  const one = await createFarm(browser);
  const two = await followInvite(browser, one, "Bob");
  await expect(one.locator("#status")).toHaveText("Bob is here");
  // Only a page that is on the farm goes back to it; on the live site Ann hears of Bob before Bob's own page is in.
  await expect(two.locator("#status")).toHaveText("Ann is here");

  await two.reload();

  await expect(two.locator("#status")).toHaveText("Ann is here");
  await expect(one.locator("#status")).toHaveText("Bob is here");
});

test("a code that nobody created is explained, and can be corrected", async ({ browser }) => {
  const page = await visit(browser, "/?farm=QQQQQQ", "Ann");
  await page.getByRole("button", { name: "Join a farm" }).click();

  await expect(page.locator("#lobby-message")).toContainText("No farm has this code");
  await expect(page.getByRole("button", { name: "Join a farm" })).toBeEnabled();
});

test("the bot joins as a partner, so one person can test alone", async ({ browser }) => {
  const page = await visit(browser, "/?bot=1", "Ann");
  await page.getByRole("button", { name: "Create a farm" }).click();
  await expect(page.locator("#status")).toHaveText("Bot is here");

  await page.getByRole("button", { name: "Ready", exact: true }).click();

  await expect(page.locator("#clock")).toContainText("Day 1, daytime");
});

test("a player paused for being away comes back with a key press", async ({ browser }) => {
  const page = await visit(browser, "/", "Ann");
  let pause = () => Promise.resolve();
  let pausedOnce = false;
  // Stands in for the server's idle cutoff, which takes ten minutes for real.
  await page.routeWebSocket(/parties/, (socket) => {
    socket.connectToServer();
    if (pausedOnce) return;
    pausedOnce = true;
    pause = () => socket.close({ code: CLOSE_IDLE });
  });
  await page.getByRole("button", { name: "Create a farm" }).click();
  await expect(page.locator("#status")).toHaveText("Waiting for your partner");
  await pause();
  await expect(page.locator("#status")).toContainText("Press any key to come back");

  await page.keyboard.press("KeyW");

  await expect(page.locator("#status")).toHaveText("Waiting for your partner");
});

test("two players cook the first day's soup together and put it in the crate", async ({ browser }) => {
  test.setTimeout(90_000);
  const cook = await createFarm(browser);
  const runner = await followInvite(browser, cook, "Bob");
  await startDay(cook, runner);
  await openOverlay(cook);
  await openOverlay(runner);
  const inFrontOf = ({ x, z }: { x: number; z: number }) => ({ x, z: z + 1 });
  const stove = inFrontOf(KITCHEN.stoves[0]);
  // The partner waits by the stove from the start, so the soup cannot burn while they walk over.
  await walkTo(runner, stove);

  // Across to the kitchen's side first, so the walk does not run into the well.
  await walkTo(cook, { x: KITCHEN.board.x, z: SPAWN_Z });
  await walkTo(cook, inFrontOf(KITCHEN.board));
  await expect(cook.locator("#prompt")).toContainText("Chop for Carrot Soup");
  await cook.keyboard.down("KeyE");
  // The sign keeps its last words while it fades, so this looks at whether it is up.
  await expect(cook.locator("#prompt")).not.toHaveClass(/shown/, { timeout: CHOP_SECONDS * 1000 + 5000 });
  await cook.keyboard.up("KeyE");
  await walkTo(cook, stove);
  await expect(cook.locator("#prompt")).toContainText("Put it on the stove");
  await cook.keyboard.press("KeyE");

  // The partner takes it off the stove, which proves both players share one kitchen.
  // Cooking counts game seconds. A busy test machine runs the server's ticks slower than real time, so allow twice as long.
  await expect(runner.locator("#prompt")).toContainText("Take the Carrot Soup", { timeout: COOK_SECONDS * 2000 + 5000 });
  await runner.keyboard.press("KeyE");
  await walkTo(runner, { x: stove.x, z: stove.z + 1 });
  await walkTo(runner, inFrontOf(KITCHEN.crate));
  await expect(runner.locator("#prompt")).toContainText("Put it in the crate");
  await runner.keyboard.press("KeyE");

  // The dish is in, and with empty hands the crate offers its shop instead.
  await expect(runner.locator("#prompt-text")).toHaveText("Open the shop");
});
