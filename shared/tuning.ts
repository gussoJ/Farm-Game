// Every gameplay and networking number lives here. Starting values, meant to be tuned.

// --- Simulation ---
/** Server simulation steps per second. Snapshots go out at the same rate. */
export const TICK_HZ = 20;

// --- Players ---
/** Two players share a farm. The slot also decides the outfit color. */
export const PLAYER_SLOTS = [0, 1] as const;
/** Walking speed in meters per second. */
export const PLAYER_SPEED = 4.8;
/** Sprinting speed (Shift) in meters per second. */
export const SPRINT_SPEED = 7;
/** Most change in speed in one tick, in meters per second. Full walking speed in 0.08 s: crisp, but not robotic. */
export const SPEED_CHANGE_PER_TICK = (PLAYER_SPEED / 0.08) / 20;
/** Sprinting and dodging spend stamina. Shooting does not. */
export const STAMINA = {
  max: 100,
  /** Spent per second of sprinting. */
  sprint: 16,
  /** Comes back per second, once rested. */
  regain: 34,
  /** Ticks without spending before it comes back. Half a second. */
  rest: 10,
} as const;
/** Seconds before a weapon is ready in which a click is remembered and fires as soon as it can. */
export const SHOT_BUFFER = 0.12;
/** Getting hit. */
export const HIT = {
  /** Meters a hit pushes the player away from what hit. */
  knock: 0.6,
  /** Share of the knockback still to come that each tick pushes. A shove that eases off. */
  knockShare: 0.5,
  /** Less knockback left than this, in meters, is pushed at once. */
  knockEnd: 0.03,
  /** Ticks after a hit in which nothing else can hit. Half a second. */
  safeTicks: 10,
} as const;
/** Lag compensation: how many ticks late a player sees enemies. */
export const LAG = {
  /** More than this is not believed. 0.4 seconds. */
  most: 8,
  /** Ticks per tick that the lag used may change, so nobody can switch it up and down at will. 2 ticks a second. */
  rate: 0.1,
  /** How slowly the measurement forgets a large value, per message. Jitter makes single measurements low. */
  forget: 0.05,
} as const;
/** Where each slot appears on joining, in meters left or right of the farm center. */
export const SPAWN_X = [-1.5, 1.5] as const;
export const SPAWN_Z = -4.5;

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
/** Gap left when a player walks into something, in meters. Wider than the rounding in messages, so nobody ends up inside. */
export const CONTACT_GAP = 0.001;
/** The dodge. Whole ticks, so the client knows exactly where it goes and ends. */
export const ROLL = {
  /** Meters covered in each tick: fast out, soft end. 3.9 meters in 10 ticks (0.5 s). */
  steps: [0.6, 0.6, 0.58, 0.54, 0.48, 0.42, 0.34, 0.16, 0.1, 0.08],
  ticks: 10,
  /** Fastest meters per second, at its start. For the picture. */
  speed: 12,
  /** Nothing can hurt during these ticks of it, 0.3 s. */
  safe: { from: 1, to: 6 },
  /** From this tick on it is recovery: slow, no shooting, and a dodge pressed now is remembered. */
  recovery: 8,
  /** Stamina it costs. */
  cost: 34,
  /** The server allows this much less stamina than the cost, because client and server can be a tick apart. */
  leniency: 3,
} as const;
/** Seconds between two pings from the same player. */
export const PING_COOLDOWN = 0.8;
/** How close to something a ping must be to mean it, in meters. */
export const PING_RADIUS = 1.3;

// --- Farm ---
/** Half the home farm's width (east to west), in meters. Kept for code that still thinks the farm is square. */
export const FARM_HALF_SIZE = 18;
/** Soil tiles across one plot. */
export const PLOT_COLUMNS = 4;
/** Soil tiles from back to front in one plot. */
export const PLOT_ROWS = 3;
/** Soil tiles in all four plots. */
export const TILE_COUNT = 48;
/** Kept so old code that multiplies them gets the tile count. Tiles are no longer one rectangle: see world.ts. */
export const FIELD_COLUMNS = PLOT_COLUMNS;
export const FIELD_ROWS = TILE_COUNT / PLOT_COLUMNS;
/** Width of one soil tile, and of one building square, in meters. */
export const TILE_SIZE = 1.4;
/** Shares of its days at which a crop shows its third and second stage. Today's watering counts as half a day. */
export const STAGE_SHARES = { third: 0.5, second: 0.25, watering: 0.5 } as const;
/** Roughly the middle of the four plots. Kept for drawing code that still thinks there is one field. */
export const FIELD_CENTER = { x: 0, z: 3.5 } as const;
/** The building grid covers the whole world. Square c, r has its middle at ((c - 22.5) * 1.4, (r - 19.5) * 1.4). */
export const GRID = { columns: 46, rows: 40 } as const;
/** Most walls standing at once. */
export const MAX_WALLS = 60;
/** Nothing can be built closer than this to the kitchen, the crate, the well or the workbench, in meters. */
export const BUILD_CLEARANCE = 1;
/** How far a player can build, repair or pick something up, in meters to the middle of the square. */
export const BUILD_REACH = 3;
/** Where the well stands. Its bell starts dusk early. */
export const WELL = { x: -1.5, z: -8.8 } as const;
/** Where the workbench stands. */
export const WORKBENCH = { x: -12.6, z: -6.3 } as const;
/** How close a player must be to craft, in meters. */
export const WORKBENCH_REACH = 2.2;
/** Where things stand in the kitchen. The crate is beside the van's gateway in the east fence. */
export const KITCHEN = {
  board: { x: 6.2, z: -11.6 },
  stoves: [
    { x: 8, z: -11.6 },
    { x: 9.8, z: -11.6 },
  ],
  crate: { x: 15.8, z: -9.6 },
} as const;
/** Kinds of things that stand in the world for good. */
export type ObstacleKind = "well" | "kitchen" | "crate" | "workbench" | "oak" | "boulder" | "hay" | "log" | "pond";
/**
 * Things nothing on the ground can go through, as boxes around a middle point. Keep them 0.7 meters apart, so slugs fit in between.
 * `stopsShots`: false for what shots fly over.
 */
