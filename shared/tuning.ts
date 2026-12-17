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
/** Moves that say when they began on the client. */
export const TIMING = {
  /** Ticks a move may start earlier than it arrived, or wait after it arrived, so nobody can bend time much. */
  most: 3,
  /** Moves that may wait at once. More start as they arrive. */
  waiting: 8,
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
export const TILE_COUNT = 120;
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
export type ObstacleKind =
  | "well"
  | "kitchen"
  | "crate"
  | "workbench"
  | "oak"
  | "boulder"
  | "hay"
  | "log"
  | "pond"
  | "barn"
  | "windmill"
  | "cart"
  | "stump";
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
] as const satisfies readonly Obstacle[];
export interface Obstacle {
  readonly kind: ObstacleKind;
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly stopsShots: boolean;
}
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
  /** Wild: never sold, comes back by itself on the woodland's beds. */
  mushroom: { days: 2, byproduct: 2, seedPrice: 0 },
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

// --- Soil, quality and plants (phase 3) ---
/** Soil of a tile, from 0 (tired) to 3 (rich). New farms and old saves start at `start`. */
export const SOIL = {
  start: 2,
  most: 3,
  /** Taken by a harvest when the same crop grew there before. */
  tired: 1,
  /** Given back by a night with nothing on the tile. */
  rest: 1,
  /** Given by compost. */
  compost: 2,
} as const;
/** The heap beside the plots, between C and D, off the way from the house to the field. Not solid: players walk past and through it. */
export const COMPOST_HEAP = { x: 0, z: 7.7 } as const;
export const COMPOST = {
  /** Tops, vines or seeds that make one compost. One press of E puts in this many. */
  byproducts: 4,
  /** Days of growth compost adds to whatever grows on the tile. One compost per tile and day. */
  growth: 0.5,
  /** How close to the heap E works, in meters. */
  reach: 1.6,
} as const;
/** Quality points of a crop as it ripens. Soil 3 gives 2, soil 2 gives 1. */
export const QUALITY = {
  soilPoints: [0, 0, 1, 2],
  /** Watered every day of its life. */
  wateredPoint: 1,
  /** A liked neighbor on one of the four sides. */
  neighborPoint: 1,
  /**
   * Points from which a crop is good, and from which it may be golden. All four: rich soil, never dry, a liked neighbor.
   * Measured with simulated pairs over 12 days: one that rotates, pairs neighbors and composts earns about 30% more than
   * one that plants carrots everywhere (25 to 40% wanted); at three points carrot fields were good half the time.
   */
  good: 4,
  golden: 4,
  goldenChance: 0.25,
  /** Extra share of a dish's price, averaged over the crops in it. Good pays half again; a dish of golden crops pays double. */
  bonus: { normal: 0, good: 0.5, golden: 1 },
} as const;
/** Which neighbor each crop likes. A marigold is a defensive plant. */
export const LIKES = { carrot: "tomato", tomato: "marigold", pumpkin: "carrot", mushroom: "pumpkin" } as const;
/** Ripe crops of one kind side by side in a plot row, at least this many, are harvested together. */
export const ROW_LENGTH = 3;
/** One ripening crop in this many is a surprise: a twin, a giant or a golden one. */
export const SURPRISE_ODDS = 40;
/** A giant gives this many times the usual tops, vines or seeds. */
export const GIANT_BYPRODUCTS = 4;
/** Holding E picks ripe crops in reach one after another. */
export const PICK = {
  /** Seconds between picks while E is held. */
  seconds: 0.3,
  /** Picks closer together than this climb the scale of notes, in seconds. */
  streakSeconds: 1.5,
  /** Every this many picks in a streak give one extra top, vine or seed. */
  extraEvery: 3,
} as const;
/** Plants that defend. They grow like crops, need water until grown, and stand until used up. */
export const DEFENSES = {
  /** Slugs do not eat crops next to it while others are left. Picked with E to free the tile. */
  marigold: { days: 2, seedPrice: 6, uses: 1 },
  /** Pricks slugs that crawl through. Also grows on open ground, without water. */
  thornbush: { days: 2, seedPrice: 5, uses: 5 },
  /** Bursts when an enemy comes near or it is shot. */
  puffball: { days: 3, seedPrice: 8, uses: 1 },
} as const;
export const THORN = {
  damage: 12,
  /** Seconds a pricked slug crawls at SLOWED_SPEED. It is not pricked again while slowed. */
  slowSeconds: 3,
  /** Meters from the bush's middle within which a slug is pricked. */
  reach: 0.7,
} as const;
export const PUFFBALL = {
  /** Meters within which an enemy on the ground, or a low crow, sets it off. */
  trigger: 1,
  radius: 2,
  damage: 25,
  slowSeconds: 3,
  /** Meters from its middle within which a passing shot hits it. */
  shotReach: 0.6,
  /** A crow lower than this, in meters, sets it off and is caught in it. */
  lowCrow: 1.5,
} as const;
/** Things that lie on the farm in the morning and are gone by dusk. */
export const FINDS = {
  least: 2,
  most: 3,
  /** Health a player gets back from eating mushrooms. */
  heal: 25,
  /** Seeds in a lost crate, of one kind of crop. */
  crateSeeds: 4,
  /** How close a player must be to take one, in meters. */
  reach: 1.4,
  /** Mushrooms grow this close inside the fence, in meters. */
  fenceGap: 1.2,
} as const;

