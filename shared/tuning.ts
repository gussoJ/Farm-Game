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
  knock: 1,
  /** Share of the knockback still to come that each tick pushes. A shove that eases off. */
  knockShare: 0.5,
  /** Less knockback left than this, in meters, is pushed at once. */
  knockEnd: 0.03,
  /** Ticks after a hit in which nothing else can hit. 0.3 seconds. A longer attack still hits only once: past.ts. */
  safeTicks: 6,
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
  /** Moves in line at once, waiting for a moment or not. Past these the newest takes the last place, so a flood cannot grow the line. */
  line: 16,
} as const;
/** Where each slot appears on joining, in meters left or right of the farm center. */
export const SPAWN_X = [-1.5, 1.5] as const;
export const SPAWN_Z = -4.5;

/** Half a player's width, in meters. */
export const PLAYER_RADIUS = 0.35;
/** Most meters one tick pushes a player out of their partner: a gentle nudge, not a shove. */
export const CROWD_PUSH = 0.04;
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
/** The notice board, where the path from the well meets the kitchen. Read within KITCHEN_REACH of it. */
export const NOTICE_BOARD = { x: 2.9, z: -11 } as const;
/** Kinds of things that stand in the world for good. */
export type ObstacleKind =
  | "well"
  | "noticeBoard"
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
  { kind: "log", x: -12.8, z: 2.4, halfWidth: 1.3, halfDepth: 0.35, stopsShots: false },
  { kind: "pond", x: 12.6, z: 11.4, halfWidth: 1.6, halfDepth: 1.2, stopsShots: false },
  // Two posts and a wall of planks between them, 2.6 meters wide: its papers face south, to the path. Its roof is above every head, so the box is the posts and planks.
  { kind: "noticeBoard", ...NOTICE_BOARD, halfWidth: 1.3, halfDepth: 0.2, stopsShots: true },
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
/** Farming and cooking. Four minutes: with finds and compost a new pair is busy for about three, and the vote ends it sooner. */
export const DAY_SECONDS = 240;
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
/** Pours per full can. */
export const CAN_USES = 10;
/** Tiles in a line that one pour waters: the one pointed at and the one behind it. */
export const POUR_TILES = 2;
/** Carrot seeds on a new farm. */
export const START_SEEDS = 12;
/** Tomato seeds on a new farm, so carrots can be planted beside the neighbor they like from day 1. */
export const START_TOMATO_SEEDS = 4;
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
/** Carrot tops on a new farm, for the crossbow once it is crafted. */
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
   * Points from which a crop is good, and from which it may be golden. Good is within reach of a new farm's dark soil, with
   * water and a liked neighbor; golden needs rich soil too. Weighed by the simulated pairs in shared/pairs.test.ts.
   */
  good: 3,
  golden: 4,
  goldenChance: 0.25,
  /**
   * Extra share of a dish's price, averaged over the crops in it. A dish of golden crops pays double. Good at 0.4, so good
   * crops raise an average pair's ten days by about 13% and a careful pair's by about 49%, which ends a third ahead of an
   * average pair. Weighed with the crate paying for every dish: at a half the average gain is 16%, at a quarter careful
   * pairs end less than a quarter ahead.
   */
  bonus: { normal: 0, good: 0.4, golden: 1 },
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
  /**
   * Health a player gets back from eating mushrooms. Any more than 10 and one in the pocket outlives a second lunge: with one each an average
   * pair went down on 12% of nights around round 30 (25% without), at 15 as at 25. At 10 it is 21%.
   */
  heal: 10,
  /** Seeds in a lost crate, of one kind of crop. */
  crateSeeds: 4,
  /** How close a player must be to take one, in meters. */
  reach: 1.4,
  /** Mushrooms grow this close inside the fence, in meters. */
  fenceGap: 1.2,
} as const;
/** Mushrooms taken along instead of eaten, and thrown to the partner. What one heals is FINDS.heal, wherever it is eaten. */
export const MUSHROOMS = {
  /** Most one player carries. */
  most: 2,
  /** How far a throw goes, in meters. It comes down where the player points if that is nearer, but never closer than `least`, at the thrower's own feet. */
  meters: 4,
  least: 1.5,
  /** Where it cannot come down there, it comes down this much shorter, and again, in meters. */
  shorter: 0.25,
  /** Seconds it is in the air, when nobody can have it yet. */
  seconds: 0.5,
  /** How close a player's middle must come to a thrown one to have it, in meters. */
  reach: 0.9,
  /** Seconds after a throw in which whoever threw it does not pick it up again. */
  notBackFor: 2,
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
/**
 * Seconds on the stove until a dish is done. One cook keeps both stoves going with a dish every 6 to 9 seconds, 25 to 35 in a
 * day, while the home field grows about 24 crops a day, 12 dishes: what a pair sells is bounded by its field, not its stoves.
 */
export const COOK_SECONDS = 12;
/** Seconds a finished dish can safely wait on the stove. */
export const DONE_SECONDS = 8;
/** Seconds of alarm after that, before it burns. */
export const WARNING_SECONDS = 4;
/** How close a player must be to use something in the kitchen, in meters. */
export const KITCHEN_REACH = 1.6;

// --- The order and the van ---
/** Seconds into the day when the van arrives, PAY_FALL_SECONDS before the day ends. It stays until the day ends. */
export const VAN_ARRIVES = 150;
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
/** Each piece of land bought lets an order hold one dish more, up to this. */
export const MAX_ORDER_WITH_LAND = 5;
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
  /** "By noon": seconds into the day, half of it, so before the van's usual time. */
  earlySeconds: DAY_SECONDS / 2,
  customers: ["Mrs Pennywhistle", "the Miller", "Old Tom", "the Vicar", "Granny Oak", "the Schoolteacher"],
  /** Defensive seeds in a seed gift. */
  giftSeeds: 4,
  /** Share of gifts that are a blueprint the farm does not have yet, if there is one; the rest are seeds. Measured: at a half, free blueprints outnumbered bought ones. */
  blueprintGifts: 1 / 3,
  /** The first morning a special order is offered. */
  fromDay: 3,
} as const;
/** Every third full order in a row brings a reward, in turn: a raise, then a blueprint. */
export const STREAK_REWARDS = ["raise", "blueprint"] as const;

