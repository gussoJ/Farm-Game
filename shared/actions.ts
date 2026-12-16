import { buySeeds } from "./economy";
import { isReady, tileCenter } from "./field";
import { type KitchenUse, kitchenUse, useKitchen } from "./kitchen";
import {
  type CropId,
  type DishId,
  distance,
  EMPTY_TILE,
  type GameEvent,
  type MoveInput,
  type Player,
  type Slot,
  type Tool,
  total,
  type World,
} from "./state";
import { CAN_USES, CROPS, PLAYER_SLOTS, REVIVE_REACH, TILE_REACH, WELL, WELL_REACH } from "./tuning";

export type Action =
  /** `seq` counts up, so the client can match server positions to its own prediction. */
  | ({ readonly type: "move"; readonly seq: number } & MoveInput)
  | { readonly type: "aim"; readonly angle: number }
  | { readonly type: "tool"; readonly tool: Tool }
  | { readonly type: "use"; readonly tool: "seeds"; readonly tile: number; readonly crop: CropId }
  | { readonly type: "use"; readonly tool: "can"; readonly tile: number }
  | { readonly type: "shoot"; readonly down: boolean }
  /** Does whatever fits where the player stands. `dish` is the recipe picked for the cutting board. */
  | { readonly type: "interact"; readonly down: boolean; readonly tile: number | null; readonly dish: DishId | null }
  | { readonly type: "ready"; readonly ready: boolean }
  | { readonly type: "buy"; readonly crop: CropId; readonly count: number };

export type Interaction =
  | KitchenUse
  | { readonly kind: "revive" | "refill" }
  | { readonly kind: "harvest"; readonly tile: number };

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

function plant(world: World, player: Player, index: number, crop: CropId): World {
  const { farm } = world;
  if (farm.tiles[index]?.crop !== null || farm.seeds[crop] === 0 || !canReach(player, index)) return world;
  const seeds = { ...farm.seeds, [crop]: farm.seeds[crop] - 1 };
  return {
    ...world,
    farm: { ...farm, seeds, tiles: changeTile(world, index, { ...EMPTY_TILE, crop }) },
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
  const crop = farm.tiles[index]?.crop;
  if (!crop) return world;
  return {
    ...world,
    farm: {
      ...farm,
      crops: { ...farm.crops, [crop]: farm.crops[crop] + 1 },
      byproducts: { ...farm.byproducts, [crop]: farm.byproducts[crop] + CROPS[crop].byproduct },
      tiles: changeTile(world, index, EMPTY_TILE),
      report: { ...farm.report, harvested: farm.report.harvested + 1 },
    },
    events: [...world.events, { type: "harvested", slot: player.slot, tile: index, crop }],
  };
}

/** What the interact key would do here. Helping a partner always comes first. */
export function interactionFor(world: World, player: Player, tile: number | null, dish: DishId | null): Interaction | null {
  const partner = world.players.find((each) => each.slot !== player.slot);
  if (partner?.hp === 0 && distance(player, partner) <= REVIVE_REACH) return { kind: "revive" };
  const use = kitchenUse(world, player, dish);
  if (use || player.carrying) return use;
  if (player.water < CAN_USES && distance(player, WELL) <= WELL_REACH) return { kind: "refill" };
  const target = tile === null ? undefined : world.farm.tiles[tile];
  return tile !== null && target && isReady(target) && canReach(player, tile) ? { kind: "harvest", tile } : null;
}

function interact(world: World, player: Player, tile: number | null, dish: DishId | null): World {
  const interaction = interactionFor(world, player, tile, dish);
  if (!interaction) return world;
  switch (interaction.kind) {
    case "revive":
      return changePlayer(world, player, { reviving: true });
    case "refill":
      return changePlayer(world, player, { water: CAN_USES }, { type: "refilled", slot: player.slot });
    case "harvest":
      return harvest(world, player, interaction.tile);
    default:
      return useKitchen(world, player, interaction);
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
    case "buy":
      return buySeeds(world, slot, action.crop, action.count);
    // Letting go must always work, even if the player was downed while holding.
    case "shoot":
      if (!action.down) return changePlayer(world, player, { firing: false });
      break;
    case "interact":
      if (!action.down) return changePlayer(world, player, { reviving: false, chopping: null });
      break;
    case "use":
      break;
  }

  // No solo progress: farm work waits for the partner, and for the morning to end.
  const working = world.players.length === PLAYER_SLOTS.length && world.farm.phase !== "morning";
  if (!working || player.hp === 0) return world;

  if (action.type === "interact") return interact(world, player, action.tile, action.dish);
  // Hands full of food cannot use tools.
  if (player.carrying || player.chopping) return world;
  if (action.type === "use") {
    return action.tool === "seeds"
      ? plant(world, player, action.tile, action.crop)
      : water(world, player, action.tile);
  }
  return total(world.farm.byproducts) > 0
    ? changePlayer(world, player, { firing: true, tapped: true })
    : changePlayer(world, player, {}, { type: "empty", slot });
}
