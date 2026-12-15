import { type Browser, expect, type Page, test } from "@playwright/test";
import { CLOSE_IDLE } from "../shared/protocol";

/** Headless Chrome reads back its own software-rendered frames and warns about it. Real browsers don't. */
const HEADLESS_NOISE = "GPU stall due to ReadPixels";

/** A fresh farm for each test, so runs never meet each other. */
function newFarmCode(): string {
  return Array.from({ length: 6 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join("");
}

/** Opens the farm as a separate person and collects anything the console complains about. */
async function join(browser: Browser, code: string, problems: string[]): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (!["error", "warning"].includes(message.type()) || message.text().includes(HEADLESS_NOISE)) return;
    problems.push(`${message.text()} ${message.location().url}`);
  });
  await page.goto(`/?farm=${code}`);
  return page;
}

async function position(page: Page, who: "you" | "partner"): Promise<{ x: number; z: number }> {
  const text = await page.locator(`[data-row="${who}"]`).innerText();
  const [x, z] = text.replace(who, "").split(",").map(Number);
  return { x: x ?? NaN, z: z ?? NaN };
}

// The browser is shared between tests, so windows left open keep rendering and starve the next test.
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("player 2 sees player 1 walk, and both agree where they stopped", async ({ browser }) => {
  const problems: string[] = [];
  const code = newFarmCode();
  const one = await join(browser, code, problems);
  await expect(one.locator("#status")).toHaveText("Waiting for your partner");
  const two = await join(browser, code, problems);
  for (const page of [one, two]) {
    await expect(page.locator("#status")).toHaveText("Your partner is here");
    await page.keyboard.press("F3");
    await expect(page.locator('[data-row="partner"]')).not.toContainText("away");
  }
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

test("a third player is turned away, and gets in by itself once someone leaves", async ({ browser }) => {
  const code = newFarmCode();
  const one = await join(browser, code, []);
  const two = await join(browser, code, []);
  await expect(two.locator("#status")).toHaveText("Your partner is here");

  const three = await join(browser, code, []);
  await expect(three.locator("#status")).toHaveText("This farm already has two players");

  await two.context().close();
  await expect(one.locator("#status")).toHaveText("Waiting for your partner");
  await expect(three.locator("#status")).toHaveText("Your partner is here");
});

test("a player paused for being away comes back with a key press", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  let pausedOnce = false;
  // Stands in for the server's idle cutoff, which takes ten minutes for real.
  await page.routeWebSocket(/parties/, (socket) => {
    if (pausedOnce) {
      socket.connectToServer();
      return;
    }
    pausedOnce = true;
    void socket.close({ code: CLOSE_IDLE });
  });
  await page.goto(`/?farm=${newFarmCode()}`);
  await expect(page.locator("#status")).toContainText("Press any key to come back");

  await page.keyboard.press("KeyW");

  await expect(page.locator("#status")).toHaveText("Waiting for your partner");
});