// --- Weapons ---
/** The starter weapon. It never runs out. */
export const SHOOTER = {
  /** Health removed per hit. */
  damage: 4,
  /** Poise removed per hit: light, so it staggers only small enemies, and slowly. */
  poise: 2,
  /** Share that gets through armor. */
  armored: 0.1,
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
  /** One entry per level. `cost`: whole crops to craft it. `damage`: health removed per hit. `cooldown`: seconds between bolts, clearly less each level; damage is held down so no kill is over a fifth quicker than before phase 21. */
  levels: [
    { cost: { carrot: 4 }, damage: 9, cooldown: 0.65 },
    { cost: { carrot: 6 }, damage: 11, cooldown: 0.55 },
    { cost: { carrot: 8 }, damage: 12.5, cooldown: 0.45, ricochet: 5 },
  ],
  /** Poise removed per hit. */
  poise: 9,
  /** Share that gets through armor. */
  armored: 0.3,
  /** Meters a bolt throws its shooter back: a nudge. */
  kick: 0.15,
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
    { cost: { tomato: 6 }, damage: 14.5, cooldown: 1.2, splash: 2, slowSeconds: 4 },
    { cost: { tomato: 8 }, damage: 25, cooldown: 1, splash: 2.2, slowSeconds: 5, pulp: 4 },
  ],
  /** Poise removed per hit. */
  poise: 14,
  /** Share that gets through armor. */
  armored: 0.6,
  /** Meters a shell throws its shooter back. */
  kick: 0.3,
} as const;
/** Seven pumpkin seeds in a cone, for panic and beetles up close. Pumpkin seeds are ammo, one per shot. */
export const BLUNDERBUSS = {
  /** Seed speed in meters per second. */
  speed: 22,
  /** How far the seeds fly, in meters. */
  range: 4.5,
  /** Half the width of the cone, in radians. */
  cone: 0.38,
  /** Meters the shot throws its shooter back: a real step, which buys room unless a wall is behind. The spring stock's is bigger and safe. */
  kick: 1.5,
  /** Meters a pull throws whatever its seeds find close to the muzzle, once a pull. */
  blast: 1.5,
  /** Meters from the muzzle within which a pull throws what its seeds find. */
  blastReach: 3,
  /** Poise removed per seed. */
  poise: 6,
  /** Share that gets through armor: big seeds, close up. */
  armored: 0.3,
  /**
   * One entry per level, as above. `seeds`: seeds a shot. `staggersWithin`: meters within which a hit staggers at once.
   * Level 3 keeps level 2's pull, so it is never the slower one, and waits 0.9 s: at 0.8 s its slug shot killed over a fifth quicker than before phase 21.
   */
  levels: [
    { cost: { pumpkin: 2 }, damage: 4, cooldown: 1.1, seeds: 7, staggersWithin: 0 },
    { cost: { pumpkin: 3 }, damage: 4, cooldown: 0.95, seeds: 9, staggersWithin: 0 },
    { cost: { pumpkin: 4 }, damage: 4, cooldown: 0.9, seeds: 9, staggersWithin: 2 },
  ],
} as const;
/** The Pink Wobbler: a toy swung as a sword, the one weapon without a shot. It needs no ammunition, and only drops: see RARE_DROP. */
export const WOBBLER = {
  /** Meters to the middle of what it can hit, a little more than the boot. */
  reach: 2,
  /** Radians of one swing, half to either side of the aim: a quarter turn. */
  arc: Math.PI / 2,
  /** Poise removed per hit: half a slug's, so the second swing staggers and one never does. */
  poise: 6,
  /** Share that gets through armor: none. */
  armored: 0,
  /** Meters it shoves what it hits, as a burst does at its edge. */
  shove: 0.6,
  /** One entry per level, each a drop found. `damage`: health removed from everything in the swing. `cooldown`: seconds between swings. */
  levels: [
    { damage: 10, cooldown: 0.45 },
    { damage: 13, cooldown: 0.45 },
    { damage: 16, cooldown: 0.4 },
  ],
} as const;
/** The weapon that only drops. */
export const RARE_DROP = {
  /** Chance that a night drops one if every pest dies, whatever the night's size: about one night in twenty. */
  perNight: 0.05,
  /** How close a player's middle must come to have what lies there, in meters. */
  reach: 0.9,
} as const;
/** The crates with something silly to wear. Whoever comes as close as to the weapon opens one. */
export const RARE_WEAR = {
  /** Chance that a night brings one if every pest dies, whatever the night's size: about one night in 33. */
  perNight: 0.03,
} as const;
/** The level at which a crafted weapon's maker picks one of its two specials at the workbench, free. */
export const CHOICE_LEVEL = 2;
/** Seconds a slug stays slowed after leaving a mortar's pulp, so it is slowed the whole time it is in it. */
export const PULP_SLOW = 0.25;
/** Walking speed with a heavy weapon (mortar or blunderbuss) in hand, as a share of the usual. */
export const HEAVY_WALK = 0.9;
/** Speed of a slowed enemy, as a share of its usual speed. */
export const SLOWED_SPEED = 0.45;

