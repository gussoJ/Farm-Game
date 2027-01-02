import { type Book, NEW_BOOK } from "./book";
import { orderFor } from "./economy";
import { placeFinds } from "./finds";
import { DEFAULT_LOOKS, type Look, type RareId } from "./looks";
import { type Body, bodyIn, type DamageShares, EMPTY_TREE, type Tree, USUAL_BODY } from "./skills";
import type { TurretMake } from "./turrets";
import { type EntranceId, zoneOfTile } from "./world";
import {
  CAN_USES,
  CROPS,
  BARN,
  GLUE_TRAP,
  SHELL_WALL,
  WALL,
  type BLUEPRINTS,
  type DEFENSES,
  type DISHES,
  type GEAR,
  type LAND,
  type LONERS,
  type PLAYER_SLOTS,
  KITCHEN,
  SPAWN_X,
  SPAWN_Z,
  START_AMMO,
  START_CARROTS,
  START_MONEY,
  START_PLANTED,
  START_SEEDS,
  START_TOMATO_SEEDS,
  SOIL,
  type TECH,
  TILE_COUNT,
} from "./tuning";

export type Slot = (typeof PLAYER_SLOTS)[number];
export type Axis = -1 | 0 | 1;
export type CropId = keyof typeof CROPS;
export type DishId = keyof typeof DISHES;
export type CropCounts = Readonly<Record<CropId, number>>;
/** Plants that defend instead of feeding anyone. */
export type DefenseId = keyof typeof DEFENSES;
/** Anything the shop sells seeds of. */
export type SeedId = CropId | DefenseId;
export type SeedCounts = Readonly<Record<SeedId, number>>;
/** What the seeds tool (key 1) puts on a tile: a seed, or compost. */
export type Sowable = SeedId | "compost";
export type Quality = "normal" | "good" | "golden";
/** A rare ripening: two crops, four times the tops, or golden whatever its points. */
export type Surprise = "twin" | "giant" | "golden";
/** How many of a crop in store are better than normal. Normal ones are the rest of `crops`. */
export interface Fine {
  readonly good: number;
  readonly golden: number;
}
export type FineCounts = Readonly<Record<CropId, Fine>>;
export type DishCounts = Readonly<Record<DishId, number>>;
export type Phase = "morning" | "day" | "dusk" | "night";
/** Weapons a farm must craft before anyone can use them. */
export type CraftedWeapon = "crossbow" | "mortar" | "blunderbuss";
export type Weapon = "shooter" | CraftedWeapon | "wobbler";
/** A seat's level of each weapon it can own, 0 for none. The Pink Wobbler only drops from pests: left out means never found. */
export type WeaponLevels = Readonly<Record<CraftedWeapon, number>> & { readonly wobbler?: number };
/** What can be made at the workbench. */
export type Recipe = CraftedWeapon | "wall";
export type TechId = keyof typeof TECH;
/** Things that stand on a square of the farm. The last three stand as a turret with a make, as a shell wall stands as a wall. */
export type Buildable = "wall" | "turret" | "sprinkler" | "glueTrap" | "shellWall" | "mortarTurret" | "boltThrower" | "crowRattle";
/** Built from materials at the workbench and kept in stock until placed. */
export type Gadget = "glueTrap" | "shellWall";

// --- Phase 4 ---
export type LandId = keyof typeof LAND;
/** What enemies leave when finished with the boot or hit at a weak point. */
export type Material = "slime" | "feathers" | "shell";
export type BlueprintId = keyof typeof BLUEPRINTS;
/** What can hold one blueprint. */
export type Holder = (typeof BLUEPRINTS)[BlueprintId]["holder"];
/** The weapons, whose blueprints each seat buys and fits for itself. */
export type WeaponHolder = Extract<Holder, CraftedWeapon | "shooter">;
/** What stands on the farm, whose blueprints are shared. */
export type FarmHolder = Exclude<Holder, WeaponHolder>;
export type GearId = keyof typeof GEAR;
export type GearSlot = (typeof GEAR)[GearId]["slot"];
export type Wish = "fine" | "early" | "feast";
export type Gift = { readonly kind: "blueprint"; readonly blueprint: BlueprintId } | { readonly kind: "seeds"; readonly seed: DefenseId; readonly count: number };
/** Offered each morning beside the regular order. */
export interface Special {
  readonly customer: string;
  readonly wish: Wish;
  /** The order not being taken: the special's own until the players take it, then the regular one, so they can switch back. */
  readonly order: DishCounts;
  readonly gift: Gift;
  /** The wish cannot come true any more: a dish of plain crops went in the crate, or noon passed before the order was full. */
  readonly spoiled: boolean;
}
/** A player holding E over an overgrown tile. */
export interface Clearing {
  readonly slot: Slot;
  readonly tile: number;
  readonly seconds: number;
}
/** What one player wears. */
export interface Worn {
  readonly boots: GearId | null;
  readonly belt: GearId | null;
}
/** What one seat bought for itself: blueprints for its weapons, the one each weapon holds, and gear bought and worn. */
export interface Outfit {
  readonly blueprints: readonly BlueprintId[];
  readonly fitted: Readonly<Record<WeaponHolder, BlueprintId | null>>;
  readonly gear: readonly GearId[];
  readonly worn: Worn;
}
/** What a player holds. A buildable means they are choosing where to put it. */
export type Tool = "seeds" | "can" | Weapon | Buildable;

export interface Point {
  readonly x: number;
  readonly z: number;
}

/** Which way a player is trying to walk. +x is right, +z is toward the camera. */
export interface MoveInput {
  readonly x: Axis;
  readonly z: Axis;
}

/** A move or dodge waiting for its moment: the end of a dodge, or `after`. */
export interface QueuedMove extends MoveInput {
  readonly seq: number;
  readonly roll: boolean;
  readonly sprint: boolean;
  /** Ticks into the move before it at which this one began on the client, so both sides start it at the same moment. */
  readonly after?: number;
  /** A spring stock's throw, back along `x` and `z`, instead of a dodge. */
  readonly thrown?: boolean;
}

export interface Tile {
  readonly crop: CropId | null;
  /** Watered days so far, for the crop or the defensive plant. Compost adds half a day. */
  readonly grown: number;
  readonly watered: boolean;
  /** From 0 (tired) to SOIL.most (rich). Decides quality, nothing else. */
  readonly soil: number;
  /** The crop last harvested here. Harvesting the same one again tires the soil. */
  readonly last: CropId | null;
  /** Grown from a golden seed: it ripens golden, whatever its points. Left out: from a plain one. */
  readonly golden?: boolean;
  /** The crop here went a night without water, so it misses the watering point. */
  readonly dry: boolean;
  /** Set when the crop ripens. Each day it is left after that costs one step. */
  readonly quality: Quality | null;
  /** Set when the crop ripens, rarely. */
  readonly surprise: Surprise | null;
  /** Compost went on today. Once per tile and day. */
  readonly composted: boolean;
  /** A defensive plant. A tile has a crop or a defensive plant, never both. */
  readonly guard: Guard | null;
  /** East field ground that must be cleared with E before anything grows there. */
  readonly overgrown: boolean;
}

/** A defensive plant on a tile, or a thornbush on open ground. */
export interface Guard {
  readonly kind: DefenseId;
  /** Pricks or bursts left. */
  readonly uses: number;
}

/** A thornbush on a square of open ground. It grows without water. */
export interface Thorn {
  readonly id: number;
  readonly square: number;
  /** Days grown so far. */
  readonly grown: number;
  readonly uses: number;
}