export const OBSTACLES = [
  { kind: "well", ...WELL, halfWidth: 0.9, halfDepth: 0.9, stopsShots: true },
  // The counter, with the board and both stoves in one row.
  { kind: "kitchen", x: 8, z: -11.6, halfWidth: 2.7, halfDepth: 0.45, stopsShots: true },
  { kind: "crate", ...KITCHEN.crate, halfWidth: 0.6, halfDepth: 0.5, stopsShots: true },
  { kind: "workbench", ...WORKBENCH, halfWidth: 1.1, halfDepth: 0.5, stopsShots: true },
  { kind: "oak", x: -14, z: 9.8, halfWidth: 0.7, halfDepth: 0.7, stopsShots: true },
  { kind: "boulder", x: 12.6, z: 3, halfWidth: 1.1, halfDepth: 0.8, stopsShots: true },
  { kind: "hay", x: 0, z: 3.5, halfWidth: 1, halfDepth: 0.5, stopsShots: true },
  { kind: "log", x: -12.8, z: 2.4, halfWidth: 1.3, halfDepth: 0.35, stopsShots: true },
  { kind: "pond", x: 12.6, z: 11.4, halfWidth: 1.6, halfDepth: 1.2, stopsShots: false },
] as const satisfies readonly {
  readonly kind: ObstacleKind;
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly stopsShots: boolean;
}[];
/** How close a player must be to refill at the well, or ring its bell, in meters. */
export const WELL_REACH = 2.2;
/** Seconds of holding interact at the well's bell to start dusk early. */
export const BELL_SECONDS = 1;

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
/** Pours per full can. Each pour waters the tile pointed at and the one behind it. */
export const CAN_USES = 10;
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
export const START_AMMO = 50;
/**
 * Each morning tops ammo up to this many times the hits the coming night needs, so no night is hopeless.
 * Two players often shoot the same slug, so even good aim wastes about half the seeds.
 */
export const MORNING_AMMO_MARGIN = 2.5;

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

// --- Weapons ---
/** The starter weapon. Any byproduct is ammo. */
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
/** Bolts go through every enemy in their way. Carrot tops are ammo. */
export const CROSSBOW = {
  /** Bolt speed in meters per second. */
  speed: 22,
  /** How far a bolt flies, in meters. */
  range: 12,
  /** One entry per level. `cost`: whole crops to craft it. `damage`: health removed per hit. `cooldown`: seconds between bolts. */
  levels: [
    { cost: { carrot: 4 }, damage: 12, cooldown: 0.6 },
    { cost: { carrot: 6 }, damage: 15, cooldown: 0.5 },
    { cost: { carrot: 8 }, damage: 20, cooldown: 0.45 },
  ],
} as const;
/** Lobs a tomato that bursts where the player aims. Tomato vines are ammo. */
export const MORTAR = {
  /** Farthest landing spot, in meters. */
  range: 10,
  /** Seconds in the air, however far it goes. */
  flightSeconds: 0.8,
  /** One entry per level, as above. `splash`: how far the burst reaches, in meters. `slowSeconds`: how long it slows what it hits. */
  levels: [
    { cost: { tomato: 4 }, damage: 16, cooldown: 1.4, splash: 1.8, slowSeconds: 3 },
    { cost: { tomato: 6 }, damage: 22, cooldown: 1.3, splash: 2, slowSeconds: 4 },
    { cost: { tomato: 8 }, damage: 30, cooldown: 1.2, splash: 2.2, slowSeconds: 5 },
  ],
} as const;
/** Speed of a slowed enemy, as a share of its usual speed. */
export const SLOWED_SPEED = 0.45;

// --- Pumpkin Walls ---
export const WALL = {
  /** Whole crops per wall. */
  cost: { pumpkin: 1 },
  hp: 100,
  /** Health one slug chews off each second. */
  chewDamage: 8,
  /** Seconds of holding interact per repair. Each repair uses one pumpkin seed. */
  repairSeconds: 0.5,
  /** Health given back by each repair. */
  repairHp: 10,
} as const;