// --- Pumpkin Walls ---
export const WALL = {
  /**
   * What one go at the workbench takes and makes, by how many pumpkin walls the farm has already, standing or in stock:
   * three for a pumpkin, two from the 61st, one from the 121st, and two pumpkins for one from the 181st.
   */
  batches: [
    { owned: 0, pumpkins: 1, walls: 3 },
    { owned: 60, pumpkins: 1, walls: 2 },
    { owned: 120, pumpkins: 1, walls: 1 },
    { owned: 180, pumpkins: 2, walls: 1 },
  ],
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
  // The brief said 250, weighed when only the order was paid. With the crate paying for every dish a pair that saves can pay
  // 600 on day 7 and buys the rest about every three days after; the simulated pairs in shared/pairs.test.ts hold it there.
  south: { price: 600, sign: { x: -1.5, z: 14.4 } },
  east: { price: 1600, sign: { x: 17.4, z: 2 } },
  west: { price: 1400, sign: { x: -17.4, z: -3 } },
  north: { price: 2400, sign: { x: -10, z: -14.4 } },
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
 * `price`: money, so that an average pair can pay for its first weapon blueprint on day 4 or 5; `material`: one kind and how many.
 */
export const BLUEPRINTS = {
  twinBolts: { holder: "crossbow", price: 300, material: "feathers", count: 3 },
  barbed: { holder: "crossbow", price: 300, material: "slime", count: 3 },
  sticky: { holder: "mortar", price: 350, material: "slime", count: 3 },
  triple: { holder: "mortar", price: 350, material: "shell", count: 2 },
  slugShot: { holder: "blunderbuss", price: 350, material: "shell", count: 3 },
  springStock: { holder: "blunderbuss", price: 300, material: "feathers", count: 3 },
  rapid: { holder: "shooter", price: 225, material: "feathers", count: 2 },
  marker: { holder: "shooter", price: 225, material: "slime", count: 2 },
  watchman: { holder: "turret", price: 275, material: "feathers", count: 2 },
  grumpy: { holder: "turret", price: 275, material: "shell", count: 2 },
  bigPot: { holder: "kitchen", price: 400, material: "shell", count: 2 },
  slowCooker: { holder: "kitchen", price: 250, material: "slime", count: 2 },
  rainBarrel: { holder: "field", price: 250, material: "slime", count: 2 },
  beehives: { holder: "field", price: 450, material: "feathers", count: 3 },
} as const;
/** Numbers of the blueprints whose effects live in these rules. Weapon and turret effects are listed for their owners. */
export const BLUEPRINT_EFFECTS = {
  /** Slow cooker: dishes cook this much slower, and never burn. */
  slowCooker: 1.4,
  /** Twin bolts: radians between the two, and each one's share of a bolt's damage and poise. One carrot top pays for both. */
  twinBoltsFan: 0.12,
  twinBoltsShare: 0.7,
  /** Barbed: health a second and seconds. It comes off once a second, armor or not, and a new barb only starts it again. */
  barbedBleed: { perSecond: 4, seconds: 3 },
  /** Marker: what the partner's hits do to a marked enemy, as a share, and seconds a mark lasts. */
  markerShare: 1.2,
  markerSeconds: 4,
  /** Rapid: cooldown, reach and poise of a seed, as shares. Half the reach means standing where slugs leap. */
  rapid: { cooldown: 0.5, range: 0.5, poise: 0.5 },
  /**
   * Spring stock: meters thrown back, ticks nothing can hurt (a dodge's safe ticks), and seconds a shot may come before
   * the weapon is ready on the server, since the client keeps the rhythm; what came early is added to the next wait.
   */
  springStockMeters: 2.5,
  springStockSafeTicks: 6,
  springStockEarly: 0.2,
  /** Grumpy turret: range and push, in meters. */
  grumpy: { range: 3.5, push: 1.2 },
  /** Sticky: meters from where a shell lands within which it clings to an enemy, more than a bolt and a burst's edge shove it together, and seconds until it bursts there, inside any armor, on the soft part. */
  sticky: { reach: 1.5, seconds: 0.8 },
  /** Triple: three shells in a row along the aim, this many meters apart, each this share of the damage and poise. */
  tripleShare: 0.45,
  tripleGap: 1.2,
  /** Slug shot: the blunderbuss fires one heavy ball of this share of the cone's damage and poise, with the crossbow's reach, through armor. */
  slugShotShare: 0.5,
  /** Watchman: the turret marks a crow for this long instead of shooting, and what players' hits do to it meanwhile, as a share. */
  watchmanSeconds: 4,
  watchmanShare: 1.5,
} as const;
/** Two things each farmer wears, bought once with money and a material, then chosen by each player. */
export const GEAR = {
  light: { slot: "boots", price: 200, material: "feathers", count: 2 },
  grippy: { slot: "boots", price: 200, material: "slime", count: 2 },
  muddy: { slot: "boots", price: 150, material: "slime", count: 1 },
  medic: { slot: "belt", price: 250, material: "feathers", count: 2 },
  ammo: { slot: "belt", price: 225, material: "shell", count: 2 },
  chef: { slot: "belt", price: 225, material: "slime", count: 2 },
  builder: { slot: "belt", price: 175, material: "shell", count: 1 },
} as const;
export const GEAR_EFFECTS = {
  /** Walking and sprinting speed, as a share. Meters a dodge goes farther. */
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
/**
 * `price`: money for one. `limit`: the most a farm can own. Without a limit a farm is never refused one more: each one after
 * the first `free` costs PRICE_RISE times the one before. `fromDay`: the round it is first sold.
 * `material` and `count`: what the first one also costs, as a blueprint does.
 */
export const TECH = {
  bigCan: { price: 200, limit: 1 },
  quickStove: { price: 375, limit: 1 },
  // The second of these two still costs what it did while two were the most.
  sprinkler: { price: 500, free: 1 },
  turret: { price: 375, free: 1 },
  // The first is paid in what its prey leaves: packs of slugs, beetles, crows.
  mortarTurret: { price: 400, fromDay: 11, material: "slime", count: 3 },
  boltThrower: { price: 450, fromDay: 14, material: "shell", count: 3 },
  crowRattle: { price: 325, fromDay: 18, material: "feathers", count: 3 },
} as const;
/** How many times dearer each next one is, of what a farm can own any number of. */
export const PRICE_RISE = 1.15;
/** Such a price is rounded to this many coins. */
export const PRICE_STEP = 5;
/** Money a careful pair has put into turrets by round 40: a guess, from about 700 a round on its home plots. */
export const TURRET_PURSE = 30_000;
/**
 * The most turrets of all kinds the server's tick, the snapshot and the frame carry, of the 20, 40 and 80 that phase 17 measures.
 * The prices must keep a farm that spends TURRET_PURSE under it: 40 until that measuring says otherwise.
 */
export const TURRET_CEILING = 40;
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
  /** Poise removed per hit: none, or turrets alone would keep slugs staggered and win the night by themselves. */
  poise: 0,
  /** Share that gets through armor. */
  armored: 0.1,
  /** Seconds between shots. */
  cooldown: 0.6,
  /** Shot speed in meters per second. */
  speed: 18,
  /** How far it sees and shoots, in meters. */
  range: 7,
  /** Half the width of its post, which players cannot walk through, in meters. */
  halfWidth: 0.3,
} as const;
/** The other makes of turret fire this many times slower than the weapon each is made from, as the Scarecrow Turret does to the Seed Shooter. */
export const TURRET_SLOWER = 2;
/** The mortar turret, against packs: a level 1 mortar shell lobbed where most ground enemies stand. Like every turret it staggers and throws nothing. */
export const MORTAR_TURRET = {
  /** Seconds between shells. */
  cooldown: MORTAR.levels[0].cooldown * TURRET_SLOWER,
  /** Farthest landing spot, in meters: the mortar's. */
  range: MORTAR.range,
  /** Nearest landing spot, in meters: closer than this it cannot aim. */
  nearest: 3,
  /** Ground enemies one burst must catch, or it holds its fire. */
  pack: 3,
} as const;
/** The bolt thrower, against what stops turrets: a level 1 crossbow bolt at the nearest beetle or spitter. */
export const BOLT_THROWER = {
  /** Seconds between bolts. */
  cooldown: CROSSBOW.levels[0].cooldown * TURRET_SLOWER,
  /** How far it sees and a bolt flies, in meters: the crossbow's, and further than a spitter spits. */
  range: CROSSBOW.range,
  /** Share that gets through armor: all of it, as a slug shot's. */
  armored: 1,
} as const;

// --- Stagger and finishing blows ---
export const POISE = {
  /** Poise of each kind when untouched. 0 never staggers. */
  most: { slug: 12, crow: 0, beetle: 45, spitter: 16, mole: 16, harvester: 12 },
  /** Seconds without a hit before poise comes back in full. */
  back: 1.5,
  /** Seconds a staggered enemy stands still. */
  stagger: 1.8,
  /** Damage a staggered enemy takes, as a multiple. */
  staggeredDamage: 1.5,
} as const;
/** A second, different weapon on the same pest: that hit takes more poise. Never more damage. */
export const CROSSFIRE = {
  /** Seconds after one weapon's hit within which another weapon's counts. */
  seconds: 1,
  /** Poise the second weapon's hit takes, as a multiple. */
  poise: 2,
} as const;
/** Damage on a weak point, as a multiple. */
export const WEAK_DAMAGE = 2;
/** E next to a staggered enemy. */
export const FINISH = {
  /** How close the player must be, in meters. */
  reach: 1.8,
  /** Seconds nothing can hurt the player who strikes it. */
  seconds: 0.4,
  /** Health the player gets back. */
  hp: 5,
  /** Stamina the player gets back. */
  stamina: 25,
  /** Ammo for each crafted weapon the farm owns. */
  ammo: 4,
} as const;
/** A dodge started just before something would have hit. */
export const PERFECT = {
  /** Seconds before the hit, as the player saw it, that the dodge may have started. */
  before: 0.18,
  /** Stamina back. */
  stamina: 34,
  /** Seconds the next shot does more. */
  seconds: 2,
  /** Damage and poise of that shot, as a multiple. */
  power: 2,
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
  /** Seconds to eat one crop. Short enough that a thief has to be met, not waited out. */
  eatSeconds: 5,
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
  /** How far a slug notices players, in meters. */
  boldSight: 13,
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
  /** Health a lunge takes from a player. From 50 on, two put a fresh player down. */
  lungeDamage: 55,
  /** Health a lunge takes from a wall. */
  wallDamage: 16,
  /** Seconds it lies flat after a lunge. The time to punish it. */
  recoverSeconds: 0.9,
  /** Damage taken while it recovers, as a share of the usual. */
  recoverDamage: 1.5,
  /** Seconds a bolt or a burst during a windup stuns it. */
  hurtSeconds: 0.4,
  /** Seconds a hit stops a slug that has eaten some. A player's hit on an eating slug also undoes the meal: see STEALING. */
  mealHurtSeconds: 0.5,
  /** Seconds a shy slug backs off when hurt, and how much faster than its crawl. */
  retreatSeconds: 1.5,
  retreatSpeed: 1.6,
  /** Radians a shy slug's retreat turns away from straight back, so it comes back from another side. */
  retreatTurn: 1.1,
} as const;
/** How far each hit pushes an enemy back, in meters. Beetles are too heavy for any of it. */
export const KNOCKBACK = {
  seed: 0.15,
  bolt: 0.8,
  /** In the middle of a mortar's burst, which scatters a pack. */
  burst: 2,
  /** At a burst's edge, with a straight fall between; a puffball shoves this far all over. */
  edge: 0.6,
} as const;
/** Longest piece of a shove tried at once, in meters: less than a fence and its clearance are wide, so nothing is thrown over one. */
export const SHOVE_STEP = 0.25;
/** A player's hit on a thief at its crop: an eating slug or a pecking crow is thrown off, and its meal starts over. */
export const STEALING = {
  /** Meters an eating slug is thrown, straight away from the shot, whatever hit it. Big, so it is easy to tell. */
  knock: 2.5,
  /** Seconds from the hit until a thrown slug crawls on: it flies for almost half of one, then lies dazed. Not a stun: no kick, and no more damage. */
  dazeSeconds: 1.4,
  /** Meters a pecking crow is thrown. */
  crowKnock: 2,
  /** Meters up a pecking crow is tossed as it is thrown. */
  crowLift: 1.5,
} as const;
/** Bold slugs, and every slug on a hunt, leap instead of lunging: from further, and quicker. */
export const LEAP = {
  meters: 5.5,
  seconds: 0.45,
  /** Day one teaches the short lunge; bold slugs leap from this day. */
  fromDay: 2,
  /** From this day a bold slug that missed may leap once more, after a quicker windup. */
  againFromDay: 4,
  againWindup: 0.45,
  /** Seconds into that quicker windup when its aim is fixed. */
  againAim: 0.2,
  /** Further than this from its prey when the leap ends counts as a miss, in meters. */
  missed: 1.4,
} as const;

export const CROW = {
  hp: 10,
  /** Meters per second, flying in, around and away. */
  speed: 4,
  /** Distance from the middle at which shots hit it, in meters. Generous, because it moves fast. */
  radius: 0.7,
  /** How high it arrives and circles, in meters: out of reach of every shot. */
  height: 4.5,
  /** How low it comes down while it marks a crop, in meters. */
  markHeight: 2.2,
  /** Shots only reach crows lower than this, in meters. */
  reachHeight: 3,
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
  diveDamage: 30,
  /** Seconds at the end of the dive when it is low enough to hurt. */
  diveLowSeconds: 0.35,
  /** Seconds it pecks before it has the crop out of the ground. */
  peckSeconds: 0.9,
  /** Meters per second and meters up while it carries a crop off. Low and slow enough to shoot. */
  carrySpeed: 3.5,
  carryHeight: 1.2,
  /** Seconds a crow scared off before its theft stays away, and how often it comes back. */
  fleeSeconds: 5,
  tries: 2,
  /** How far outside the farm it appears and goes, in meters. */
  hideDistance: 4,
} as const;
/** The crow rattle: its clap scares off the crow that marked a crop near it, as a hit would. It hurts nothing. */
export const CROW_RATTLE = {
  /** How far from its post the marked crop may be, in meters: as far as the Scarecrow Turret sees. */
  range: TURRET.range,
  /** Seconds between claps: as long as a scared crow stays away, so one rattle holds off one crow. */
  cooldown: CROW.fleeSeconds,
} as const;

export const BEETLE = {
  /** Health, and the most it grows with the days: a fifth more. */
  hp: 100,
  hpGrowth: 0.2,
  /** Days until its health has grown in full. */
  hpDays: 10,
  /** Meters per second while it marches. */
  speed: 0.8,
  /** Distance from the middle at which shots hit it, in meters. */
  radius: 0.8,
  /** Gap it keeps from things in its way, in meters. */
  clearance: 0.45,
  /** Radians either side of straight behind it where shots get through its armor. */
  backArc: 0.9,
  /** Damage from behind, as a multiple. */
  backDamage: 2,
  /** It charges at a target between these distances, in meters. */
  chargeFrom: 3,
  chargeTo: 9,
  /** Seconds it scrapes the ground before a charge, and when its aim is fixed. */
  scrapeSeconds: 0.9,
  lockSeconds: 0.5,
  /** Meters per second and most meters of a charge. */
  chargeSpeed: 8,
  chargeMeters: 9,
  /** Reach of the charge around it, health it takes, and meters it throws a player. */
  chargeRadius: 0.8,
  chargeDamage: 40,
  chargeKnock: 2,
  /** Health a charge takes from a wall it runs into. */
  wallDamage: 60,
  /** Seconds before it may charge again. */
  chargeRest: 4,
  /** Seconds it lies on its back after running into something solid. Belly up, everything does double. */
  flippedSeconds: 3,
  flippedDamage: 2,
  /** Someone within this many meters for `crowdSeconds` gets slammed. */
  slamReach: 1.8,
  crowdSeconds: 1,
  /** Seconds it raises its shell, reach of the ring and the health it takes. */
  raiseSeconds: 0.8,
  slamRadius: 2.2,
  slamDamage: 30,
  /** Seconds its back end is open after a slam. */
  openSeconds: 1.2,
  /** Seconds a stagger-free heavy hit stops it. */
  hurtSeconds: 0.3,
  /** Health a finishing blow takes. */
  finishDamage: 70,
  /** First day it comes. */
  fromDay: 5,
} as const;

export const SPITTER = {
  hp: 40,
  /** Meters per second; backing off is slower than a player walks. */
  speed: 1.4,
  backSpeed: 1.6,
  radius: 0.55,
  clearance: 0.3,
  /** It keeps between these distances from players, in meters. */
  nearest: 6,
  farthest: 8,
  /** Seconds its throat swells before it spits: the weak point. */
  swellSeconds: 0.8,
  /** Seconds after a spit before it spits again. */
  spitRest: 2.6,
  /** Seconds a glob flies. */
  flightSeconds: 0.9,
  /** Share of a walking player's way it allows for. */
  leadShare: 0.9,
  /** Reach of a glob where it lands, and the health it takes. */
  globRadius: 1.1,
  globDamage: 20,
  /** Seconds a puddle stays, and how fast players walk in it, as a share. */
  puddleSeconds: 3,
  puddleSlow: 0.55,
  /** How far it notices players, in meters. */
  sight: 24,
  /** With no player this close, in meters, it spits at turrets. */
  turretSight: 12,
  /** Most meters it spits. */
  spitRange: 10,
  /** Seconds a glob stops a turret. */
  jamSeconds: 4,
  /** Seconds a heavy hit stops it. */
  hurtSeconds: 0.4,
  fromDay: 4,
} as const;

/** Old Ironback: a beetle half again as big. */
export const IRONBACK = {
  hp: 350,
  /** Charges in a row; only the last turns it over. */
  charges: 3,
  /** Seconds it turns between charges. */
  turnSeconds: 0.6,
  /** Seconds it digs in before throwing clods, and how many in a ring. */
  digSeconds: 1.2,
  clods: 5,
  /** Meters out the clods land, reach of each and health each takes. */
  clodMeters: 3.2,
  clodRadius: 0.7,
  clodDamage: 18,
  clodSeconds: 0.8,
  /** Seconds between digs. */
  digRest: 7,
  scale: 1.5,
} as const;

/** The Magpie Queen: a big crow that never lands. */
export const QUEEN = {
  hp: 120,
  /** Crops she marks at once, and dives along in a row. */
  marks: 3,
  /** Crows she calls once at half health. */
  calls: 2,
  /** Seconds she hangs still while calling: the moment to shoot her down. */
  callSeconds: 1.6,
  /** Meters around her that a dive hurts, wider than a crow's. */
  radius: 1,
  /** Meters above the field she skims along her marks, never landing, low enough to hit. */
  skimHeight: 1.2,
} as const;

/** The Magpie Queen steals like this many crows: three marks on each of her two passes, and two crows she calls. */
export const QUEEN_WORTH = QUEEN.marks * 2 + QUEEN.calls;
/** What an elite is worth when it dies. The golden seed waits for phase 4. */
export const ELITE_REWARD = { money: 60 } as const;
/** Every this many nights ends with an elite, Old Ironback first. */
export const ELITE_EVERY = 5;

/**
 * Who goes for what. Each kind weighs every target: weight / (1 + meters / TARGET_FALLOFF), the highest wins.
 * `shot` is added to the player who last shot it, for TARGET_SHOT_SECONDS.
 */
export const TARGETS = {
  greedy: { player: 0, crop: 1, wall: 0, turret: 0, shot: 1.2 },
  bold: { player: 1.6, crop: 0.5, wall: 0, turret: 0, shot: 2 },
  shy: { player: 0, crop: 1, wall: 0, turret: 0, shot: 0 },
  beetle: { player: 0.6, crop: 0, wall: 1, turret: 1.2, shot: 0.3 },
  spitter: { player: 1, crop: 0, wall: 0, turret: 0.5, shot: 0.6 },
  mole: { player: 0, crop: 1, wall: 0.4, turret: 0.6, shot: 0 },
  harvester: { player: 0, crop: 1, wall: 0, turret: 0, shot: 0 },
  bloated: { player: 1, crop: 0, wall: 1, turret: 0, shot: 0 },
} as const;
/** Meters at which a target is worth half as much. */
export const TARGET_FALLOFF = 6;
/** Seconds the one who shot an enemy stays higher on its list. */
export const TARGET_SHOT_SECONDS = 6;
/** A target already chosen by others of the same kind is worth this much less for each of them. */
export const TARGET_SHARED = 0.35;

/** Squads from this day on. */
export const SQUADS_FROM_DAY = 4;
/** Most beetles and spitters on the farm at once. */
export const MOST_BEETLES = 2;
export const MOST_SPITTERS = 4;
/** Squads in each of the four waves: none in the first, one or two in the middle, two or three at the end. */
export const SQUADS_PER_WAVE: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 1],
  [1, 2],
  [2, 3],
];
/** Each squad stands in for this many loose slugs, so a night's size stays bound to its crops. */
export const SQUAD_WORTH = { ram: 5, crossfire: 5, heist: 2, bait: 6, screen: 4, tunnel: 8, snatch: 5 } as const;
// --- Pests with a point (phase 8) ---
/** Health and size, in meters, of the pests of phase 8. A harvester pest with a gold sack is the same body. */
export const MOLE = {
  hp: 50,
  radius: 0.55,
  /** Meters per second under ground, as a mound. */
  speed: 1.5,
  /** Meters from its target's middle at which it comes up: between two rows of soil. */
  beside: 0.7,
  /** Seconds it takes to break through the ground. */
  riseSeconds: 0.4,
  /** Seconds it sits there blinking before it bites: its weak point, and the time to stop it. */
  blinkSeconds: 1.2,
  /** Seconds it chews after the bite, and seconds it takes to go under again. */
  biteSeconds: 0.35,
  diveSeconds: 0.4,
  /** Seconds it lies beside its hole after a bolt or a burst knocked it out, or once a stagger is over. */
  hurtSeconds: 0.8,
  /** Bites before it leaves for good. */
  bites: 3,
  /** Health a bite takes off a wall. A turret stands stopped for SPITTER.jamSeconds instead, as from anything else. */
  wallDamage: 30,
  /** Its next target is at least this many meters off, while there is one, so its mound is seen on the way. */
  nextMeters: 4,
  /** E pushes a mound up within this many meters of the player: standing on it. */
  stompReach: 1.1,
} as const;
export const HARVESTER = {
  hp: 35,
  radius: 0.5,
  /** Meters per second, in and out: quicker than walking, slower than sprinting. With all the land a gold sack crosses in about 12 s. */
  speed: 5,
  /** Seconds it pulls at a crop before it is off with it. */
  takeSeconds: 2,
} as const;
/** The chance that a harvester pest killed before it is gone leaves a golden seed. */
export const GOLDEN_SEED_CHANCE = 0.1;
/** Pieces a gold sack holds, of the material the farm has least of. */
export const SACK_MATERIALS = 2;
/** The bloated slug; its size is a slug's. */
export const BLOATED = {
  hp: 20,
  /** Meters to a player, or to the side of a wall, at which it stops and swells. */
  reach: 1.5,
  /** Seconds it swells before it bursts. */
  swellSeconds: 1.2,
  /** Meters its burst reaches, as its ring shows. */
  radius: 2,
  /** Health its burst takes from a player, from a wall and from any other pest. Shot, it hurts only pests. */
  playerDamage: 25,
  // All of a plain wall: at the plan's 40 a pair that let it come lost nothing by it, and now it does (0.35 crops and 9 health a night).
  wallDamage: 100,
  pestDamage: 25,
} as const;
/**
 * The pests that come by themselves. `worth`: how many loose slugs each stands in for, so a night never grows. `eats`: crops it can
 * cost at most. `perNight`: the most of them on a night, dig nights aside. On its first day each comes alone, as a lesson.
 */
