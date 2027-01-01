// What a player's own body does to the pests it meets on the way: Sweep in a dodge and Shoulder in a sprint (docs/SKILLS.md, section 3).
import { finish } from "./actions";
import { finishable, strikeEnemy } from "./hits";
import { isSprinting } from "./movement";
import { bodyIn } from "./skills";
import { asSeat, distance, type GameEvent, type Gun, nearest, type Player, type Slot, type World } from "./state";
import { PLAYER_RADIUS, SKILLS, SLUG, SPITTER, TICK_HZ } from "./tuning";

const { poise, push, everySeconds } = SKILLS.knacks.shoulder;
/** A shove is a hit without damage, so everything a hit does but the hurt follows: a thief lets go, and the pest minds who did it. */
const SHOVE: Gun = { damage: 0, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0, poise, push };

/** With Sweep, a dodge kicks every stunned pest it passes in reach of the boot. A kick kills it or puts a beetle back on its feet, so each is kicked once. */
function sweep(world: World, player: Player): World {
  const target = finishable(world.farm, player);
  if (!target) return world;
  const kicked = finish(world, player, target.enemy, target.id);
  return sweep(kicked, kicked.players.find(({ slot }) => slot === player.slot) ?? player);
}

/** The nearest slug or spitter this player's body touches. One that is stunned waits for the boot, which a shove would put out of reach. */
function touched({ farm }: World, player: Player) {
  const all = [...farm.slugs.map((each) => ({ ...each, enemy: "slug" as const, radius: SLUG.radius })), ...farm.spitters.map((each) => ({ ...each, enemy: "spitter" as const, radius: SPITTER.radius }))];
  return nearest(player, all.filter((each) => (each.staggered ?? 0) === 0 && distance(each, player) <= each.radius + PLAYER_RADIUS));
}

/** With Shoulder, a sprint shoves the pest it runs into the way the player runs, once a second. The runner does not slow, so nothing is predicted. */
function shoulder(world: World, player: Player): World {
  const { slot, input } = player;
  const pest = touched(world, player);
  if (!pest || world.shouldered?.some((each) => each.slot === slot)) return world;
  const { enemy, id, x, z } = pest;
  const angle = Math.atan2(input.z, input.x);
  const struck = strikeEnemy(world.farm, world.players, id, { gun: SHOVE, angle, slot });
  const said: GameEvent = { type: "hit", enemy, id, slot, damage: 0, angle, poise: struck.poise, weak: false, armored: false, x, z };
  const shouldered = [...(world.shouldered ?? []), { slot, ticks: everySeconds * TICK_HZ }];
  return { ...world, farm: struck.farm, shouldered, events: [...world.events, said, ...struck.events] };
}

/** One seat's player among the pests, on a farm turned to that seat. */
function touch(world: World, slot: Slot): World {
  const player = world.players.find((each) => each.slot === slot);
  if (!player || player.hp === 0) return world;
  const body = bodyIn(world.farm);
  if (body.knacks.sweep && player.roll > 0 && !player.thrown) return sweep(world, player);
  return body.knacks.shoulder && isSprinting(player, body) ? shoulder(world, player) : world;
}

/** Call once every tick of the night, after the players have moved. */
export function touchPests(world: World): World {
  const shouldered = world.shouldered?.map((each) => ({ ...each, ticks: each.ticks - 1 })).filter(({ ticks }) => ticks > 0);
  const rested = shouldered ? { ...world, shouldered } : world;
  return world.players.reduce((now, { slot }) => asSeat(now, slot, (seated) => touch(seated, slot)), rested);
}