export type FindKind = "branch" | "mushrooms" | "crate";
/** What a dying pest may leave, rarely. Nobody presses E for it: whoever walks over it has it. See rare.ts. */
export type DropKind = "wobbler" | "ribbonCrate";

/** Something lying on the farm: today's finds by day, what pests dropped by night. A lost crate holds seeds of `crop`. */
export interface Find extends Point {
  readonly id: number;
  readonly kind: FindKind | DropKind;
  readonly crop: CropId;
  /** A mushroom somebody threw, and the phase's `secondsLeft` when it comes down. Left out: it grew, fell or was lost here. See mushrooms.ts. */
  readonly lands?: number;
  /** Who threw it. Left out: nobody, or it was thrown before this was kept. */
  readonly by?: Slot;
}

/** A player holding E over the field, picking one ripe crop after another. */
export interface Picker {
  readonly slot: Slot;
  readonly holding: boolean;
  /** Seconds until the next pick. */
  readonly wait: number;
  /** Picks in the current streak, and seconds since the last one. */
  readonly streak: number;
  readonly since: number;
  /** A ripe tile pressed on during the wait, picked when it is over, even if E was let go by then. */
  readonly queued: number | null;
}

/** A place that hurts during one tick. `angle` is the way it knocks a player. */
export interface Hazard extends Point {
  readonly radius: number;
  readonly damage: number;
  /** The enemy whose attack this is. */
  readonly by: number;
  readonly angle: number;
  /** Meters it throws a player. Left out: HIT.knock. */
  readonly throws?: number;
  /** A ring that throws players away from its middle rather than along `angle`. */
  readonly outward?: boolean;
  /** Throws players to whichever side of `angle` they stand on, out of the way of what is coming. */
  readonly aside?: boolean;
}

/** A wound left on an enemy by `by` (null: a turret). It lasts while `farm.secondsLeft` is above `until`: a fixed end, so it is sent once. */
export interface Wound {
  readonly by: Slot | null;
  readonly until: number;
}

/** What a barbed bolt, a marker seed, a watchman turret or a sticky shell leaves on an enemy. Left out: never. */
export interface Afflicted {
  /** It loses health once a second; what it loses is a hit by `by`. */
  readonly bleeding?: Wound;
  /** Hits by anyone but `by` do more. */
  readonly marked?: Wound;
  /** A sticky shell by `by` clings to it and bursts at `until`. */
  readonly sticky?: Wound;
  /** The weapon a player hit it with last. Another one while `farm.secondsLeft` is still at `until` or above is crossfire. */
  readonly hitWith?: { readonly weapon: Weapon; readonly until: number };
}

/** What a slug is doing. Every act lasts a known time, so the client can count `since` itself. */
export type SlugAct = "crawl" | "eat" | "windup" | "lunge" | "recover" | "hurt" | "retreat" | "leave";
/** Greedy slugs go for crops, bold ones for players, shy ones back off when hurt. */
export type Temper = "greedy" | "bold" | "shy";

export interface Slug extends Point, Afflicted {
  readonly id: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly act: SlugAct;
  /** Seconds since this act began. Below 0 at first for a thrown thief, so its "hurt" lasts as long as its daze. */
  readonly since: number;
  /** Which way it faces, or lunges. */
  readonly angle: number;
  readonly temper: Temper;
  /** The crop it goes for first. */
  readonly likes: CropId;
  /** Seconds of its meal eaten so far. A turret's hit only pauses it; a player's hit while it eats starts it over. */
  readonly meal: number;
  /** The player it has turned on, or null if it is after crops. */
  readonly foe: Slot | null;
  /** Has eaten its one crop and is on its way off the farm. */
  readonly full: boolean;
  /** Seconds left of being slowed by a mortar. */
  readonly slowed: number;
  /** What it can still take before it staggers. Left out means full, see POISE in tuning.ts. */
  readonly poise?: number;
  /** Seconds left of being staggered: it stands still and takes more damage, and a finishing blow kills it. */
  readonly staggered?: number;
  /** Seconds since it was last hit. Its poise comes back after POISE.back. */
  readonly sinceHit?: number;
  /** While `farm.secondsLeft` is above this, `foe` is the one who shot it. Left out: never shot. */
  readonly foeUntil?: number;
  /** This windup or leap is a bold slug's second try after a miss: quicker, and no third. */
  readonly again?: boolean;
  /** Swollen: it bursts by a wall or a player instead of eating. Left out: an ordinary one. See bloated.ts. */
  readonly bloated?: boolean;
  /** A day-one slug, teaching the short lunge before bold slugs leap. */
  readonly lunges?: boolean;
}

/** What a crow is doing. */
export type CrowAct = "arrive" | "circle" | "mark" | "dive" | "peck" | "carry" | "flee" | "leave" | "call";

export interface Crow extends Point, Afflicted {
  readonly id: number;
  readonly hp: number;
  /** Meters above the ground. */
  readonly height: number;
  readonly act: CrowAct;
  /** Seconds since this act began. */
  readonly since: number;
  /** Which way it flies. */
  readonly angle: number;
  /** The tile it has picked, from "mark" on. */
  readonly target: number | null;
  /** The tile it went for last, kept when it is scared off or loses its crop, so it and the other crows choose another. Left out means none yet. */
  readonly last?: number;
  /** What it stole. Shot down, it drops this and the players get it. */
  readonly loot: CropId | null;
  /** Times it was scared off before it could steal. */
  readonly scares: number;
  /** Has stolen, or given up, and is on its way off the farm. */
  readonly full: boolean;
  /** Seconds left of being slowed by a mortar. */
  readonly slowed: number;
  /** What it can still take before it staggers. Left out means full, see POISE in tuning.ts. */
  readonly poise?: number;
  /** Seconds left of being staggered: it stands still and takes more damage, and a finishing blow kills it. */
  readonly staggered?: number;
  /** Seconds since it was last hit. Its poise comes back after POISE.back. */
  readonly sinceHit?: number;
  /** The Magpie Queen: never lands, marks three crops at once and calls for help. */
  readonly queen?: boolean;
  /** The queen's marked tiles, dived at in this order. */
  readonly marks?: readonly number[];
  /** The queen has called her two crows. */
  readonly called?: boolean;
  /** The queen came round for her second pass. */
  readonly again?: boolean;
}

/** What a beetle is doing. Staggered is not an act: see `staggered`. */
export type BeetleAct = "march" | "scrape" | "charge" | "flipped" | "raise" | "slam" | "open" | "hurt" | "dig";

/** The heavy one. Armored but in the back, charges, and slams whoever crowds it. */
export interface Beetle extends Point, Afflicted {
  readonly id: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly act: BeetleAct;
  readonly since: number;
  /** Which way it faces, or charges. */
  readonly angle: number;
  readonly slowed: number;
  readonly poise?: number;
  readonly staggered?: number;
  readonly sinceHit?: number;
  /** Old Ironback. */
  readonly elite: boolean;
  /** Charges made in a row. Old Ironback turns over only on its last. */
  readonly charges: number;
  /** Seconds someone has stood within slam reach. */
  readonly crowded: number;
  readonly foe: Slot | null;
  /** See Slug.foeUntil. */
  readonly foeUntil?: number;
}

/** What a spitter is doing. */
export type SpitterAct = "creep" | "back" | "swell" | "spit" | "hurt";

/** The one that keeps you moving: stays away and spits where you will be. */
export interface Spitter extends Point, Afflicted {
  readonly id: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly act: SpitterAct;
  readonly since: number;
  readonly angle: number;
  readonly slowed: number;
  readonly poise?: number;
  readonly staggered?: number;
  readonly sinceHit?: number;
  readonly foe: Slot | null;
  /** See Slug.foeUntil. */
  readonly foeUntil?: number;
}