export const LONERS = {
  mole: { fromDay: 9, worth: 3, eats: 3, perNight: 2 },
  // One slug, not the plan's two: it hurts nobody and costs one crop, so with two a night with it was gentler than one without.
  harvester: { fromDay: 18, worth: 1, eats: 1, perNight: 2 },
  loaded: { fromDay: 26, worth: 1, eats: 0, perNight: 1 },
  // One, not the plan's two, for the same reason: its burst serves the pair as often as it hurts them. From round 30, with two kinds a
  // night, the average pair went down on 18% of nights with two and on 22% with one (dig nights aside), and on 28% before phase 8.
  bloated: { fromDay: 28, worth: 1, eats: 0, perNight: 3 },
} as const;
/** The share of nights with a gold sack, once a harvester pest was beaten. */
export const LOADED_SHARE = 1 / 3;
/** The share of nights without a gold sack that bring none of them, so the same one does not come night after night. */
export const QUIET_SHARE = 1 / 3;
/** One kind of them a night, and two from this day on. */
export const TWO_LONERS_FROM_DAY = 30;
/** Most moles on the farm at once, like beetles. */
export const MOST_MOLES = 2;
/**
 * A dig night can come from this day, once a mole was beaten: this share of it is moles, counted in slugs, and the rest slugs. `bold`: the
 * share of all its slugs drawn to hunt the players. The moles stand in for shy ones first, so seven in ten of the slugs that come hunt. With
 * it an average pair went down on 27% of them and lost 74 health, as on the other nights of rounds 22 to 27 (27%, 78); with none, 0% and 1.
 */
