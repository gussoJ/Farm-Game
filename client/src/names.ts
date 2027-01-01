import type { RareId } from "../../shared/looks";
import type { Branch, HybridId, KnackId, RankId } from "../../shared/skills";
import type { BlueprintId, Buildable, CropCounts, CropId, DishId, DropKind, GearId, Holder, LandId, Material, Recipe, DefenseId, SeedId, TechId, Weapon } from "../../shared/state";
import { limitOf, ownedOf } from "../../shared/tech";
import { DISHES } from "../../shared/tuning";

export const CROP_NAMES: Readonly<Record<CropId, { readonly one: string; readonly many: string }>> = {
  carrot: { one: "carrot", many: "carrots" },
  tomato: { one: "tomato", many: "tomatoes" },
  pumpkin: { one: "pumpkin", many: "pumpkins" },
  mushroom: { one: "mushroom", many: "mushrooms" },
};

/** Names of what the shop sells seeds of, as on a packet. */
export const SEED_NAMES: Readonly<Record<SeedId, string>> = {
  carrot: "Carrot",
  tomato: "Tomato",
  pumpkin: "Pumpkin",
  mushroom: "Mushroom",
  marigold: "Marigold",
  thornbush: "Thornbush",
  puffball: "Puffball",
};

export const GUARD_NAMES: Readonly<Record<DefenseId, string>> = { marigold: "marigolds", thornbush: "thornbushes", puffball: "puffballs" };

export const DISH_NAMES: Readonly<Record<DishId, string>> = {
  soup: "Carrot Soup",
  sauce: "Tomato Sauce",
  pie: "Pumpkin Pie",
  stew: "Garden Stew",
  skillet: "Mushroom Skillet",
  feast: "Harvest Feast",
};

export function countCrops(crop: CropId, count: number): string {
  return `${count} ${CROP_NAMES[crop][count === 1 ? "one" : "many"]}`;
}

/** What every harvest leaves over. It is ammo, and pumpkin seeds also mend walls. */
export const BYPRODUCT_NAMES: Readonly<Record<CropId, string>> = {
  carrot: "carrot tops",
  tomato: "tomato vines",
  pumpkin: "pumpkin seeds",
  mushroom: "spores",
};

export const WEAPON_NAMES: Readonly<Record<Weapon, string>> = {
  shooter: "Seed Shooter",
  crossbow: "Carrot Crossbow",
  mortar: "Tomato Mortar",
  blunderbuss: "Pumpkin Blunderbuss",
  wobbler: "Pink Wobbler",
};

/** The icon of each thing a pest may drop. */
export const DROP_ICONS: Readonly<Record<DropKind, string>> = { wobbler: "wobbler", ribbonCrate: "ribbonCrate" };

/** The rare things to wear, as they are written after "the". The icon of each bears its id. */
export const RARE_NAMES: Readonly<Record<RareId, string>> = {
  ...{ chickenSuit: "chicken suit", gimpSuit: "gimp suit", figLeaf: "fig leaf", fallenTrousers: "fallen trousers", tomatoBikini: "tomato bikini" },
  ...{ unicornHorn: "unicorn horn", pegLeg: "pink peg leg", plunger: "plunger", haloWings: "halo and wings", underpantsHat: "underpants hat", whoopee: "whoopee cushion" },
};
/** What a rare thing is called the second time. */
export const rareIt = (thing: RareId): "it" | "them" => (thing === "fallenTrousers" || thing === "haloWings" ? "them" : "it");

export const BUILD_NAMES: Readonly<Record<Buildable, string>> = {
  wall: "Pumpkin Wall",
  turret: "Scarecrow Turret",
  sprinkler: "Sprinkler",
  glueTrap: "Glue Trap",
  shellWall: "Shell Wall",
  mortarTurret: "Mortar Turret",
  boltThrower: "Bolt Thrower",
  crowRattle: "Crow Rattle",
};

export const RECIPE_NAMES: Readonly<Record<Recipe, string>> = { ...WEAPON_NAMES, wall: BUILD_NAMES.wall };

export const TECH_NAMES: Readonly<Record<TechId, string>> = {
  bigCan: "Big Watering Can",
  quickStove: "Quick Stove",
  sprinkler: BUILD_NAMES.sprinkler,
  turret: BUILD_NAMES.turret,
  mortarTurret: BUILD_NAMES.mortarTurret,
  boltThrower: BUILD_NAMES.boltThrower,
  crowRattle: BUILD_NAMES.crowRattle,
};

