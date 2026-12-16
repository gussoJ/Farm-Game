// Every gameplay and networking number lives here. Starting values, meant to be tuned.

// --- Simulation ---
/** Server simulation steps per second. Snapshots go out at the same rate. */
export const TICK_HZ = 20;

// --- Players ---
/** Two players share a farm. The slot also decides the outfit color. */
export const PLAYER_SLOTS = [0, 1] as const;
/** Walking speed in meters per second. */
export const PLAYER_SPEED = 4.5;
/** Where each slot appears on joining, in meters left or right of the farm center. */
export const SPAWN_X = [-1.5, 1.5] as const;

/** Half a player's width, in meters. */
export const PLAYER_RADIUS = 0.35;
/** Full health. */
export const PLAYER_MAX_HP = 100;
/** Crawling speed while downed, in meters per second. */
export const DOWNED_SPEED = 1;
/** Seconds a partner must hold interact to revive someone. */
export const REVIVE_SECONDS = 2;
/** How close the partner must be to revive, in meters. */
export const REVIVE_REACH = 1.6;
/** Health after being revived. */
export const REVIVED_HP = 50;
/** How far a player can plant, water or harvest, in meters to the middle of the tile. */
export const TILE_REACH = 2.4;

// --- Farm ---
/** Distance in meters from the farm center to each edge. */
export const FARM_HALF_SIZE = 12;
/** Soil tiles from left to right. */
export const FIELD_COLUMNS = 6;
/** Soil tiles from back to front. */
export const FIELD_ROWS = 4;
/** Width of one soil tile in meters. */
export const TILE_SIZE = 1.4;
/** Middle of the field. */
export const FIELD_CENTER = { x: 0, z: 2 } as const;
/** Where the well stands. */
export const WELL = { x: -7.5, z: -4 } as const;
/** Things players cannot walk through, as boxes around a middle point. */
export const OBSTACLES = [
  { ...WELL, halfWidth: 0.9, halfDepth: 0.9 },
  // The kitchen counter, with the board and both stoves in one row, and the pickup crate.
  { x: 5.2, z: -8.4, halfWidth: 2.7, halfDepth: 0.45 },
  { x: 9.8, z: -7.6, halfWidth: 0.6, halfDepth: 0.5 },
] as const;
/** How close a player must be to refill at the well, in meters. */
export const WELL_REACH = 2.2;

// --- Day structure, in seconds. Morning has no timer. ---
/** Farming and cooking. */
export const DAY_SECONDS = 300;
/** Getting ready for the night. */
export const DUSK_SECONDS = 45;
/** Defending the farm. */
export const NIGHT_SECONDS = 180;

// --- Crops and supplies ---
/** `days`: watered days until ready. `byproduct`: free tops, vines or seeds per harvest, used as ammo. */
export const CROPS = {
  carrot: { days: 2, byproduct: 4, seedPrice: 2 },
  tomato: { days: 3, byproduct: 5, seedPrice: 4 },
  pumpkin: { days: 4, byproduct: 8, seedPrice: 10 },
} as const;
/** Waterings per full can. */
export const CAN_USES = 6;
/** Carrot seeds on a new farm. */
export const START_SEEDS = 12;
/** Each morning tops carrot seeds up to this for free, so a farm with no money can always recover. */
export const FREE_SEEDS = 4;
/** Carrots on a new farm. Enough for the first day's order, and to try again if the first soup burns. */
export const START_CARROTS = 4;
/** Carrots already growing on a new farm, one watering away from ready, so day two has a harvest. */
export const START_PLANTED = 6;
/** Most seeds one purchase can ask for. */
export const MAX_SEEDS_PER_PURCHASE = 24;
/** Money on a new farm. */
export const START_MONEY = 30;
/** Carrot tops on a new farm. */
export const START_AMMO = 40;
/** Until M3 crafting, each morning tops ammo up to this many times the hits the coming night needs, so no night is hopeless. */
export const MORNING_AMMO_MARGIN = 1.6;

// --- Cooking ---
/** `needs`: crops per dish. `price`: what the van pays at the full rate. */
export const DISHES = {
  soup: { needs: { carrot: 2 }, price: 20 },
  sauce: { needs: { tomato: 2 }, price: 30 },
  pie: { needs: { pumpkin: 1, carrot: 1 }, price: 60 },
} as const;
/** Seconds of holding interact at the cutting board. */
export const CHOP_SECONDS = 3;
/** Seconds on the stove until a dish is done. */
export const COOK_SECONDS = 12;
/** Seconds a finished dish can safely wait on the stove. */
export const DONE_SECONDS = 8;
/** Seconds of alarm after that, before it burns. */
export const WARNING_SECONDS = 4;
/** Where things stand in the kitchen. */
export const KITCHEN = {
  board: { x: 3.4, z: -8.4 },
  stoves: [
    { x: 5.2, z: -8.4 },
    { x: 7, z: -8.4 },
  ],
  crate: { x: 9.8, z: -7.6 },
} as const;
/** How close a player must be to use something in the kitchen, in meters. */
export const KITCHEN_REACH = 1.6;

