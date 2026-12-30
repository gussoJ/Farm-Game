// What a player's own body does to the pests it meets on the way: Sweep in a dodge (docs/SKILLS.md, section 3).
import { finish } from "./actions";
import { finishable } from "./hits";
import { bodyIn } from "./skills";
import { asSeat, type Slot, type World } from "./state";

/** With Sweep, a dodge kicks every stunned pest it passes in reach of the boot. A kick kills it or puts a beetle back on its feet, so each is kicked once. */
function sweep(world: World, slot: Slot): World {
  const player = world.players.find((each) => each.slot === slot);
  if (!player || player.roll === 0 || player.thrown || player.hp === 0 || !bodyIn(world.farm).knacks.sweep) return world;
  const target = finishable(world.farm, player);
  return target ? sweep(finish(world, player, target.enemy, target.id), slot) : world;
}

/** Call once every tick of the night, after the players have moved. */
export function touchPests(world: World): World {
  return world.players.reduce((now, { slot }) => asSeat(now, slot, (seated) => sweep(seated, slot)), world);
}