/** What a mole is doing. Under ground, in "tunnel" and "dive", it is a mound that nothing but a burst or a stomp reaches. */
export type MoleAct = "tunnel" | "rise" | "blink" | "bite" | "dive" | "hurt";

/** What a mole digs for: the crop on a tile, or a wall or turret by its id. */
export type MoleGoal = { readonly tile: number } | { readonly structure: number };

/** The one that comes up inside the fence. See moles.ts. */
export interface Mole extends Point, Afflicted {
  readonly id: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly act: MoleAct;
  readonly since: number;
  readonly angle: number;
  readonly slowed: number;
  readonly poise?: number;
  readonly staggered?: number;
  readonly sinceHit?: number;
  /** Bites taken. It leaves after the last. */
  readonly bites: number;
  /** Picked once and kept until it is bitten or gone. Null: about to pick. */
  readonly goal: MoleGoal | null;
}

/** What a harvester pest is doing. */
export type HarvesterAct = "run" | "take" | "carry" | "hurt";

/** The thief on foot: takes the crop worth most and runs for the nearest way out. See harvesters.ts. */
export interface Harvester extends Point, Afflicted {
  readonly id: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly act: HarvesterAct;
  readonly since: number;
  readonly angle: number;
  readonly slowed: number;
  readonly poise?: number;
  readonly staggered?: number;
  readonly sinceHit?: number;
  /** The crop it carries off. Killed first, it drops this. */
  readonly loot: CropId | null;
  /** Came with a gold sack: it takes no crop and only crosses the farm. Left out: it did not. */
  readonly loaded?: boolean;
  /** The way it makes for with its sack, across the farm. */
  readonly to?: EntranceId;
}

/** Something thrown in an arc: a spitter's glob, or a clod from Old Ironback. It hurts where it lands. */
export interface Lob {
  readonly id: number;
  readonly kind: "glob" | "clod";
  readonly from: Point;
  readonly to: Point;
  /** Seconds since it was thrown. */
  readonly since: number;
  /** Seconds it flies in all. */
  readonly seconds: number;
  /** Who threw it. */
  readonly by: number;
}

/** The ways into the farm through the fence. */
export type { EntranceId };

/** Kinds of enemy, for the tables of poise, weak points and targets. */
export type EnemyKind = "slug" | "crow" | "beetle" | "spitter" | "mole" | "harvester";
/** Pests that are another kind with a flag: a harvester pest with a gold sack, and a slug that bursts. They are met, named and first beaten apart. */
export type FlaggedKind = Extract<LonerId, "loaded" | "bloated">;
/** The pests of phase 8, which come by themselves and are planned one by one. See loners.ts. */
export type LonerId = keyof typeof LONERS;
/** Where a hit landed: on a weak point, on armor, or anywhere else. */
export type Spot = "weak" | "armor" | "plain";

/** A patch on the ground that slows what walks through it: a mortar's pulp slows enemies, a spitter's puddle players. */
export interface Patch extends Point {
  readonly id: number;
  readonly kind: "pulp" | "spit";
  readonly radius: number;
  /** Seconds it lasts in all. */
  readonly seconds: number;
  /** The night's `secondsLeft` when it is dry. Fixed, so a patch is sent once and not every tick. */
  readonly dries: number;
}

/** What sort of attack a night is. */
export type NightKind = "swarm" | "pincer" | "raid" | "hunt" | "siege" | "dig";

/** Small groups with a point, from day 4 on. See docs/PHASE2.md section 6. */
export type SquadKind = "ram" | "crossfire" | "heist" | "bait" | "screen" | "tunnel" | "snatch";

export interface Squad {
  readonly kind: SquadKind;
  readonly from: EntranceId;
  readonly slugs: readonly Temper[];
  readonly beetles: number;
  readonly spitters: number;
  readonly crows: number;
  /** Pests of phase 8 in it. Left out: none. */
  readonly loners?: readonly LonerId[];
  /** Seconds it comes after the rest of its wave: it starts that much further out. */
  readonly late: number;
}

/** The two bosses, every fifth night. */
export type EliteId = "ironback" | "queen";

/** A group of enemies that comes in together. */
export interface Wave {
  readonly from: readonly EntranceId[];
  readonly slugs: readonly Temper[];
  readonly crows: number;
  /** Seconds after the last wave began, at the latest. */
  readonly after: number;
  /** Squads on top of the loose slugs and crows. Left out: none. */
  readonly squads?: readonly Squad[];
  /** Pests of phase 8 that come by themselves with this wave. Left out: none. */
  readonly loners?: readonly LonerId[];
  /** The way in its harvester pests have to themselves, a snatch's too. Left out: none come, or every way in is used, and they come with the slugs. */
  readonly aside?: EntranceId;
  /** The night's elite comes with this wave. */
  readonly elite?: EliteId;
  /** The farm is too small to feed the queen twice, so she makes one pass only. */
  readonly onePass?: boolean;
}

/** The plan for a night, made at dusk. The same for both players, and saved. */
export interface Night {
  readonly kind: NightKind;
  /** The elite that ends this night, if it is a fifth one. */
  readonly elite?: EliteId;
  readonly waves: readonly Wave[];
  /** Index of the next wave to come. Equal to the number of waves once all have come. */
  readonly next: number;
  /** Seconds until the next wave comes. */
  readonly countdown: number;
}

/** Something built on a square. */
export interface Structure {
  readonly id: number;
  readonly kind: Buildable;
  /** See `squareCenter` in field.ts. */
  readonly square: number;
  /** Only walls can be damaged. */
  readonly hp: number;
  /** Seconds until a turret can shoot again. */
  readonly cooldown: number;
  /** A shell wall: a wall in every way, with more health. Left out means an ordinary one. */
  readonly shell?: boolean;
  /** Most health of a wall, or most uses of a glue trap, that the build of whoever set it down made better. Left out means a plain one. */
  readonly most?: number;
  /** What a turret is made to do: a turret in every way, with a job of its own. Left out means a scarecrow turret. */
  readonly make?: Exclude<TurretMake, "scarecrow">;
}

/** A damaged wall that a Mason picked up. It waits in stock, and is set down again no better than it was. */
export interface Chipped {
  readonly item: "wall" | "shellWall";
  readonly hp: number;
}

/** Most health of a wall: a shell wall has more, and so has one set down by someone built for it. A glue trap counts its uses as health. */
export function fullHp({ kind, shell, most }: Pick<Structure, "kind" | "shell" | "most">): number {
  if (most !== undefined) return most;
  if (kind === "glueTrap") return GLUE_TRAP.uses;
  return kind === "wall" ? (shell ? SHELL_WALL.hp : WALL.hp) : 0;
}

/** A dish in a player's hands, either chopped or cooked. */
export interface Carried {
  readonly dish: DishId;
  readonly cooked: boolean;
  /** Extra share of the price, from the quality of its crops. Missing means none. */
  readonly bonus?: number;
}

/** A dish on a stove, and how long it has been there. */
export interface Pot {
  readonly dish: DishId;
  readonly seconds: number;
  readonly bonus?: number;
  /** Dishes in it: two in a big pot. Left out means one. */
  readonly servings?: number;
  /** A big pot's second dish's bonus, from its own crops. `bonus` is the first's. */
  readonly nextBonus?: number;
  /** How fast it cooks, as a share of the usual, by the build of whoever put it on. Left out means as usual. */
  readonly speed?: number;
}