/** "the" for the one can or stove a farm has, "a" for the first of what it can have any number of, and "another" after that. */
export function techArticle(tech: Readonly<Partial<Record<TechId, number>>>, id: TechId): "the" | "a" | "another" {
  if (limitOf(id) === 1) return "the";
  return ownedOf(tech, id) > 0 ? "another" : "a";
}

export const LAND_NAMES: Readonly<Record<LandId, string>> = {
  south: "South Paddock",
  east: "East Field",
  west: "West Woodland",
  north: "North Grounds",
};

/** Money as it is read: "18,775". */
export const coins = (money: number): string => money.toLocaleString("en-US");

export const MATERIAL_NAMES: Readonly<Record<Material, string>> = { slime: "slime", feathers: "feathers", shell: "shell" };

/** What can hold a blueprint, as its row in the shop is headed. */
export const HOLDER_NAMES: Readonly<Record<Holder, string>> = { ...WEAPON_NAMES, turret: BUILD_NAMES.turret, kitchen: "Kitchen", field: "Fields" };

export const BLUEPRINT_NAMES: Readonly<Record<BlueprintId, string>> = {
  twinBolts: "Twin Bolts",
  barbed: "Barbed Bolts",
  sticky: "Sticky Shell",
  triple: "Triple Shot",
  slugShot: "Slug Shot",
  springStock: "Spring Stock",
  rapid: "Rapid Fire",
  marker: "Marker Seeds",
  watchman: "Watchman",
  grumpy: "Grumpy",
  bigPot: "Big Pot",
  slowCooker: "Slow Cooker",
  rainBarrel: "Rain Barrel",
  beehives: "Beehives",
};

export const GEAR_NAMES: Readonly<Record<GearId, string>> = {
  light: "Light Boots",
  grippy: "Grippy Boots",
  muddy: "Mud Boots",
  medic: "Medic Belt",
  ammo: "Ammo Belt",
  chef: "Chef's Belt",
  builder: "Builder's Belt",
};

export const BRANCH_NAMES: Readonly<Record<Branch, string>> = { agility: "Agility", strength: "Strength", aim: "Aim", craft: "Craft" };

export const RANK_NAMES: Readonly<Record<RankId, string>> = {
  wind: "Wind",
  spring: "Spring",
  stride: "Stride",
  grit: "Grit",
  heavyHand: "Heavy hand",
  secondWind: "Second wind",
  quickHands: "Quick hands",
  steady: "Steady",
  keenEye: "Keen eye",
  sharpKnife: "Sharp knife",
  longArm: "Long arm",
  mender: "Mender",
};

export const KNACK_NAMES: Readonly<Record<KnackId, string>> = {
  runAndGun: "Run and gun",
  vault: "Vault",
  flow: "Flow",
  sweep: "Sweep",
  lendAHand: "Lend a hand",
  strongBack: "Strong back",
  lastStand: "Last stand",
  shoulder: "Shoulder",
  tumbleLoad: "Tumble load",
  spotter: "Spotter",
  sharpShot: "Sharp shot",
  followThrough: "Follow through",
  shortRows: "Short rows",
  longPour: "Long pour",
  trapper: "Trapper",
  greenThumb: "Green thumb",
};

/** What a farmer is called who leans to a branch, who is devoted to it, and who leans to two. */
export const LEANING_NAMES: Readonly<Record<Branch, string>> = { agility: "Light-footed", strength: "Sturdy", aim: "Sharp", craft: "Handy" };
export const DEVOTION_NAMES: Readonly<Record<Branch, string>> = { agility: "Dancer", strength: "Tank", aim: "Marksman", craft: "Homesteader" };
export const HYBRID_NAMES: Readonly<Record<HybridId, string>> = {
  brawler: "Brawler",
  skirmisher: "Skirmisher",
  runner: "Runner",
  gunner: "Gunner",
  mason: "Mason",
  snare: "Snare",
};

/** For example "1 pumpkin and 1 carrot". */
export function listCrops(counts: Partial<CropCounts>): string {
  return (Object.entries(counts) as [CropId, number][])
    .filter(([, count]) => count > 0)
    .map(([crop, count]) => countCrops(crop, count))
    .join(" and ");
}

export function ingredients(dish: DishId): string {
  return listCrops(DISHES[dish].needs);
}