export const DIG_NIGHT = { fromDay: 22, moles: 0.5, bold: 0.4 } as const;
/** What nights bring and the book shows: all of it. A test or a measurement plans a night without some of them by passing another list. */
export const COMES: Readonly<Record<keyof typeof LONERS | "dig", boolean>> = {
  mole: true,
  dig: true,
  harvester: true,
  loaded: true,
  bloated: true,
};

/** Seconds the harvester pests of a snatch stand in the trees while its slugs crawl ahead. */
export const SNATCH_LATE = 8;
/** Seconds the pack of a bait comes after its beetle. */
export const BAIT_LATE = 4;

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
/** A hunt night brings this many times the usual slugs: every one of them leaps, from two sides. */
export const HUNT_COUNT = 0.75;
/** A raid night: this many times the usual crows, still within the night's total. */
export const RAID_CROWS = 2;
/** A swarm night: small slugs that fall to two seeds, crawl this much faster and come this many times as many. */
export const SWARM = { hp: 10, speed: 1.8, count: 1.6 } as const;
/** However many a night's kind brings, never more enemies than this for each crop, so an undefended night cannot ruin the farm. */
export const NIGHT_MOST_PER_CROP = 2 / 3;
/** From this day until `untilDay`, where a night stops growing, the last wave sends `perDay` more of its slugs at the players each day, bold, so danger rises without longer nights. */
export const FINAL_BOLD = { fromDay: 5, perDay: 2, untilDay: 17 } as const;
/** Over the same days the bold share of TEMPERS grows by this much a day, so more of every wave hunts the players. */
export const BOLD_RISE = { fromDay: 5, perDay: 0.05, untilDay: 17 } as const;
/** A pincer night: slugs through its second way in start this many seconds of crawling further out, and go for the crops. */
export const PINCER_LATE = 6;
/** A pincer night brings this many times the usual slugs, since a pair must split or turn to meet them. */
export const PINCER_COUNT = 0.8;
/** A siege night: its slugs have this much of the usual health. */
export const SIEGE_HP = 1.1;
/** Meters between slugs that come in through the same way together. */
export const SLUG_SPACING = 0.9;
/** Extra crops lost when both players are down, but never more than half of what is left. */
export const BOTH_DOWN_CROPS_LOST = 3;
/** Seconds the night waits once the last player falls, with every pest standing down, so they can read what got them. Under QUIET_LIMIT_MS.running. */
export const LAST_FALL_SECONDS = 2;