/** What happened since the day began. Shown in the morning. */
export interface Report {
  readonly harvested: number;
  readonly eaten: number;
  /** Extra crops lost because both players went down. */
  readonly trampled: number;
  readonly burnt: number;
  /** Paid for dishes, without the tip. */
  readonly earned: number;
  readonly tips: number;
  /** Null until the day's order is settled. */
  readonly orderMet: boolean | null;
  /** The streak ended in a raise. */
  readonly raised: boolean;
  /** Seconds into the day when the van came early for a full order, in farms saved before it stopped doing so. Null: its usual time. */
  readonly vanComes: number | null;
  /** Seconds into the day when the van took the order and drove off. Null until then. */
  readonly vanLeaves: number | null;
  /** The seats that have used their Green thumb today. Left out: none, as in every save from before it. */
  readonly greenThumbs?: readonly Slot[];
}

/** Everything that is saved. */
export interface Farm {
  readonly version: 10;
  readonly day: number;
  readonly phase: Phase;
  /** Seconds left in this phase. Morning has no timer, so it stays 0. */
  readonly secondsLeft: number;
  readonly money: number;
  /** How often the base pay was raised. Never goes down. */
  readonly raises: number;
  /** Full orders in a row since the last raise. */
  readonly streak: number;
  readonly seeds: SeedCounts;
  /** Golden seeds of each crop, beside the plain ones: found, never bought, and planted first. */
  readonly goldenSeeds: CropCounts;
  /** All crops in store, whatever their quality. */
  readonly crops: CropCounts;
  /** Of `crops`, how many are good or golden. */
  readonly fine: FineCounts;
  /** Baskets of compost ready to go on tiles. */
  readonly compost: number;
  /** Fallen branches picked up. Each mends a wall fully, without seeds. */
  readonly branches: number;
  /** The first seat's own ammunition: carrot tops, tomato vines and pumpkin seeds. Any of them works in the Seed Shooter. */
  readonly byproducts: CropCounts;
  /** Today's order. */
  readonly order: DishCounts;
  /** Dishes handed over today, before or after the van came. */
  readonly crate: DishCounts;
  /** Money still owed for the quality of dishes put in the crate before the van came. Paid as it arrives. */
  readonly crateBonus: number;
  readonly stoves: readonly (Pot | null)[];
  readonly tiles: readonly Tile[];
  /** The first seat's own level of each weapon it made or found. 0 means none yet. */
  readonly weapons: WeaponLevels;
  /** The rare things to wear that the first seat found, for that seat alone. Left out means none yet. */
  readonly found?: readonly RareId[];
  /** Mushrooms the first seat carries, from 0 to MUSHROOMS.most. */
  readonly pocket: number;
  /** The second seat's own. Kept by seat, so whoever sits there next has it. */
  readonly second: Kit;
  /** How many of each the farm owns, standing somewhere or not. */
  readonly tech: Readonly<Record<TechId, number>>;
  /** Crafted walls that have not been placed. */
  readonly walls: number;
  readonly structures: readonly Structure[];
  readonly thorns: readonly Thorn[];
  /** What lies on the farm: finds placed at dawn and gone by dusk, and at night what pests dropped. */
  readonly finds: readonly Find[];
  readonly pickers: readonly Picker[];
  readonly slugs: readonly Slug[];
  /** Everyone on the ground of tonight's waves that have not come yet, and crows. */
  readonly slugsToCome: number;
  readonly crows: readonly Crow[];
  readonly crowsToCome: number;
  readonly patches: readonly Patch[];
  readonly beetles: readonly Beetle[];
  readonly spitters: readonly Spitter[];
  readonly moles: readonly Mole[];
  readonly harvesters: readonly Harvester[];
  readonly lobs: readonly Lob[];
  /** Tonight's plan from dusk on. Kept after dawn, so the next night can be a different kind. */
  readonly tonight: Night | null;
  readonly report: Report;
  /** Who is ringing the well's bell to start dusk early, and for how many seconds so far. */
  readonly bell: { readonly slot: Slot; readonly seconds: number } | null;
  /** Land bought beyond the home farm. */
  readonly land: Readonly<Record<LandId, boolean>>;
  readonly clearing: readonly Clearing[];
  readonly materials: Readonly<Record<Material, number>>;
  /** The farm's blueprints, for the turret, the kitchen and the field, and the one each holds. Weapon blueprints are each seat's own. */
  readonly blueprints: readonly BlueprintId[];
  readonly fitted: Readonly<Record<FarmHolder, BlueprintId | null>>;
  /** The first seat's own weapon blueprints and gear. The second seat's are in `second`. */
  readonly outfit: Outfit;
  /** Glue traps and shell walls built and not yet placed. */
  readonly gadgets: Readonly<Record<Gadget, number>>;
  /** Today's special order, and whether the players took it instead of the regular one. */
  readonly special: Special | null;
  readonly takingSpecial: boolean;
  /** Streak rewards given so far, so the next one is the next in turn. */
  readonly rewards: number;
  /** What the farm has counted, met and bettered. See book.ts. */
  readonly book: Book;
  /** The first seat's skill tree, then the second's. On a farm turned by `seatFarm` the seat's own comes first. */
  readonly skills: readonly [Tree, Tree];
  /** The seats whose Last stand is used up tonight, whoever sits there. Empty again at dawn. */
  readonly stood: readonly Slot[];
  /** The damaged ones among the walls in stock (`walls` and `gadgets.shellWall` count them too), the last one picked up last. */
  readonly chipped: readonly Chipped[];
  readonly nextId: number;
  /** Random number state, saved so the same farm always plays out the same way. */
  readonly random: number;
}

export interface Player extends Point {
  readonly slot: Slot;
  readonly name: string;
  /** What they wear, from their own browser and never saved. Missing only from a server that is older than looks. */
  readonly look?: Look;
  /** Aim direction in radians. 0 is +x, a quarter turn is +z. */
  readonly angle: number;
  /** Meters to the spot aimed at. Only the mortar needs it. */
  readonly aimDistance: number;
  readonly input: MoveInput;
  /** Number of the last move the server applied, and for how many ticks it has been moving that way. */
  readonly moveSeq: number;
  readonly moveTicks: number;
  /** Meters per second it moved in its last tick. Walking speeds up and slows down over a tick or two, not at once. */
  readonly velocity: Point;
  /** Shift is held. It only makes the player faster while walking with stamina left, and not while firing or downed. */
  readonly sprinting: boolean;
  /** From 0 to the most the seat's body has. Sprinting and dodging spend it. */
  readonly stamina: number;
  /** Ticks until stamina starts coming back. */
  readonly rest: number;
  /** How many ticks into a dodge, from 1 to ROLL.ticks, in the direction of `input`. 0 means not dodging. */
  readonly roll: number;
  /** The dodge under way is a spring stock's throw: shorter, free, and no tumble. */
  readonly thrown: boolean;
  /** Moves and dodges that arrived early or during a dodge, started in order as soon as each may. */
  readonly queued: readonly QueuedMove[];
  /** Part of a tick this player's moves are behind the server's clock, from starting a move between ticks. Below 1. */
  readonly phase: number;
  /** Ticks left in which nothing can hurt, after a hit. */
  readonly safe: number;
  /** Meters of knockback still to come. Pushed out over a few ticks. */
  readonly knock: Point;
  /** How many ticks late this player sees enemies, from 0 to LAG.most. Measured by the server from `seen`, and changes slowly. */
  readonly lag: number;
  /** The latest measurement, which `lag` moves toward. */
  readonly lagWanted: number;
  readonly tool: Tool;
  /** 0 means downed. */
  readonly hp: number;
  /** Seconds of revive progress a partner has put in. */
  readonly revive: number;
  readonly reviving: boolean;
  readonly carrying: Carried | null;
  /** The dish being chopped, and for how long so far. */
  readonly chopping: Pot | null;
  /** The wall being repaired, and seconds toward the next bit of health. */
  readonly repairing: { readonly wall: number; readonly seconds: number } | null;
  readonly water: number;
  readonly firing: boolean;
  /** The trigger was pulled and has not fired yet. Keeps a tap shorter than a tick from being lost. */
  readonly tapped: boolean;
  readonly cooldown: number;
  readonly pingCooldown: number;
  readonly ready: boolean;
  /** Seconds left in which the next shot does double damage and double poise, after a perfect dodge. */
  readonly empowered: number;
  /** Seconds left in which a Skirmisher's next shot does more, after any dodge. Stays 0 for everyone else. */
  readonly limber: number;
}

