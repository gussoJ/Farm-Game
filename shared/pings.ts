import { tileAt, tileCenter } from "./field";
import { clampToFarm } from "./movement";
import { distance, nearest, type PingKind, type Player, type Point, type World } from "./state";
import { KITCHEN, PING_COOLDOWN, PING_RADIUS } from "./tuning";

interface Meaning extends Point {
  readonly kind: PingKind;
  readonly id: number | null;
}

/** What someone means by pointing here. Danger comes first, because it is the most urgent. */
function meaningOf({ farm, players }: World, { slot }: Player, spot: Point): Meaning {
  const closest = (kind: PingKind, options: readonly (Point & { readonly id: number })[]): Meaning | undefined => {
    const found = nearest(spot, options);
    return found && distance(spot, found) <= PING_RADIUS ? { kind, id: found.id, x: found.x, z: found.z } : undefined;
  };
  const downed = players.filter((each) => each.slot !== slot && each.hp === 0).map((each) => ({ ...each, id: each.slot }));
  const stoves = KITCHEN.stoves.map((stove, id) => ({ ...stove, id }));
  const tile = tileAt(spot);
  return (
    closest("enemy", [...farm.slugs, ...farm.crows]) ??
    closest("partner", downed) ??
    closest("stove", stoves) ??
    (distance(spot, KITCHEN.crate) <= PING_RADIUS ? { kind: "crate", id: null, ...KITCHEN.crate } : undefined) ??
    (tile !== null && farm.tiles[tile]?.crop ? { kind: "crop", id: tile, ...tileCenter(tile) } : { kind: "place", id: null, ...spot })
  );
}

/** Anyone can ping at any time, even while downed or alone. */
export function ping(world: World, player: Player, { x, z }: Point): World {
  if (player.pingCooldown > 0) return world;
  // Someone who is down can only mean themselves.
  const meaning: Meaning =
    player.hp === 0
      ? { kind: "partner", id: player.slot, x: player.x, z: player.z }
      : meaningOf(world, player, { x: clampToFarm(x), z: clampToFarm(z) });
  return {
    ...world,
    players: world.players.map((each) => (each.slot === player.slot ? { ...each, pingCooldown: PING_COOLDOWN } : each)),
    events: [...world.events, { type: "pinged", slot: player.slot, ...meaning }],
  };
}