// --- Tech tier 1, bought with money in the morning ---
/** `price`: money for one. `limit`: the most a farm can own. */
export const TECH = {
  bigCan: { price: 80, limit: 1 },
  quickStove: { price: 150, limit: 1 },
  sprinkler: { price: 200, limit: 2 },
  turret: { price: 150, limit: 2 },
} as const;
/** How many times more water the Big Watering Can holds. */
export const BIG_CAN_FACTOR = 2;
/** How many times faster the Quick Stove cooks. A finished dish still waits as long as ever. */
export const QUICK_STOVE_SPEED = 1.25;
/** Tiles a sprinkler reaches in every direction. 1 makes a 3x3 area. */
export const SPRINKLER_REACH = 1;
/** The Scarecrow Turret. Shoots the nearest slug in range and ignores crows. Needs no ammo. */
export const TURRET = {
  /** Health removed per hit. */
  damage: 5,
  /** Seconds between shots. */
  cooldown: 0.8,
  /** Shot speed in meters per second. */
  speed: 18,
  /** How far it sees and shoots, in meters. */
  range: 6,
  /** Half the width of its post, which players cannot walk through, in meters. */
  halfWidth: 0.3,
} as const;

// --- Enemies ---
export const SLUG = {
  /** Health on the first night. */
  hp: 20,
  /** Extra health each following night. A full field cannot attract ever more slugs, so later ones are tougher instead. */
  hpPerDay: 5,
  /** Most health a slug can have. */
  maxHp: 80,
  /** Meters per second on the first night. */
  speed: 0.9,
  /** Extra speed each following night. */
  speedPerDay: 0.06,
  /** Fastest a slug can be. Well below walking speed, so nobody is ever run down. */
  maxSpeed: 1.6,
  /** Seconds to eat one crop. */
  eatSeconds: 5,
  /** Distance from the middle at which shots hit it and it can bite, in meters. */
  radius: 0.55,
  /** Gap it keeps from things in its way, in meters. Less than PLAYER_RADIUS, or a player leaning on a wall would be out of reach. */
  clearance: 0.3,
  /** Health a touching slug takes from a player each second. */
  biteDamage: 12,
} as const;
export const CROW = {
  hp: 10,
  /** Meters per second. */
  speed: 4,
  /** Seconds to eat one crop. */
  eatSeconds: 3,
  /** Distance from the middle at which shots hit it, in meters. Generous, because it moves fast. */
  radius: 0.7,
  /** How high it flies, in meters. */
  height: 2.2,
  /** Meters per second up or down. */
  climbSpeed: 3,
  /** Starts coming down this far from its crop, in meters. */
  landingDistance: 2,
  /** Seconds a hit scares it away for, counting the flight out. */
  scaredSeconds: 8,
  /** How far outside the farm it waits, in meters. */
  hideDistance: 4,
} as const;

/** Pointing this close to a crow aims at the crow, in meters. Wide enough to lead a shot. */
export const CROW_AIM_REACH = 1.6;

// --- Nights ---
/** Slugs on the first night. */
export const NIGHT_BASE_SLUGS = 5;
/** Extra slugs each following night. */
export const NIGHT_SLUGS_PER_DAY = 2;
/** Most slugs in one night, however big the field. */
export const NIGHT_MAX_SLUGS = 24;
/** First night with crows. Every later night has some, because turrets cannot hit them. */
export const CROWS_FROM_DAY = 3;
/** Days it takes for the crows to grow by one. */
export const DAYS_PER_EXTRA_CROW = 2;
/** Most crows in one night. */
export const NIGHT_MAX_CROWS = 5;
/** Most of a night's enemies that can be crows, as a share. */
export const NIGHT_CROW_SHARE = 0.4;
/** Enemies come for the crops: at most this many for each one planted. Each eats one, so part of the field always survives. */
export const NIGHT_ENEMIES_PER_CROP = 2 / 3;
/** Fewest enemies in one night, however empty the field is. */
export const NIGHT_MIN_ENEMIES = 2;
/** Each tech tier a farm has reached makes its nights as hard as this many days later. */
export const NIGHT_DAYS_PER_TIER = 2;
/** Seconds until dawn once the last enemy is gone, so nobody waits out an empty night. */
export const DAWN_AFTER_LAST = 8;
/** Enemies arrive evenly over this many seconds, so the last ones can still be fought before dawn. */
export const NIGHT_SPAWN_SECONDS = 140;
/** Longest wait for the next enemies while none are on the farm, so quick shooters do not stand around. */
export const NIGHT_LULL_SECONDS = 5;
/** Slugs come in waves. Days it takes for the waves to grow by one slug. */
export const DAYS_PER_EXTRA_IN_WAVE = 2;
/** Most slugs in one wave. */
export const MAX_SLUG_WAVE = 5;
/** Seconds between two slugs of the same wave. */
export const WAVE_GAP_SECONDS = 0.8;
/** A wave is made of pairs, each from one side. How far apart a pair can be, in meters. */
export const PAIR_SPREAD = 1.5;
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
