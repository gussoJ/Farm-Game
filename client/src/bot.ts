import { isReady, tileCenter } from "../../shared/field";
import { type Axis, distance, type MoveInput, nearest, type Point, type Tool, total } from "../../shared/state";
import { SHOOTER, WELL } from "../../shared/tuning";
import { type FarmClient, joinFarm, wouldWork } from "./net/farmClient";

const THINK_MS = 150;
/** How far the bot lets its partner get before following, in meters. */
const FOLLOW_DISTANCE = 3.5;
/** Close enough to a goal to stop walking, in meters. */
const CLOSE_ENOUGH = 1.2;

/**
 * A simple partner for testing alone, switched on with `?bot=1`. It joins like any other player:
 * follows, waters nearby crops, shoots nearby slugs and revives. It has no special powers.
 */
export function startBot(code: string, signal: AbortSignal): void {
  const bot = joinFarm({
    code,
    identity: { token: crypto.randomUUID(), name: "Bot" },
    create: false,
    onStatus: () => undefined,
    signal,
  });
  let seq = 1_000_000;
  let walking: MoveInput = { x: 0, z: 0 };
  let tool: Tool | null = null;
  let firing = false;

  const hold = (next: Tool) => {
    if (tool === next) return;
    tool = next;
    bot.send({ type: "tool", tool: next });
  };
  const fire = (down: boolean) => {
    if (firing === down) return;
    firing = down;
    bot.send({ type: "shoot", down });
  };
  const walk = (from: Point, to: Point | null) => {
    const axis = (gap: number): Axis => (Math.abs(gap) < 0.3 ? 0 : gap > 0 ? 1 : -1);
    const arrived = !to || distance(from, to) < CLOSE_ENOUGH;
    const next: MoveInput = arrived ? { x: 0, z: 0 } : { x: axis(to.x - from.x), z: axis(to.z - from.z) };
    if (next.x === walking.x && next.z === walking.z) return;
    walking = next;
    seq += 1;
    bot.send({ type: "move", ...next, seq });
  };

  const thinking = setInterval(() => {
    think(bot, { hold, fire, walk });
  }, THINK_MS);
  signal.addEventListener("abort", () => {
    clearInterval(thinking);
  });
}

interface Body {
  readonly hold: (tool: Tool) => void;
  readonly fire: (down: boolean) => void;
  readonly walk: (from: Point, to: Point | null) => void;
}

function think(bot: FarmClient, { hold, fire, walk }: Body): void {
  const view = bot.view();
  const self = bot.self();
  const partner = bot.partner();
  if (!view || !self) return;
  if (view.phase === "morning") {
    walk(self, null);
    // Waits for the person to press Ready first, so they can read the morning summary.
    if (partner?.ready && !self.ready) bot.send({ type: "ready", ready: true });
    return;
  }
  if (partner?.hp === 0) {
    fire(false);
    walk(self, partner);
    if (!self.reviving && wouldWork(view, self, { type: "interact", down: true, tile: null, dish: null })) {
      bot.send({ type: "interact", down: true, tile: null, dish: null });
    }
    return;
  }

  const slug = nearest(self, view.slugs);
  if (slug && total(view.byproducts) > 0 && distance(self, slug) < SHOOTER.range) {
    hold("shooter");
    bot.send({ type: "aim", angle: Math.atan2(slug.z - self.z, slug.x - self.x), distance: distance(self, slug) });
    fire(true);
    return;
  }
  fire(false);

  const tiles = view.tiles.map((tile, index) => ({ ...tileCenter(index), tile, index }));
  const thirsty = nearest(self, tiles.filter(({ tile }) => tile.crop && !tile.watered && !isReady(tile)));
  if (thirsty && view.phase !== "night") {
    if (self.water === 0) {
      walk(self, { x: WELL.x + 1.6, z: WELL.z + 1.6 });
      if (wouldWork(view, self, { type: "interact", down: true, tile: null, dish: null })) {
        bot.send({ type: "interact", down: true, tile: null, dish: null });
      }
      return;
    }
    hold("can");
    walk(self, thirsty);
    const pour = { type: "use", tool: "can", tile: thirsty.index } as const;
    if (wouldWork(view, self, pour)) bot.send(pour);
    return;
  }
  walk(self, partner && distance(self, partner) > FOLLOW_DISTANCE ? partner : null);
}