// --- The order and the van ---
/** Seconds into the day when the van arrives. It stays until the day ends. */
export const VAN_ARRIVES = 210;
/** Pay falls evenly from full to the floor over this many seconds after the van arrives. */
export const PAY_FALL_SECONDS = 90;
/** Lowest share of the price the van pays. */
export const PAY_FLOOR = 0.5;
/** Extra share of the whole order's price when all of it is waiting as the van arrives. */
export const TIP_SHARE = 0.2;
/** Full orders in a row needed to raise the base pay. */
export const STREAK_DAYS = 3;
/** How much each raise adds to the base pay. */
export const RAISE_SHARE = 0.1;
/** Most raises a farm can earn. */
export const MAX_RAISES = 5;
/** Most dishes in one order. The field cannot grow enough for more. */
export const MAX_ORDER = 3;
/** Days it takes for the order to grow by one dish. */
export const DAYS_PER_EXTRA_DISH = 3;
/** First day each dish can be ordered. Leaves time to grow what it needs. */
export const DISH_FROM_DAY = { soup: 1, sauce: 5, pie: 7 } as const;

// --- Seed Shooter ---
export const SHOOTER = {
  /** Health removed per hit. */
  damage: 5,
  /** Seconds between shots while the trigger is held. */
  cooldown: 0.3,
  /** Seed speed in meters per second. */
  speed: 16,
  /** How far a seed flies, in meters. */
  range: 9,
} as const;

// --- Slugs ---
export const SLUG = {
  hp: 20,
  /** Meters per second. */
  speed: 0.9,
  /** Seconds to eat one crop. */
  eatSeconds: 5,
  /** Distance from the middle at which seeds hit it and it can bite, in meters. */
  radius: 0.55,
  /** Health a touching slug takes from a player each second. */
  biteDamage: 12,
} as const;

// --- Nights ---
/** Slugs on the first night. */
export const NIGHT_BASE_SLUGS = 5;
/** Extra slugs each following night. */
export const NIGHT_SLUGS_PER_DAY = 2;
/** Most slugs in one night. */
export const NIGHT_MAX_SLUGS = 24;
/** Slugs come for the crops: at most this many for each one planted. Below 1, so part of the field always survives. */
export const NIGHT_SLUGS_PER_CROP = 2 / 3;
/** Fewest slugs in one night, however empty the field is. */
export const NIGHT_MIN_SLUGS = 2;
/** Slugs arrive evenly over this many seconds, so the last ones can still be fought before dawn. */
export const NIGHT_SPAWN_SECONDS = 140;
/** Extra crops lost when both players are down, but never more than half of what is left. */
export const BOTH_DOWN_CROPS_LOST = 3;

// --- Network ---
/** Milliseconds between heartbeats. Incoming messages count against the free plan, so never below 5000. */
export const HEARTBEAT_MS = 5000;
/** Milliseconds of silence before a client says the connection is lost. While time runs, the server speaks every second. */
export const QUIET_LIMIT_MS = { running: 3000, standing: 7500 } as const;
/** Aim updates per second at most. */
export const AIM_HZ = 10;
/** How far in the past others are drawn, in server ticks, so there is always a next position to move toward. 2 ticks is 100 ms. */
export const INTERPOLATION_TICKS = 2;
/** First wait before reconnecting, in milliseconds. Doubles on each failure. */
export const RECONNECT_MIN_MS = 500;
/** Longest wait between reconnect attempts, in milliseconds. */
export const RECONNECT_MAX_MS = 30_000;
/** How long a connection must last, in milliseconds, before the reconnect wait starts over. */
export const STABLE_CONNECTION_MS = 10_000;
/** Milliseconds without any message before a player counts as gone. Browsers slow hidden tabs to one timer a minute, so stay above 60000. */
export const SILENT_LIMIT_MS = 75_000;
/** Milliseconds without moving before a player is disconnected. One open farm uses most of the free plan's daily running time, so a forgotten tab must not hold it open. */
export const IDLE_LIMIT_MS = 10 * 60_000;
/** Milliseconds a new connection has to say who it is. */
export const JOIN_LIMIT_MS = 10_000;
/** Milliseconds between saves while playing. The farm is also saved at every phase change and when the last player leaves. */
export const SAVE_EVERY_MS = 30_000;
/** Longest display name, in characters. */
export const MAX_NAME_LENGTH = 16;
/** Messages per second before a connection is cut off. Normal play stays well under this. */
export const MAX_MESSAGES_PER_SECOND = 40;
/** Longest client message the server will parse, in characters. */
export const MAX_MESSAGE_LENGTH = 256;