/** How a shot behaves. The same for seeds, bolts, tomatoes and turrets. */
export interface Gun {
  /** The player's weapon it is, for crossfire. Left out: a turret, a plant or a shove, which take no part in it. */
  readonly weapon?: Weapon;
  readonly damage: number;
  /** Seconds between shots. */
  readonly cooldown: number;
  /** Goes on through whatever it hits. */
  readonly pierces: boolean;
  /** Meters its burst reaches where it lands. 0 for shots that hit what they touch on the way. */
  readonly splash: number;
  /** Seconds it slows what it hits. */
  readonly slowSeconds: number;
  /** Poise it takes off what it hits. Left out means none. */
  readonly poise?: number;
  /** Share of its damage and poise that gets through armor. Left out means all of it. */
  readonly armored?: number;
  /** What it does on a weak point, as a multiple. Left out means WEAK_DAMAGE. */
  readonly weak?: number;
  /** Shares of damage more or less by the shooter's build: `always`, and by where and how the pest stands. Those that fit are summed. Left out means none. */
  readonly shares?: { readonly always: number } & Pick<DamageShares, "far" | "near" | "slowed">;
  /** What it does to a stunned pest, as a multiple. Left out means POISE.staggeredDamage. */
  readonly staggered?: number;
  /** Meters a bolt that kills flies on to the next enemy. Left out means it does not. */
  readonly ricochet?: number;
  /** Seconds the pulp of a burst lies on the ground and slows. Left out means none. */
  readonly pulp?: number;
  /** Meters from the shooter within which a hit staggers at once. Left out means never. */
  readonly staggersWithin?: number;
  /** Meters it pushes back what it hits. Left out: by its kind, see KNOCKBACK. */
  readonly push?: number;
  /** Meters from the shooter within which a pull throws what it hits BLUNDERBUSS.blast back. Left out means never. */
  readonly blastWithin?: number;
  /** Barbed: what it hits bleeds. Marker: what it hits is marked. Sticky: it clings to an enemy where it lands and bursts there. */
  readonly bleeds?: boolean;
  readonly marks?: boolean;
  readonly sticks?: boolean;
  /** Spotter: what it hits on a weak point is marked. Follow through: its first kill sends it on once, weaker. */
  readonly spots?: boolean;
  readonly follows?: boolean;
  /** A plant's: nobody pulled a trigger, yet unlike a turret's it does all that a player's hit does. Left out: it is no plant's. */
  readonly plant?: true;
  /** Swung by hand: nothing flies, and everything within `reach` meters and `arc` radians in front is hit at once. */
  readonly swing?: { readonly reach: number; readonly arc: number };
}

export interface Shot extends Point {
  /** Enemies this pull of a blunderbuss has thrown already, so its other seeds shove them no more. Left out means none. */
  readonly blasted?: readonly number[];
  /** Null for a turret. */
  readonly slot: Slot | null;
  readonly gun: Gun;
  readonly angle: number;
  /** Meters per second. */
  readonly speed: number;
  /** Seconds left to fly. */
  readonly seconds: number;
  /** Where it was fired from. */
  readonly from: Point;
  /** Where its shooter stood, once it has flown on from a kill and `from` is there. Left out: `from`. */
  readonly origin?: Point;
  /** Ids of enemies it already went through. */
  readonly struck: readonly number[];
  /** The enemy a sticky shell clings to; `seconds` is then its fuse. */
  readonly stuckTo?: number;
}

/** What a ping turned out to point at. */
export type PingKind = "enemy" | "partner" | "stove" | "crate" | "crop" | "place";