// --- The book (phase 5) ---
/** What a night's stars ask. Field: this share of the crops standing at nightfall may be lost, rounded down. Craft: this share of the players' own kills by boot or weak point. */
export const STARS = { fieldLost: 0.1, craftShare: 1 / 3 } as const;
/** What a night's stars pay at dawn: from `findFrom` stars one more find, from `materialFrom` also this many of one material. Never money. */
export const STAR_PAY = { findFrom: 2, materialFrom: 3, materials: 1 } as const;
/** A best that is a run (full orders, Field stars or three stars in a row) is announced in the morning only from a run this long. */
export const BEST_NEWS = { runFrom: 3 } as const;
/** A pest's page in the book is finished at this many beaten, and this many of them with skill. */
export const BOOK_PAGE = { beaten: 25, skilled: 1 } as const;
/** The unlock table's pace: no `quietDays` farm days in a row without something new up to `lastDay`, and at most `floodMost` new things in any `floodDays`, counted for rows of `floodFromPhase` and later. */
// The last day is the round the bloated slug first comes, the latest thing the table lists.
export const UNLOCK_PACE = { quietDays: 6, floodDays: 3, floodMost: 2, lastDay: 28, floodFromPhase: 5 } as const;

// --- Skills (phase 16) ---
/**
 * The skill tree: docs/SKILLS.md, sections 2 to 5. The keys of `ranks` and `knacks` stay in saves for good, and the `skills`
 * message counts them in this order, so a new one goes last.
 */