// --- Cooking ---
/** `needs`: crops per dish. `price`: what the van pays at the full rate. */
export const DISHES = {
  soup: { needs: { carrot: 2 }, price: 20 },
  sauce: { needs: { tomato: 2 }, price: 30 },
  pie: { needs: { pumpkin: 1, carrot: 1 }, price: 60 },
  stew: { needs: { carrot: 1, tomato: 1 }, price: 35 },
  skillet: { needs: { mushroom: 2 }, price: 40 },
  feast: { needs: { carrot: 1, tomato: 1, pumpkin: 1, mushroom: 1 }, price: 130 },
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
/** Seconds after the whole order is in the crate until the van comes for it, if that is before its usual time. */
export const VAN_EARLY_SECONDS = 6;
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
export const DISH_FROM_DAY = { soup: 1, sauce: 5, pie: 7, stew: 4, skillet: 1, feast: 12 } as const;
/** Dishes that also need a piece of land before they are ordered: mushrooms grow only in the woodland. */
export const DISH_NEEDS_LAND = { skillet: "west", feast: "west" } as const;

// --- Special orders (phase 4) ---
/**
 * Each morning a named customer offers a special order next to the regular one. It pays `pay` times as much and gives a gift,
 * if its wish is met; missing it only ends the streak, as a missed regular order does.
 */
export const SPECIAL = {
  pay: 1.5,
  /** The wish: every crop in it good or better, all of it in the crate by noon, or a feast in it. */
  wishes: ["fine", "early", "feast"],
  /** "By noon": seconds into the day. */
  earlySeconds: 150,
  customers: ["Mrs Pennywhistle", "the Miller", "Old Tom", "the Vicar", "Granny Oak", "the Schoolteacher"],
  /** Defensive seeds in a seed gift. Every other gift is a blueprint the farm does not have yet, if there is one. */
  giftSeeds: 4,
} as const;
/** Every third full order in a row brings a reward, in turn: a raise, then a blueprint. */
export const STREAK_REWARDS = ["raise", "blueprint"] as const;

// --- Weapons ---
/** The starter weapon. Any byproduct is ammo. */
export const SHOOTER = {
  /** Health removed per hit. */
  damage: 4,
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
    { cost: { carrot: 4 }, damage: 9, cooldown: 0.65 },
    { cost: { carrot: 6 }, damage: 11, cooldown: 0.6 },
    { cost: { carrot: 8 }, damage: 14, cooldown: 0.55 },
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
    { cost: { tomato: 4 }, damage: 12, cooldown: 1.4, splash: 1.8, slowSeconds: 3 },
    { cost: { tomato: 6 }, damage: 16, cooldown: 1.3, splash: 2, slowSeconds: 4 },
    { cost: { tomato: 8 }, damage: 22, cooldown: 1.2, splash: 2.2, slowSeconds: 5 },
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

// --- Land (phase 4) ---
/**
 * Land beyond the home farm, bought at its sign by the fence. `sign`: where the sign stands, inside the home farm.
 * East is overgrown and cleared tile by tile; the woodland's beds grow mushrooms by themselves; the north has the barn's
 * kitchen corner and the windmill.
 */
export const LAND = {
  south: { price: 250, sign: { x: -1.5, z: 14.4 } },
  east: { price: 400, sign: { x: 17.4, z: 2 } },
  west: { price: 350, sign: { x: -17.4, z: -3 } },
  north: { price: 600, sign: { x: -10, z: -14.4 } },
} as const;
/** How close to a land's sign a player must stand to buy it, in meters. */
export const SIGN_REACH = 2;
/** Overgrown tiles in the east are cleared by holding E. Now and then seeds turn up. */
export const CLEARING = { seconds: 1, seedChance: 0.25, seeds: 2 } as const;
/** Days the paddock takes off a defensive plant's growing. */
export const PADDOCK_FASTER_DAYS = 1;
/** Extra chance of golden for a crop of quality on land beyond the home farm. Out there it is harder to defend. */
export const FAR_GOLDEN_CHANCE = 0.1;
/** Compost the windmill makes every dawn. */
export const WINDMILL_COMPOST = 1;
/** The barn's kitchen corner, in the north grounds: one more board and stove. */
export const BARN = { board: { x: -8.2, z: -20 }, stove: { x: -6.4, z: -20 } } as const;
/** Where the windmill stands. */
export const WINDMILL = { x: 8, z: -20 } as const;
/** What stands on land beyond the home farm, by land: the barn's counter with its board and stove, the windmill, the broken cart. */
export const LAND_OBSTACLES = {
  south: [{ kind: "cart", x: 13, z: 20.3, halfWidth: 1.2, halfDepth: 0.7, stopsShots: true }],
  east: [],
  west: [{ kind: "stump", x: -21, z: -9, halfWidth: 0.5, halfDepth: 0.5, stopsShots: false }],
  north: [
    { kind: "barn", x: -7.3, z: -20, halfWidth: 1.8, halfDepth: 0.45, stopsShots: true },
    { kind: "windmill", x: 8, z: -20, halfWidth: 1.2, halfDepth: 1.2, stopsShots: true },
  ],
} as const satisfies Readonly<Record<"south" | "east" | "west" | "north", readonly Obstacle[]>>;

// --- Materials, blueprints and gear (phase 4) ---
/**
 * Upgrades that change how a thing works. Each thing holds one, chosen each morning for free.
 * `price`: money; `material`: one kind and how many.
 */
export const BLUEPRINTS = {
  twinBolts: { holder: "crossbow", price: 120, material: "feathers", count: 3 },
  barbed: { holder: "crossbow", price: 120, material: "slime", count: 3 },
  sticky: { holder: "mortar", price: 140, material: "slime", count: 3 },
  triple: { holder: "mortar", price: 140, material: "shell", count: 2 },
  slugShot: { holder: "blunderbuss", price: 140, material: "shell", count: 3 },
  springStock: { holder: "blunderbuss", price: 120, material: "feathers", count: 3 },
  rapid: { holder: "shooter", price: 90, material: "feathers", count: 2 },
  marker: { holder: "shooter", price: 90, material: "slime", count: 2 },
  watchman: { holder: "turret", price: 110, material: "feathers", count: 2 },
  grumpy: { holder: "turret", price: 110, material: "shell", count: 2 },
  bigPot: { holder: "kitchen", price: 160, material: "shell", count: 2 },
  slowCooker: { holder: "kitchen", price: 100, material: "slime", count: 2 },
  rainBarrel: { holder: "field", price: 100, material: "slime", count: 2 },
  beehives: { holder: "field", price: 180, material: "feathers", count: 3 },
} as const;
/** Numbers of the blueprints whose effects live in these rules. Weapon and turret effects are listed for their owners. */
export const BLUEPRINT_EFFECTS = {
  /** Slow cooker: dishes cook this much slower, and never burn. */
  slowCooker: 1.4,
  /** Twin bolts: radians between the two. Barbed: bleed per second and seconds. Marker: extra damage from the partner. */
  twinBoltsFan: 0.12,
  barbedBleed: { perSecond: 4, seconds: 3 },
  markerShare: 1.2,
  /** Rapid: cooldown and spread, as shares. Spring stock: meters pushed back. Grumpy turret: range and push, in meters. */
  rapid: { cooldown: 0.5, spread: 2 },
  springStockMeters: 2.5,
  grumpy: { range: 3.5, push: 1.2 },
} as const;
/** Two things each farmer wears, bought once with money and a material, then chosen by each player. */
export const GEAR = {
  light: { slot: "boots", price: 80, material: "feathers", count: 2 },
  grippy: { slot: "boots", price: 80, material: "slime", count: 2 },
  muddy: { slot: "boots", price: 60, material: "slime", count: 1 },
  medic: { slot: "belt", price: 100, material: "feathers", count: 2 },
  ammo: { slot: "belt", price: 90, material: "shell", count: 2 },
  chef: { slot: "belt", price: 90, material: "slime", count: 2 },
  builder: { slot: "belt", price: 70, material: "shell", count: 1 },
} as const;
export const GEAR_EFFECTS = {
  /** Walking speed and dodge distance, as shares. */
  lightSpeed: 1.08,
  grippyDodge: 0.8,
  /** Seconds to revive with the medic belt, and health more. */
  medic: { seconds: 0.8, extraHp: 30 },
  /** Byproducts from each harvest, as a share. Chopping speed, as a share. */
  ammoShare: 1.5,
  chefSpeed: 2,
} as const;
/** Built from materials at the workbench. The glue trap slows enemies that cross it; the shell wall is a stronger wall. */
export const GLUE_TRAP = { cost: { slime: 3 }, uses: 6, slowSeconds: 3, reach: 0.7 } as const;
export const SHELL_WALL = { cost: { shell: 3 }, hp: 200 } as const;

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
  damage: 6,
  /** Seconds between shots. */
  cooldown: 0.6,
  /** Shot speed in meters per second. */
  speed: 18,
  /** How far it sees and shoots, in meters. */
  range: 7,
  /** Half the width of its post, which players cannot walk through, in meters. */
  halfWidth: 0.3,
} as const;

// --- Enemies ---
export const SLUG = {
  /** Health on the first night. */
  hp: 52,
  /** Extra health each following night. A full field cannot attract ever more slugs, so later ones are tougher instead. */
  hpPerDay: 5,
  /** Most health a slug can have. */
  maxHp: 140,
  /** Meters per second on the first night. */
  speed: 0.9,
  /** Extra speed each following night. */
  speedPerDay: 0.06,
  /** Fastest a slug can be. Well below walking speed, so nobody is ever run down. */
  maxSpeed: 1.6,
  /** Seconds to eat one crop. */
  eatSeconds: 8,
  /** Distance from the middle at which shots hit it and it can bite, in meters. */
  radius: 0.55,
  /** Gap it keeps from things in its way, in meters. Less than PLAYER_RADIUS, or a player leaning on a wall would be out of reach. */
  clearance: 0.3,
  /** Seconds of one push forward. It crawls in pulses, fast then nearly still, like a real slug. */
  pulseSeconds: 1.1,
  /** Radians it sways to either side of its way. */
  weave: 0.3,
  /** Seconds of one sway from side to side and back. */
  weaveSeconds: 2.6,
  /** A bold slug is this much faster. */
  boldSpeed: 1.15,
  /** How far a bold slug notices players, in meters. */
  boldSight: 13,
  /** A greedy slug turns on whoever shoots it from this close, in meters. */
  provokeRange: 5,
  /** A slug that hunts someone forgets them beyond this, in meters. */
  forgetRange: 13,
  /** How close a player must be for a slug to attack, in meters. */
  reach: 3.8,
  /** Most slugs winding up or lunging at one player at once; the others circle. One on a hunt. */
  attackersAtOnce: 2,
  /** Radians around a player a waiting slug aims each step, so it circles. */
  circleStep: 0.5,
  /** A player closer than this, in front of a slug on its way to a crop, gets lunged at even by a greedy one. */
  guardReach: 2,
  /** Radians either side of the way it crawls that count as in front. */
  guardAngle: 0.6,
  /** Seconds it rears up before a lunge. Long enough to see and dodge. */
  windupSeconds: 0.7,
  /** Share of a walking player's way it allows for when it aims: 1 would be perfect. */
  leadShare: 0.8,
  /** Seconds into the windup when its aim is fixed. After this, stepping aside works. */
  aimSeconds: 0.35,
  /** Meters of one lunge. */
  lungeMeters: 3.5,
  lungeSeconds: 0.35,
  /** Reach of a lunge around the slug, in meters. */
  lungeRadius: 0.6,
  /** Health a lunge takes from a player. */
  lungeDamage: 45,
  /** Health a lunge takes from a wall. */
  wallDamage: 16,
  /** Seconds it lies flat after a lunge. The time to punish it. */
  recoverSeconds: 0.9,
  /** Damage taken while it recovers, as a share of the usual. */
  recoverDamage: 1.5,
  /** Seconds a bolt or a burst during a windup stuns it. */
  hurtSeconds: 0.4,
  /** Seconds any hit stops a meal. The meal is kept, not undone. */
  mealHurtSeconds: 0.5,
  /** Seconds a shy slug backs off when hurt, and how much faster than its crawl. */
  retreatSeconds: 1.5,
  retreatSpeed: 1.6,
  /** Radians a shy slug's retreat turns away from straight back, so it comes back from another side. */
  retreatTurn: 1.1,
} as const;
/** How far each hit pushes an enemy back, in meters. */
export const KNOCKBACK = { seed: 0.08, bolt: 0.35, burst: 0.6 } as const;
export const CROW = {
  hp: 10,
  /** Meters per second, flying in, around and away. */
  speed: 4,
  /** Distance from the middle at which shots hit it, in meters. Generous, because it moves fast. */
  radius: 0.7,
  /** How high it circles, in meters. */
  height: 2.2,
  /** Meters per second up or down. */
  climbSpeed: 3,
  /** How far from the middle of the farm it circles, in meters. */
  circleRadius: 6,
  /** Seconds it circles, cawing, before it picks a crop. */
  circleSeconds: 3,
  /** Seconds between picking a crop and diving at it: wings tucked, a cry, a ring on the tile. */
  markSeconds: 0.9,
  /** Meters per second of the dive, in a straight line. */
  diveSpeed: 10,
  /** Reach of the dive's low end around the crow, in meters, and the health it takes from whoever stands there. */
  diveRadius: 0.7,
  diveDamage: 25,
  /** Seconds at the end of the dive when it is low enough to hurt. */
  diveLowSeconds: 0.35,
  /** Seconds it pecks before it has the crop out of the ground. */
  peckSeconds: 1.2,
  /** Meters per second and meters up while it carries a crop off. Low and slow enough to shoot. */
  carrySpeed: 3.5,
  carryHeight: 1.2,
  /** Seconds a crow scared off before its theft stays away, and how often it comes back. */
  fleeSeconds: 5,
  tries: 2,
  /** How far outside the farm it appears and goes, in meters. */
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
export const NIGHT_ENEMIES_PER_CROP = 0.66;
/** Fewest enemies in one night, however empty the field is. */
export const NIGHT_MIN_ENEMIES = 2;
/** Each tech tier a farm has reached makes its nights as hard as this many days later. */
export const NIGHT_DAYS_PER_TIER = 2;
/** Seconds until dawn once the last enemy is gone, so nobody waits out an empty night. */
export const DAWN_AFTER_LAST = 5;
/** The four waves of a night. `slugs` and `crows`: share of the night's enemies in each. `after`: latest start, in seconds after the wave before. */
export const WAVES = [
  { name: "opening", slugs: 0.1, crows: 0, after: 0 },
  { name: "escalation", slugs: 0.2, crows: 0.4, after: 35 },
  { name: "heavy", slugs: 0.3, crows: 0.2, after: 45 },
  { name: "final", slugs: 0.4, crows: 0.4, after: 45 },
] as const;
/** Seconds from nightfall to the first wave. */
export const FIRST_WAVE_SECONDS = 8;
/** Once at most this many enemies are left, the next wave comes after a pause of WAVE_WARNING_SECONDS. */
export const WAVE_LULL_ENEMIES = 1;
/** Seconds of pause before each wave, to breathe and move to its way in. The horn sounds as it begins. */
export const WAVE_WARNING_SECONDS = 6;
/** Seconds a wave has the farm to itself before a lull can start the pause, so a small wave is still a fight. */
export const WAVE_SHORTEST_SECONDS = 15;
/** Day one teaches the lunge: one slow bold slug a wave, then three at once. */
export const DAY_ONE_SLUGS = [1, 1, 1, 3] as const;
/** Share of a night's slugs of each temper, and the first day each can come. */
export const TEMPERS = {
  greedy: { share: 0.3, fromDay: 1 },
  bold: { share: 0.55, fromDay: 2 },
  shy: { share: 0.15, fromDay: 3 },
} as const;
/** A hunt night: this share of its slugs is bold. */
export const HUNT_BOLD_SHARE = 1;
/** A raid night: this many times the usual crows, still within the night's total. */
export const RAID_CROWS = 2;
/** A swarm night: small slugs that fall to two seeds, crawl this much faster and come this many times as many. */
export const SWARM = { hp: 10, speed: 1.8, count: 1.6 } as const;
/** However many a night's kind brings, never more enemies than this for each crop, so an undefended night cannot ruin the farm. */
export const NIGHT_MOST_PER_CROP = 2 / 3;
/** A siege night: its slugs have this much of the usual health. */
export const SIEGE_HP = 1.25;
/** Meters between slugs that come in through the same way together. */
export const SLUG_SPACING = 0.9;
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
