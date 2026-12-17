/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { type Browser, expect, type Page, test } from "@playwright/test";

/** Headless Chrome reads back its own software-rendered frames and warns about it. Real browsers don't. */
const HEADLESS_NOISE = "GPU stall due to ReadPixels";
const VISITS = 4;

interface Running {
  readonly sockets: number;
  readonly timers: number;
  readonly frames: number;
  readonly handlers: number;
}

declare global {
  interface Window {
    running: { readonly sockets: Set<WebSocket>; readonly timers: Set<number>; readonly frames: Set<number> };
  }
}

/** Keeps a list of everything that could be left running, except the dev server's own connection. Installed before the game's code. */
function watchLeftovers(): void {
  const sockets = new Set<WebSocket>();
  const timers = new Set<number>();
  const frames = new Set<number>();
  window.running = { sockets, timers, frames };
  window.WebSocket = class extends WebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      if (String(url).includes("/parties/")) sockets.add(this);
    }
  };
  const every = window.setInterval.bind(window);
  const stop = window.clearInterval.bind(window);
  const next = window.requestAnimationFrame.bind(window);
  window.setInterval = ((run: TimerHandler, ms?: number) => {
    const id = every(run, ms);
    timers.add(id);
    return id;
  }) as typeof window.setInterval;
  window.clearInterval = (id) => {
    stop(id);
    timers.delete(Number(id));
  };
  window.requestAnimationFrame = (draw) => {
    const id = next((now) => {
      frames.delete(id);
      draw(now);
    });
    frames.add(id);
    return id;
  };
}

/** What is running now. Handlers are counted by the browser itself, on everything that outlives a game. */
async function running(page: Page): Promise<Running> {
  const inspector = await page.context().newCDPSession(page);
  let handlers = 0;
  for (const expression of ["window", "document", "document.body", "document.querySelector('#game')", "document.querySelector('#ready')"]) {
    const { result } = await inspector.send("Runtime.evaluate", { expression });
    const { listeners } = await inspector.send("DOMDebugger.getEventListeners", { objectId: result.objectId ?? "" });
    handlers += listeners.length;
  }
  await inspector.detach();
  const counts = await page.evaluate(() => ({
    sockets: [...window.running.sockets].filter((socket) => socket.readyState !== WebSocket.CLOSED).length,
    timers: window.running.timers.size,
    frames: window.running.frames.size,
  }));
  return { ...counts, handlers };
}

async function visit(browser: Browser, path: string, problems: string[]): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type()) && !message.text().includes(HEADLESS_NOISE)) problems.push(message.text());
  });
  await page.addInitScript(watchLeftovers);
  await page.goto(path);
  await page.getByLabel("Your name").fill("Ann");
  return page;
}

async function leave(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Leave the farm" }).click();
  await expect(page.getByRole("button", { name: "Create a farm" })).toBeVisible();
}

test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("entering and leaving farms over and over leaves nothing running", async ({ browser }) => {
  const problems: string[] = [];
  const page = await visit(browser, "/?bot=1", problems);
  const onTitle = await running(page);
  let inFarm: Running | null = null;

  for (let round = 0; round < VISITS; round += 1) {
    // Goes back to the same farm every other time.
    await page.getByRole("button", { name: round % 2 ? "Join a farm" : "Create a farm" }).click();
    await expect(page.locator("#status")).toHaveText("Bot is here");
    inFarm ??= await running(page);
    expect(await running(page)).toEqual(inFarm);
    await page.keyboard.press("F3");
    await expect(page.locator("#debug")).toBeVisible();

    await leave(page);

    await expect.poll(() => running(page)).toEqual(onTitle);
    await expect(page.locator("#hud")).toBeHidden();
  }
  expect(onTitle).toMatchObject({ sockets: 0, frames: 1 });
  expect(inFarm).toMatchObject({ sockets: 2, frames: 1 });
  expect(problems).toEqual([]);
});

test("a wrong code followed by a right one leaves one F3 overlay, not two that cancel out", async ({ browser }) => {
  const host = await visit(browser, "/", []);
  await host.getByRole("button", { name: "Create a farm" }).click();
  await expect(host.locator("#status")).toHaveText("Waiting for your partner");
  const code = new URL(host.url()).searchParams.get("farm") ?? "";
  const page = await visit(browser, "/", []);
  const onTitle = await running(page);

  await page.getByLabel("Farm code").fill("QQQQQQ");
  await page.getByRole("button", { name: "Join a farm" }).click();
  await expect(page.locator("#lobby-message")).toContainText("No farm has this code");
  await expect.poll(() => running(page)).toEqual(onTitle);

  await page.getByLabel("Farm code").fill(code);
  await page.getByRole("button", { name: "Join a farm" }).click();
  await expect(page.locator("#status")).toHaveText("Ann is here");
  await page.keyboard.press("F3");

  await expect(page.locator("#debug")).toBeVisible();
});

test("opening the settings lets go of a held key, and keys do not reach the farm until they close", async ({ browser }) => {
  const problems: string[] = [];
  const page = await visit(browser, "/", problems);
  const sent: string[] = [];
  page.on("websocket", (socket) => socket.on("framesent", ({ payload }) => {
    if (!String(payload).includes('"ping"')) sent.push(String(payload));
  }));
  await page.getByRole("button", { name: "Create a farm" }).click();
  await expect(page.locator("#status")).toHaveText("Waiting for your partner");
  await page.keyboard.down("KeyD");
  await expect.poll(() => sent.at(-1)).toContain('"x":1');

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await expect.poll(() => sent.at(-1)).toContain('"x":0');
  const before = sent.length;
  for (const key of ["KeyW", "Digit2", "KeyE", "KeyQ"]) await page.keyboard.press(key);
  await page.mouse.move(20, 400);
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.mouse.up();
  expect(sent).toHaveLength(before);

  await page.keyboard.up("KeyD");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden();
  await page.keyboard.press("Digit2");
  await expect.poll(() => sent.at(-1)).toContain('"tool":"can"');
  expect(problems).toEqual([]);
});

test("settings work by keyboard alone, stay inside the screen, and are remembered", async ({ browser }) => {
  const problems: string[] = [];
  const page = await visit(browser, "/", problems);
  const opener = page.getByRole("button", { name: "Settings" });
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("button", { name: "Done" })).toBeFocused();

  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Home");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowLeft");

  const saved = { music: 0.65, effects: 0, shake: false, quality: "medium" };
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("farm-settings") ?? "{}") as unknown)).toEqual(saved);
  for (let press = 0; press < 8; press += 1) {
    await page.keyboard.press("Tab");
    // Past the last control, focus may rest on the page itself before it comes round again.
    expect(await page.evaluate(() => document.activeElement?.matches("#settings *, body"))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();

  await page.reload();
  await opener.click();
  await expect(dialog.getByRole("slider", { name: "Music volume" })).toHaveValue("0.65");
  await expect(dialog.getByRole("switch", { name: "Screen shake" })).not.toBeChecked();
  await expect(dialog.getByRole("radio", { name: "Medium" })).toBeChecked();
  await expect(dialog.getByText("Leave the farm")).toBeHidden();
  expect(problems).toEqual([]);
});

test("the credits close with Escape, give focus back, and open their links safely in a new tab", async ({ browser }) => {
  const page = await visit(browser, "/", []);
  const opener = page.getByRole("button", { name: "Credits" });
  await opener.click();
  const links = page.getByRole("dialog", { name: "Credits" }).getByRole("link");

  await expect(links).toHaveText(["Quaternius", "Menu Music", "Creepy Forest", "Baloo 2", "Figtree", "three.js", "PartyServer", "ZzFX"]);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});