/** Things worth a sound or an effect. Sent once, never saved. */
export type GameEvent =
  | { readonly type: "planted"; readonly slot: Slot; readonly tile: number }
  /** `grew`: with Green thumb it grew a whole day at once. */
  | { readonly type: "watered"; readonly slot: Slot; readonly tile: number; readonly grew?: boolean }
  | { readonly type: "boughtLand"; readonly slot: Slot; readonly land: LandId }
  /** An overgrown tile is clear. `seeds`: what turned up, if anything. */
  | { readonly type: "clearedTile"; readonly slot: Slot; readonly tile: number; readonly seeds: CropId | null }
  | { readonly type: "boughtBlueprint"; readonly slot: Slot; readonly blueprint: BlueprintId }
  | { readonly type: "fitted"; readonly slot: Slot; readonly holder: Holder; readonly blueprint: BlueprintId | null }
  | { readonly type: "boughtGear"; readonly slot: Slot; readonly gear: GearId }
  | { readonly type: "madeGadget"; readonly slot: Slot; readonly gadget: Gadget }
  | { readonly type: "wore"; readonly slot: Slot; readonly gearSlot: GearSlot; readonly gear: GearId | null }
  | ({ readonly type: "gained"; readonly material: Material; readonly slot: Slot | null } & Point)
  | { readonly type: "chosenOrder"; readonly slot: Slot; readonly special: boolean }
  /** A special order met: `paid` is the half again on top, and the gift. */
  | { readonly type: "gifted"; readonly gift: Gift; readonly paid: number }
  /** A glue trap caught an enemy. */
  | ({ readonly type: "glued"; readonly id: number } & Point)
  /**
   * `count`: crops gained (2 for a twin). `extra`: tops, vines or seeds earned by the streak on top of the usual.
   * `note`: the pick's place in its streak, from 0, for the rising scale.
   */
  | {
      readonly type: "harvested";
      readonly slot: Slot;
      readonly tile: number;
      readonly crop: CropId;
      readonly quality: Quality;
      readonly count: number;
      readonly extra: number;
      readonly note: number;
      readonly surprise: Surprise | null;
    }
  /** Byproducts went into the heap, and came out as one compost. */
  | { readonly type: "composted"; readonly slot: Slot }
  /** Compost went on a tile. */
  | { readonly type: "fed"; readonly slot: Slot; readonly tile: number }
  /** A thornbush was sown on open ground. */
  | { readonly type: "sown"; readonly slot: Slot; readonly square: number }
  /** A defensive plant was picked off its tile. */
  | { readonly type: "uprooted"; readonly slot: Slot; readonly tile: number }
  /** A thornbush pricked slug `id`, at the slug. */
  | ({ readonly type: "pricked"; readonly id: number } & Point)
  /** A puffball burst. */
  | ({ readonly type: "puffed"; readonly tile: number } & Point)
  /** Someone took a find: picked up a branch, ate mushrooms, from the ground or from a pocket, or opened a crate. */
  | ({ readonly type: "found"; readonly slot: Slot; readonly kind: FindKind } & Point)
  /** A mushroom went into somebody's pocket instead: taken along, or a thrown one walked over. */
  | ({ readonly type: "pocketed"; readonly slot: Slot } & Point)
  /** Somebody threw one from here, and it comes down at `to` MUSHROOMS.seconds later. */
  | ({ readonly type: "tossed"; readonly slot: Slot; readonly to: Point } & Point)
  | { readonly type: "chopped"; readonly slot: Slot; readonly dish: DishId }
  /** A dish went on a stove, or came off it. */
  | { readonly type: "cooking" | "taken"; readonly slot: Slot; readonly stove: number; readonly dish: DishId }
  /** A dish is done, or was forgotten until it burnt. */
  | { readonly type: "done" | "burnt"; readonly stove: number }
  /** `paid` is 0 while the dish waits in the crate for the van. `worth`: what the van pays for it, now or when it comes; 0 once it has gone. */
  | { readonly type: "delivered"; readonly slot: Slot; readonly dish: DishId; readonly paid: number; readonly worth: number }
  | { readonly type: "vanArrived"; readonly paid: number; readonly tip: number }
  | { readonly type: "vanLeft"; readonly orderMet: boolean; readonly raised: boolean }
  /** Someone rang the well's bell, so dusk starts now. */
  | { readonly type: "bellRung"; readonly slot: Slot }
  | { readonly type: "bought"; readonly slot: Slot; readonly crop: SeedId; readonly count: number }
  | { readonly type: "boughtTech"; readonly slot: Slot; readonly tech: TechId }
  /** `level` is the weapon's new level, and always 1 for a wall. */
  | { readonly type: "crafted"; readonly slot: Slot; readonly recipe: Recipe; readonly level: number }
  | { readonly type: "placed" | "pickedUp"; readonly slot: Slot; readonly item: Buildable; readonly square: number }
  /** One pumpkin seed went into a wall. */
  | { readonly type: "repaired"; readonly slot: Slot; readonly square: number }
  /** A wall was chewed through. */
  | { readonly type: "broken"; readonly square: number }
  /** A sprinkler watered the soil around it. */
  | { readonly type: "sprinkled"; readonly square: number }
  | { readonly type: "refilled" | "empty" | "downed" | "revived" | "rolled"; readonly slot: Slot }
  /** `id` is a slug, crow, slot, stove or tile, depending on `kind`. Null for the crate and for plain places. */
  | ({ readonly type: "pinged"; readonly slot: Slot; readonly kind: PingKind; readonly id: number | null } & Point)
  /** `distance` is how far it flies if nothing stops it. For the mortar, that is where it bursts. */
  | ({ readonly type: "shot"; readonly slot: Slot; readonly weapon: Exclude<Weapon, "wobbler">; readonly angle: number; readonly distance: number } & Point)
  /** A player swung the Pink Wobbler along `angle`. What it met says "hit" or "killed", as for a shot. */
  | ({ readonly type: "swung"; readonly slot: Slot; readonly angle: number } & Point)
  /** A dying pest left something rare, here. */
  | ({ readonly type: "rareDropped"; readonly drop: DropKind } & Point)
  /** `slot` has it now, at `level`. `left`: nobody walked over it by dawn, so it went to whoever stood nearest. */
  | ({ readonly type: "rareFound"; readonly slot: Slot; readonly drop: "wobbler"; readonly level: number; readonly left: boolean } & Point)
  /** The same for a crate: `thing` was in it, and `slot` alone can wear it. */
  | ({ readonly type: "rareFound"; readonly slot: Slot; readonly drop: "ribbonCrate"; readonly thing: RareId; readonly left: boolean } & Point)
  /** A turret fired from here. `make`: left out for a scarecrow turret. `distance`: how far its shot flies if nothing stops it; a mortar turret's shell bursts there. */
  | ({ readonly type: "turretShot"; readonly turret: number; readonly make?: Exclude<TurretMake, "scarecrow">; readonly angle: number; readonly distance: number } & Point)
  /** A crow rattle clapped, here, and `crow` turned from the crop it had picked. */
  | ({ readonly type: "rattled"; readonly turret: number; readonly crow: number } & Point)
  /** A mortar shot came down. */
  | ({ readonly type: "burst"; readonly slot: Slot | null; readonly radius: number } & Point)
  /** A shot stopped by an oak, a boulder or the hay, where it stopped. */
  | ({ readonly type: "blocked"; readonly slot: Slot | null } & Point)
  /** `slot` is null when a turret did it. `angle` is the way the enemy was knocked. */
  | ({
      readonly type: "hit" | "killed";
      readonly enemy: EnemyKind;
      readonly id: number;
      readonly slot: Slot | null;
      readonly damage: number;
      readonly angle: number;
      /** Poise it took off. */
      readonly poise: number;
      /** It struck a weak point: double damage, a bigger golden number. */
      readonly weak: boolean;
      /** Armor stopped most of it: sparks, a clink and no number. */
      readonly armored: boolean;
      /** It went whole through armor that stops other shots: pieces of shell fly. */
      readonly through?: boolean;
      /** The second of two different weapons inside CROSSFIRE.seconds: it took double poise. */
      readonly crossed?: boolean;
      /** Where a Brawler's kick threw it. */
      readonly to?: Point;
    } & Point)
  /** An enemy ran out of poise and is staggered for POISE.stagger seconds. */
  | ({ readonly type: "staggered"; readonly enemy: EnemyKind; readonly id: number } & Point)
  /** A finishing blow by `slot` on a staggered enemy. */
  | ({ readonly type: "finish"; readonly slot: Slot; readonly enemy: EnemyKind; readonly id: number } & Point)
  /** A barbed bolt made an enemy bleed for `seconds`. The health it loses comes as hits by whoever shot the barb. */
  | ({ readonly type: "bleeding"; readonly enemy: EnemyKind; readonly id: number; readonly seconds: number } & Point)
  /** A marker seed `by` a player, or a watchman turret (null), marked an enemy for `seconds`. Not said again while the mark lasts. */
  | ({ readonly type: "tagged"; readonly enemy: EnemyKind; readonly id: number; readonly by: Slot | null; readonly seconds: number } & Point)
  /** A sticky mortar shell clings to an enemy and bursts on it after `seconds`. */
  | ({ readonly type: "stuck"; readonly slot: Slot | null; readonly enemy: EnemyKind; readonly id: number; readonly seconds: number } & Point)
  /** A spring stock threw its shooter `meters` back from here, away from `angle`. */
  | ({ readonly type: "thrown"; readonly slot: Slot; readonly angle: number; readonly meters: number } & Point)
  /** A dodge that began just before something would have hit. Shown on that player's screen only. */
  | { readonly type: "perfectDodge"; readonly slot: Slot }
  /** A shot killed and flies on from `from` to `to`: a crossbow bolt, or with Follow through a `seed` of any other weapon. */
  | ({ readonly type: "ricochet"; readonly from: Point; readonly to: Point; readonly seed?: boolean } & Point)
  | { readonly type: "eaten"; readonly tile: number }
  /** A slug rears up. It lunges `meters` along `angle` after `seconds`; see SLUG and LEAP for when the angle is fixed. */
  | ({ readonly type: "windup"; readonly id: number; readonly angle: number; readonly meters: number; readonly seconds: number } & Point)
  /** A slug lunges `meters` along `angle`, from here. */
  | ({ readonly type: "lunged"; readonly id: number; readonly angle: number; readonly meters: number } & Point)
  /** A hit broke off a slug's windup or a spitter's spit. A meal broken off says "thrownOff". */
  | { readonly type: "interrupted"; readonly id: number }
  /** A player's hit, or boot, took an eating slug, a pecking crow, a blinking mole or a harvester pest off the crop on `tile`: thrown, its meal starting over, or dead. */
  | { readonly type: "thrownOff"; readonly enemy: "slug" | "crow" | "mole" | "harvester"; readonly id: number; readonly tile: number }
  /** A crow picked the crop on `tile`; it dives 0.9 s later. */
  | { readonly type: "marked"; readonly id: number; readonly tile: number }
  /** A crow dives from here at `tile`. */
  | ({ readonly type: "dived"; readonly id: number; readonly tile: number } & Point)
  /** A crow or a harvester pest pulled up the crop on `tile` and is carrying it off. `thief`: left out for a crow. Named so that an older client, which knows no such enemy, still hears of it. */
  | { readonly type: "stole"; readonly id: number; readonly tile: number; readonly crop: CropId; readonly thief?: "harvester" }
  /** A crow was shot, or a harvester pest killed, while carrying a crop. The crop went into the farm's harvest. */
  | ({ readonly type: "dropped"; readonly id: number; readonly crop: CropId; readonly thief?: "harvester" } & Point)
  /** A harvester pest left a golden seed of `crop`. It is the farm's at once. */
  | ({ readonly type: "goldenSeed"; readonly crop: CropId } & Point)
  /** A gold sack was stopped and burst open here. What was in it, all of this material, follows as "gained". */
  | ({ readonly type: "sackBurst"; readonly material: Material } & Point)
  /** A crow or a harvester pest carried its crop off the farm. */
  | { readonly type: "escaped"; readonly id: number; readonly crop: CropId }
  /** An enemy's attack hurt a player, standing at x, z. `angle` is the way it knocks them. `stood`: Last stand kept them on their feet. */
  | ({ readonly type: "hurt"; readonly slot: Slot; readonly by: number; readonly damage: number; readonly angle: number; readonly stood?: true } & Point)
  /** Dusk: what tonight brings, and where the first wave comes in. */
  | { readonly type: "nightKind"; readonly kind: NightKind; readonly from: readonly EntranceId[]; readonly elite?: EliteId }
  /** A beetle lowers its horn to charge along `angle`, fixed after BEETLE.lockSeconds. */
  | ({ readonly type: "scraped"; readonly id: number; readonly angle: number } & Point)
  /** A charging beetle ran into something solid and turned over, or hit a wall. */
  | ({ readonly type: "crashed"; readonly id: number; readonly flipped: boolean } & Point)
  /** A beetle raises its shell; it comes down 0.8 s later in a ring. */
  | ({ readonly type: "raised"; readonly id: number } & Point)
  | ({ readonly type: "slammed"; readonly id: number } & Point)
  /** A spitter's throat swells: it spits in 0.8 s. */
  | ({ readonly type: "swelled"; readonly id: number } & Point)
  /** A bloated slug stopped and swells: it bursts here in `seconds`. */
  | ({ readonly type: "bloating"; readonly id: number; readonly seconds: number } & Point)
  /** A bloated slug burst here. `swelled`: by itself, which hurts players and walls too. */
  | ({ readonly type: "popped"; readonly id: number; readonly swelled?: true } & Point)
  /** A glob or clod landed. */
  | ({ readonly type: "splashed"; readonly id: number; readonly kind: Lob["kind"] } & Point)
  /** A spitter's glob stopped a turret. */
  | { readonly type: "jammed"; readonly turret: number }
  /** A mole broke through the ground, here. `by`: this player's boot pushed it up. */
  | ({ readonly type: "surfaced"; readonly id: number; readonly by?: Slot } & Point)
  /** A mole bit what it came up beside, and one went under again. */
  | ({ readonly type: "gnawed" | "burrowed"; readonly id: number } & Point)
  /** The Magpie Queen called two crows. */
  | ({ readonly type: "called"; readonly id: number } & Point)
  /** Wave `wave` (0 is the first) comes in `seconds`, through `from`. */
  | { readonly type: "waveComing"; readonly wave: number; readonly from: readonly EntranceId[]; readonly seconds: number }
  /** Wave `wave` has arrived. */
  | { readonly type: "waveCame"; readonly wave: number; readonly from: readonly EntranceId[] };