export const SKILLS = {
  /** Most steps of a rank, and points that one step and one knack cost. */
  steps: 4,
  cost: { step: 1, knack: 2 },
  /** Plain numbers that grow. `step`: what each step adds or takes off, in the unit its line names. */
  ranks: {
    /** More stamina, on top of STAMINA.max. */
    wind: { branch: "agility", step: 5 },
    /** Meters a dodge goes farther. */
    spring: { branch: "agility", step: 0.15 },
    /** Stamina less that a second of sprinting costs at night, off STAMINA.sprint. */
    stride: { branch: "agility", step: 1.5 },
    /** More health, on top of PLAYER_MAX_HP. With a Tank's no more than two lunges take, or whoever has it hardly ever goes down: see e2e/play/band.test.ts. */
    grit: { branch: "strength", step: 2 },
    /** Share of poise more that this player's shots take. */
    heavyHand: { branch: "strength", step: 0.08 },
    /** More stamina from a finishing blow, on top of FINISH.stamina. */
    secondWind: { branch: "strength", step: 3 },
    /** Whole ticks each crafted weapon waits less between shots, by steps taken from none to four. Never part of a tick: the server fires only on whole ones. */
    quickHands: { branch: "aim", ticks: { crossbow: [0, 1, 1, 1, 1], mortar: [0, 0, 1, 1, 2], blunderbuss: [0, 0, 0, 1, 2] } },
    /** Seconds longer that the doubled shot after a perfect dodge keeps, on top of PERFECT.seconds. */
    steady: { branch: "aim", step: 0.5 },
    /** Added to WEAK_DAMAGE. */
    keenEye: { branch: "aim", step: 0.1 },
    /** Seconds less that chopping takes, off CHOP_SECONDS. */
    sharpKnife: { branch: "craft", step: 0.25 },
    /** Meters farther that planting, watering and picking reach, on top of TILE_REACH. */
    longArm: { branch: "craft", step: 0.15 },
    /** More health from one mend of a wall, on top of WALL.repairHp. */
    mender: { branch: "craft", step: 2 },
  },
  /** What a player can newly do. `opens`: points the seat must have spent in the branch before it. */
  knacks: {
    /** Fires the Seed Shooter while sprinting. */
    runAndGun: { branch: "agility", opens: 3 },
    /** Dodges over the farm's own pumpkin and shell walls. */
    vault: { branch: "agility", opens: 7 },
    /** The doubled shot of a perfect dodge can pay for one dodge instead. */
    flow: { branch: "agility", opens: 11 },
    /** A dodge past a stunned pest, within FINISH.reach, kicks it on the way. */
    sweep: { branch: "agility", opens: 15 },
    /** Seconds to get a partner up, and seconds nothing can hurt them after. */
    lendAHand: { branch: "strength", opens: 3, seconds: 1.4, safeSeconds: 1 },
    /** No HEAVY_WALK. */
    strongBack: { branch: "strength", opens: 7 },
    /** Meters and poise of the shove a sprinting player gives a slug or a spitter, and seconds between two. */
    shoulder: { branch: "strength", opens: 11, push: 1.5, poise: 6, everySeconds: 1 },
    /** Health left, once a night, by the hit that would put this player down. The last to open, because in both seats it halves the nights on which someone goes down. */
    lastStand: { branch: "strength", opens: 15, hp: 1 },
    /** The weapon in hand is ready at the end of a dodge. */
    tumbleLoad: { branch: "aim", opens: 3 },
    /** Seconds a weak-point hit marks a pest, and what the partner's hits then do, as a share. */
    spotter: { branch: "aim", opens: 7, seconds: 4, share: 1.2 },
    /** The doubled shot after a perfect dodge goes through armor. */
    sharpShot: { branch: "aim", opens: 11 },
    /** Meters within which a shot that kills flies on to the nearest pest, and its share of the damage there. */
    followThrough: { branch: "aim", opens: 15, reach: 3, share: 0.5 },
    /** Ripe crops of a kind side by side that are picked at once. */
    shortRows: { branch: "craft", opens: 3, crops: 2 },
    /** Tiles in a line that one pour wets. */
    longPour: { branch: "craft", opens: 7, tiles: 3 },
    /** Lays glue traps at night. */
    trapper: { branch: "craft", opens: 11 },
    /** Tiles this player waters that grow a whole day at once, each morning. */
    greenThumb: { branch: "craft", opens: 15, tiles: 1 },
  },
  /** Points in a branch that make a farmer lean that way, and devoted to it, which takes the leaning's place; points in each of two branches that make a hybrid. */
  leanAt: 8,
  devotedAt: 14,
  hybridAt: 8,
  /** How much wider each point of health over the usual draws a farmer, and how much taller each point in agility. For the picture only. */
  wider: 0.03,
  taller: 0.0075,
  /** Every weapon by its weight, for the builds. A new weapon is one more row. */
  weight: { shooter: "light", wobbler: "light", crossbow: "light", mortar: "heavy", blunderbuss: "heavy" },
  /** Meters from the shooter beyond which a pest is far, and within which it is near. */
  far: 6,
  near: 3,
  /**
   * What leaning to a branch, and being devoted to it, give and cost. `damage` and its kin are shares added together, not
   * multiplied, before weapon level, weak point and stagger count as ever; `damage` alone is for every weapon. `dodge` is meters.
   * The others are shares of the usual that multiply: `thrown` by hits and recoil, `wallHp` of walls this player places, `ammo` from
   * their harvest, `kickStamina` of a finishing blow, `regain` of stamina, `cookSpeed` of their pots.
   */
  leanings: {
    /** Light-footed. */
    agility: { lightDamage: 0.1, thrown: 1.25 },
    /** Sturdy. */
    strength: { heavyDamage: 0.1, thrown: 0.75, dodge: -0.3 },
    /** Sharp. */
    aim: { farDamage: 0.1, nearDamage: -0.1 },
    /** Handy. */
    craft: { wallHp: 1.15, ammo: 1.25, damage: -0.05 },
  },
  devotions: {
    /** Dancer. */
    agility: { lightDamage: 0.2, thrown: 1.5, kickStamina: 2 },
    /** Tank. `hp`: health more. */
    strength: { heavyDamage: 0.2, thrown: 0.5, hp: 2, dodge: -0.6, regain: 0.85 },
    /** Marksman. `staggeredDamage` stands in for POISE.staggeredDamage. */
    aim: { farDamage: 0.2, nearDamage: -0.2, staggeredDamage: 1.75 },
    /** Homesteader. */
    craft: { wallHp: 1.3, ammo: 1.5, cookSpeed: 1.15, damage: -0.1 },
  },
  hybrids: {
    /** Meters a kicked pest is thrown, meters around where it comes down that it lands on (two slugs side by side), and poise that every pest there loses. */
    brawler: { branches: ["agility", "strength"], push: 2, reach: 1.1, poise: 6 },
    /** Seconds after a dodge within which the first shot does this share more. Its own factor, not added to the builds' damage. */
    skirmisher: { branches: ["agility", "aim"], seconds: 1, damage: 0.25 },
    /** Stands in for WALL.repairSeconds. */
    runner: { branches: ["agility", "craft"], repairSeconds: 0.35 },
    /** Ticks a heavy weapon waits less between shots, on top of Quick hands. */
    gunner: { branches: ["strength", "aim"], ticks: 1 },
    /** Health more of walls this player places, after `wallHp`. A damaged wall can be picked up and set down again as it is. */
    mason: { branches: ["strength", "craft"], wallHp: 25 },
    /** Uses more of glue traps this player lays, and the share more that their shots do to a slowed pest, added to the builds' damage. */
    snare: { branches: ["aim", "craft"], uses: 2, slowedDamage: 0.15 },
  },
} as const;
/**
 * Where skill points come from, counted from the book: one a night for the first `fullNights`, then one every `lateNights` nights;
 * one a three-star night; one for a first of these kinds.
 */
export const SKILL_POINTS = { fullNights: 20, lateNights: 2, firsts: ["beaten", "elite", "held", "stage"] } as const;
/** Money each point taken back costs: `base` and `perRound` for every round, but never more than `most`. */
export const RESPEC = { base: 5, perRound: 1, most: 30 } as const;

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
/** Messages per second before a connection is cut off. The fastest clicking while turning sends 30; walking, dodging and a connection that bunches messages up need the rest. */
export const MAX_MESSAGES_PER_SECOND = 60;
/** Longest client message the server will parse, in characters. */
export const MAX_MESSAGE_LENGTH = 256;
