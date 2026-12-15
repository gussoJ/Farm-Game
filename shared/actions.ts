import { isReady, tileCenter } from "./field";
import { distance, EMPTY_TILE, type GameEvent, type MoveInput, type Player, type Slot, type Tile, type Tool, type World } from "./state";
import { CAN_USES, CROPS, PLAYER_SLOTS, REVIVE_REACH, TILE_REACH, WELL, WELL_REACH } from "./tuning";

export type Action =
  /** `seq` counts up, so the client can match server positions to its own prediction. */
  | ({ readonly type: "move"; readonly seq: number } & MoveInput)
  | { readonly type: "aim"; readonly angle: number }
  | { readonly type: "tool"; readonly tool: Tool }
  | { readonly type: "use"; readonly tool: "seeds" | "can"; readonly tile: number }
  | { readonly type: "shoot"; readonly down: boolean }
  /** Revives, refills or harvests, whichever fits where the player stands. */
  | { readonly type: "interact"; readonly down: boolean; readonly tile: number | null }
  | { readonly type: "ready"; readonly ready: boolean };

function changePlayer(world: World, player: Player, change: Partial<Player>, ...events: GameEvent[]): World {
  const players = world.players.map((each) => (each.slot === player.slot ? { ...each, ...change } : each));
  return { ...world, players, events: [...world.events, ...events] };
}

function changeTile(world: World, index: number, tile: World["farm"]["tiles"][number]): World["farm"]["tiles"] {
  return world.farm.tiles.map((each, at) => (at === index ? tile : each));
}

function canReach(player: Player, tile: number): boolean {
  return distance(player, tileCenter(tile)) <= TILE_REACH;
}

function plant(world: World, player: Player, index: number): World {
  const { farm } = world;
  if (farm.tiles[index]?.crop !== null || farm.seeds === 0 || !canReach(player, index)) return world;
  return {
    ...world,
    farm: { ...farm, seeds: farm.seeds - 1, tiles: changeTile(world, index, { ...EMPTY_TILE, crop: "carrot" }) },
    events: [...world.events, { type: "planted", slot: player.slot, tile: index }],
  };
}

function water(world: World, player: Player, index: number): World {
  const tile = world.farm.tiles[index];
  if (!tile?.crop || tile.watered || isReady(tile) || player.water === 0 || !canReach(player, index)) return world;
  const wet = { ...world, farm: { ...world.farm, tiles: changeTile(world, index, { ...tile, watered: true }) } };
  return changePlayer(wet, player, { water: player.water - 1 }, { type: "watered", slot: player.slot, tile: index });
}

function harvest(world: World, player: Player, index: number): World {
  const { farm } = world;
  const tile = farm.tiles[index];
  if (!tile?.crop) return world;
  return {
    ...world,
    farm: {
      ...farm,
      carrots: farm.carrots + 1,
      ammo: farm.ammo + CROPS[tile.crop].tops,
      tiles: changeTile(world, index, EMPTY_TILE),
      report: { ...farm.report, harvested: farm.report.harvested + 1 },
    },
    events: [...world.events, { type: "harvested", slot: player.slot, tile: index }],
  };
}

export type Interaction = "revive" | "refill" | "harvest";

/** What the interact key would do here. Helping a partner always comes first. */
export function interactionFor(
  players: readonly Player[],
  tiles: readonly Tile[],
  player: Player,
  tile: number | null,
): Interaction | null {
  const partner = players.find((each) => each.slot !== player.slot);
  if (partner?.hp === 0 && distance(player, partner) <= REVIVE_REACH) return "revive";
  if (player.water < CAN_USES && distance(player, WELL) <= WELL_REACH) return "refill";
  const target = tile === null ? undefined : tiles[tile];
  return tile !== null && target && isReady(target) && canReach(player, tile) ? "harvest" : null;
}

function interact(world: World, player: Player, tile: number | null): World {
  switch (interactionFor(world.players, world.farm.tiles, player, tile)) {
    case "revive":
      return changePlayer(world, player, { reviving: true });
    case "refill":
      return changePlayer(world, player, { water: CAN_USES }, { type: "refilled", slot: player.slot });
    case "harvest":
      return tile === null ? world : harvest(world, player, tile);
    case null:
      return world;
  }
}

/** Applies one player's action. Returns the same world if the rules do not allow it. */
export function applyAction(world: World, slot: Slot, action: Action): World {
  const player = world.players.find((each) => each.slot === slot);
  if (!player) return world;

  switch (action.type) {
    case "move":
      return changePlayer(world, player, {
        input: { x: action.x, z: action.z },
        moveSeq: action.seq,
        moveTicks: 0,
      });
    case "aim":
      return changePlayer(world, player, { angle: action.angle });
    case "tool":
      return changePlayer(world, player, { tool: action.tool, firing: false, tapped: false });
    case "ready":
      return world.farm.phase === "morning" ? changePlayer(world, player, { ready: action.ready }) : world;
    case "shoot":
    case "interact":
      // Letting go must always work, even if the player was downed while holding.
      if (!action.down) return changePlayer(world, player, { firing: false, reviving: false });
      break;
    case "use":
      break;
  }

  // No solo progress: farm work waits for the partner, and for the morning to end.
  const working = world.players.length === PLAYER_SLOTS.length && world.farm.phase !== "morning";
  if (!working || player.hp === 0) return world;

  if (action.type === "interact") return interact(world, player, action.tile);
  if (action.type === "use") {
    return action.tool === "seeds" ? plant(world, player, action.tile) : water(world, player, action.tile);
  }
  return world.farm.ammo > 0
    ? changePlayer(world, player, { firing: true, tapped: true })
    : changePlayer(world, player, {}, { type: "empty", slot });
}