export interface World {
  readonly farm: Farm;
  readonly players: readonly Player[];
  readonly shots: readonly Shot[];
  readonly events: readonly GameEvent[];
  /** The last few ticks, newest first, for judging fairly what each player saw. Never saved or sent. See past.ts. */
  readonly past?: readonly Moment[];
  /** Who was hit by whose attack, for as long as that attack goes on, so it never hits them twice. Never saved or sent. See past.ts. */
  readonly struck?: readonly Struck[];
  /** Each player's last few ticks, newest first, so a move that arrived late can start when it really began. See movement.ts. */
  readonly trail?: readonly (readonly Player[])[];
  /** Who shoved a pest with Shoulder in the last second, and ticks until they can again. Never saved or sent. See contact.ts. */
  readonly shouldered?: readonly { readonly slot: Slot; readonly ticks: number }[];
  /** Seconds until the morning, once the last player fell. Never saved or sent. See lastFall.ts. */
  readonly lastFall?: number;
}

/** An enemy's attack that has hit this player already. */
export interface Struck {
  readonly slot: Slot;
  readonly by: number;
}

/** Where an enemy was on somebody's screen. */
export interface Seen extends Point {
  readonly id: number;
  /** A mole that was a mound. Left out: it could be hit. */
  readonly under?: true;
}

/** One tick as players will see it a moment later. */
export interface Moment {
  /** Where every enemy was, and which moles were under ground. */
  readonly enemies: readonly Seen[];
  /** What hurt in that tick. */
  readonly hazards: readonly Hazard[];
}


/** A bare tile of a new farm. To clear a tile that has soil already, use `cleared` from field.ts. */
export const EMPTY_TILE: Tile = {
  crop: null,
  grown: 0,
  watered: false,
  soil: SOIL.start,
  last: null,
  dry: false,
  quality: null,
  surprise: null,
  composted: false,
  guard: null,
  overgrown: false,
};
export const EMPTY_REPORT: Report = {
  harvested: 0,
  eaten: 0,
  trampled: 0,
  burnt: 0,
  earned: 0,
  tips: 0,
  orderMet: null,
  raised: false,
  vanComes: null,
  vanLeaves: null,
};
export const NO_CROPS: CropCounts = { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 };
export const NO_SEEDS: SeedCounts = { ...NO_CROPS, marigold: 0, thornbush: 0, puffball: 0 };
const PLAIN: Fine = { good: 0, golden: 0 };
export const NO_FINE: FineCounts = { carrot: PLAIN, tomato: PLAIN, pumpkin: PLAIN, mushroom: PLAIN };
export const NO_DISHES: DishCounts = { soup: 0, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 };
export const NO_LAND: Farm["land"] = { south: false, east: false, west: false, north: false };
export const NO_MATERIALS: Farm["materials"] = { slime: 0, feathers: 0, shell: 0 };
export const NOTHING_FITTED: Farm["fitted"] = { turret: null, kitchen: null, field: null };
export const NO_OUTFIT: Outfit = {
  blueprints: [],
  fitted: { crossbow: null, mortar: null, blunderbuss: null, shooter: null },
  gear: [],
  worn: { boots: null, belt: null },
};
export function isWeaponHolder(holder: Holder): holder is WeaponHolder {
  return holder in NO_OUTFIT.fitted;
}
export const NO_GADGETS: Farm["gadgets"] = { glueTrap: 0, shellWall: 0 };
/** What a farm starts phase 4 with, and what an older save is given. */
export const PHASE_4_START = {
  land: NO_LAND,
  clearing: [],
  materials: NO_MATERIALS,
  blueprints: [],
  fitted: NOTHING_FITTED,
  outfit: NO_OUTFIT,
  gadgets: NO_GADGETS,
  special: null,
  takingSpecial: false,
  rewards: 0,
} as const satisfies Partial<Farm>;
/** What a farm starts phase 16 with, and what an older save is given (version 8). A field this phase adds to the farm goes here and nowhere else. */
export const PHASE_16_START = {
  skills: [EMPTY_TREE, EMPTY_TREE],
  stood: [],
  chipped: [],
  found: [],
} as const satisfies Partial<Farm>;
/** The three kinds of turret phase 17 sells, which every older save is given none of (version 9). */
export const NO_NEW_TURRETS = { mortarTurret: 0, boltThrower: 0, crowRattle: 0 } as const satisfies Partial<Farm["tech"]>;
/** What a farm starts phase 8 with, and what an older save is given (version 10). A field this phase adds to the farm goes here and nowhere else. */
export const PHASE_8_START = {
  moles: [],
  harvesters: [],
  goldenSeeds: NO_CROPS,
  pocket: 0,
} as const satisfies Partial<Farm>;
/** Nothing bought with money yet. */
export const NO_TECH: Farm["tech"] = { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 0, ...NO_NEW_TURRETS };
/** The kitchen's stoves, then the barn's. */
export const STOVES: readonly Point[] = [...KITCHEN.stoves, BARN.stove];
export const COLD_STOVES: readonly null[] = STOVES.map(() => null);

/** A tile as it is before anyone has farmed it: the east field is overgrown. */
export function startTile(index: number): Tile {
  return zoneOfTile(index) === "east" ? { ...EMPTY_TILE, overgrown: true } : EMPTY_TILE;
}

/** A new farm, with the same finds lying about as on any later morning. */
export function newFarm(seed: number): Farm {
  const farm = unfoundFarm(seed);
  return { ...farm, ...placeFinds(farm) };
}

function unfoundFarm(seed: number): Farm {
  const [order, random] = orderFor(1, seed);
  return {
    version: 10,
    day: 1,
    phase: "morning",
    secondsLeft: 0,
    money: START_MONEY,
    raises: 0,
    streak: 0,
    seeds: { ...NO_SEEDS, carrot: START_SEEDS, tomato: START_TOMATO_SEEDS },
    crops: { ...NO_CROPS, carrot: START_CARROTS },
    fine: NO_FINE,
    compost: 0,
    branches: 0,
    byproducts: { ...NO_CROPS, carrot: START_AMMO },
    order,
    crate: NO_DISHES,
    crateBonus: 0,
    stoves: COLD_STOVES,
    tiles: Array.from({ length: TILE_COUNT }, (_, index) =>
      index < START_PLANTED ? { ...EMPTY_TILE, crop: "carrot", grown: CROPS.carrot.days - 1 } : startTile(index),
    ),
    weapons: { crossbow: 0, mortar: 0, blunderbuss: 0, wobbler: 0 },
    second: { weapons: { crossbow: 0, mortar: 0, blunderbuss: 0, wobbler: 0 }, byproducts: { ...NO_CROPS, carrot: START_AMMO }, bigCan: 0, outfit: NO_OUTFIT, found: [], pocket: 0 },
    tech: NO_TECH,
    walls: 0,
    structures: [],
    thorns: [],
    finds: [],
    pickers: [],
    slugs: [],
    slugsToCome: 0,
    crows: [],
    crowsToCome: 0,
    patches: [],
    beetles: [],
    spitters: [],
    lobs: [],
    tonight: null,
    report: EMPTY_REPORT,
    bell: null,
    ...PHASE_4_START,
    book: NEW_BOOK,
    ...PHASE_16_START,
    ...PHASE_8_START,
    nextId: 1,
    random,
  };
}

/** Someone who sits down, as healthy and rested as the seat's body can be: pass `bodyOfSeat(farm, slot)`. */
export function newPlayer(slot: Slot, name: string, { hp, stamina }: Pick<Body, "hp" | "stamina"> = USUAL_BODY): Player {
  return {
    slot,
    name,
    look: DEFAULT_LOOKS[slot],
    x: SPAWN_X[slot],
    z: SPAWN_Z,
    angle: Math.PI / 2,
    aimDistance: 0,
    input: { x: 0, z: 0 },
    moveSeq: 0,
    moveTicks: 0,
    velocity: { x: 0, z: 0 },
    sprinting: false,
    stamina,
    rest: 0,
    roll: 0,
    thrown: false,
    queued: [],
    safe: 0,
    knock: { x: 0, z: 0 },
    lag: 0,
    lagWanted: 0,
    phase: 0,
    empowered: 0,
    limber: 0,
    tool: "seeds",
    hp,
    revive: 0,
    reviving: false,
    carrying: null,
    chopping: null,
    repairing: null,
    water: CAN_USES,
    firing: false,
    tapped: false,
    cooldown: 0,
    pingCooldown: 0,
    ready: false,
  };
}

/** Like `map`, but returns the same array when nothing changed, so snapshots can skip it. */
export function mapChanged<T>(items: readonly T[], change: (item: T, index: number) => T): readonly T[] {
  const next = items.map(change);
  return next.every((item, index) => item === items[index]) ? items : next;
}

export function total(counts: Readonly<Record<string, number>>): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function nearest<T extends Point>(from: Point, options: readonly T[]): T | undefined {
  return options.reduce<T | undefined>(
    (best, option) => (best && distance(from, best) <= distance(from, option) ? best : option),
    undefined,
  );
}

/** What one seat owns and does not share: its weapons, their ammunition, its watering can, and its weapon blueprints and gear. */
export interface Kit {
  readonly weapons: WeaponLevels;
  readonly byproducts: CropCounts;
  /** 1 once this seat has bought the Big Watering Can. The first seat's is `tech.bigCan`. */
  readonly bigCan: number;
  readonly outfit: Outfit;
  /** Rare things to wear, in the order they were found. Left out means none yet. */
  readonly found?: readonly RareId[];
  /** Mushrooms carried. Left out means none. */
  readonly pocket?: number;
}

type Seated = Omit<Kit, "bigCan" | "pocket"> & Pick<Farm, "pocket" | "tech" | "second" | "skills">;

/**
 * The farm as one seat owns it: `weapons`, `byproducts`, `outfit`, `pocket`, `tech.bigCan` and the first of `skills` are that seat's. For the
 * second seat the two kits and the two trees change places, so the same call turns a changed farm back. Only the inner objects move,
 * so comparing them by identity still works; `second` and `skills` themselves are new each time.
 */
export function seatFarm<T extends Seated>(farm: T, slot: Slot): T {
  if (slot === 0) return farm;
  const { weapons, byproducts, outfit, tech, found, pocket, second, skills } = farm;
  // A new tech only when the two cans differ; the snapshot compares tech by value for that case.
  const swapped = tech.bigCan === second.bigCan ? tech : { ...tech, bigCan: second.bigCan };
  const kit = { weapons, byproducts, bigCan: tech.bigCan, outfit, found, pocket };
  return { ...farm, weapons: second.weapons, byproducts: second.byproducts, outfit: second.outfit, found: second.found, pocket: second.pocket ?? 0, tech: swapped, second: kit, skills: [skills[1], skills[0]] };
}

/** The body of the player in this seat, on a farm turned to nobody. */
export const bodyOfSeat = (farm: Farm, slot: Slot): Body => bodyIn(seatFarm(farm, slot));

/** Runs a rule as one seat: inside it `weapons` and `byproducts` are that seat's own. Gives the same world back if nothing changed. */
export function asSeat(world: World, slot: Slot, rule: (seated: World) => World): World {
  const own = seatFarm(world.farm, slot);
  if (own === world.farm) return rule(world);
  const turned = { ...world, farm: own };
  const after = rule(turned);
  if (after === turned) return world;
  return { ...after, farm: after.farm === own ? world.farm : seatFarm(after.farm, slot) };
}
