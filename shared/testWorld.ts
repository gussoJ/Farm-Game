import { stepWorld } from "./simulation";
import { type Branch, BRANCHES, EMPTY_TREE, KNACKS, type RankId, RANKS, type Tree } from "./skills";
import { type Beetle, type Crow, EMPTY_TILE, type Spitter, type Farm, type Mole, newFarm, newPlayer, type Player, type Slot, type Slug, type Structure, type World } from "./state";
import { BEETLE, CROW, DAY_SECONDS, MOLE, SPITTER, NIGHT_SECONDS, SKILLS, SLUG, TICK_HZ, WALL } from "./tuning";

/** A farm with nothing planted and nothing lying about, so tests only meet the crops and finds they put there. */
export function bareFarm(): Farm {
  const farm = newFarm(1);
  return { ...farm, tiles: farm.tiles.map(() => EMPTY_TILE), finds: [] };
}

/** Two players in the middle of the first day. Tests change only what they are about. */
/** A test that arms "the farm" means both players, unless it says what the second seat has. */
function armBoth(farm: Farm, { weapons, byproducts, tech, outfit, second }: Partial<Farm>): Farm {
  if (second) return farm;
  const kit = {
    ...farm.second,
    weapons: weapons ?? farm.second.weapons,
    byproducts: byproducts ?? farm.second.byproducts,
    bigCan: tech?.bigCan ?? farm.second.bigCan,
    outfit: outfit ?? farm.second.outfit,
  };
  return { ...farm, second: kit };
}

export function testWorld(changes: { farm?: Partial<Farm>; one?: Partial<Player>; two?: Partial<Player> } = {}): World {
  return {
    farm: armBoth({ ...bareFarm(), phase: "day", secondsLeft: DAY_SECONDS, ...changes.farm }, changes.farm ?? {}),
    players: [
      { ...newPlayer(0, "One"), ...changes.one },
      { ...newPlayer(1, "Two"), ...changes.two },
    ],
    shots: [],
    events: [],
  };
}

export function run(start: World, seconds: number): World {
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) now = stepWorld(now, 1 / TICK_HZ);
  return now;
}

export function playerIn(world: World, slot: number): Player {
  const found = world.players.find((player) => player.slot === slot);
  if (!found) throw new Error(`no player ${slot}`);
  return found;
}

/** A legal tree with this many points in each branch: its ranks from the left, but none of those in `without`, and as few knacks as that leaves. */
export function treeWith(points: Partial<Record<Branch, number>>, without: readonly RankId[] = []): Tree {
  return BRANCHES.reduce((sum, branch) => {
    const all = points[branch] ?? 0;
    const ranks = RANKS.filter((id) => SKILLS.ranks[id].branch === branch && !without.includes(id));
    const held = Math.max(0, Math.ceil((all - ranks.length * SKILLS.steps) / SKILLS.cost.knack));
    const steps = ranks.map((id, index) => [id, Math.min(SKILLS.steps, Math.max(0, all - SKILLS.cost.knack * held - SKILLS.steps * index))] as const);
    const knacks = KNACKS.filter((id) => SKILLS.knacks[id].branch === branch).slice(0, held);
    return { ranks: { ...sum.ranks, ...Object.fromEntries(steps) }, knacks: [...sum.knacks, ...knacks] };
  }, EMPTY_TREE);
}

/** The farm's trees with this one in one seat, and none in the other. */
export const treeIn = (slot: Slot, tree: Tree): Pick<Farm, "skills"> => ({ skills: slot === 0 ? [tree, EMPTY_TREE] : [EMPTY_TREE, tree] });

/** The builds of docs/SKILLS.md, section 6, which the owner named. */
export const PLANNED = {
  dancer: { agility: 20, aim: 8 },
  tank: { strength: 20, craft: 8 },
  gunner: { strength: 14, aim: 14 },
  homesteader: { craft: 20, strength: 8 },
  allRounder: { agility: 8, strength: 8, aim: 8, craft: 7 },
} as const;

/** The middle of a night that brings nobody by itself. */
export const QUIET_NIGHT = { phase: "night", secondsLeft: NIGHT_SECONDS, slugsToCome: 0, crowsToCome: 0 } as const;

export function aSlug(changes: Partial<Slug> = {}): Slug {
  return { id: 1, x: 0, z: 0, hp: SLUG.hp, maxHp: SLUG.hp, act: "crawl", since: 0, angle: 0, temper: "greedy", likes: "carrot", meal: 0, foe: null, full: false, slowed: 0, ...changes };
}

export function aCrow(changes: Partial<Crow> = {}): Crow {
  return { id: 2, x: 0, z: 0, hp: CROW.hp, height: CROW.height, act: "arrive", since: 0, angle: 0, target: null, loot: null, scares: 0, full: false, slowed: 0, ...changes };
}

export function aBeetle(changes: Partial<Beetle> = {}): Beetle {
  return { id: 4, x: 0, z: 0, hp: BEETLE.hp, maxHp: BEETLE.hp, act: "march", since: 0, angle: 0, slowed: 0, elite: false, charges: 0, crowded: 0, foe: null, ...changes };
}

export function aSpitter(changes: Partial<Spitter> = {}): Spitter {
  return { id: 5, x: 0, z: 0, hp: SPITTER.hp, maxHp: SPITTER.hp, act: "creep", since: 0, angle: 0, slowed: 0, foe: null, ...changes };
}

export function aMole(changes: Partial<Mole> = {}): Mole {
  return { id: 7, x: 0, z: 0, hp: MOLE.hp, maxHp: MOLE.hp, act: "tunnel", since: 0, angle: 0, slowed: 0, bites: 0, goal: null, ...changes };
}

export function aStructure(changes: Partial<Structure> = {}): Structure {
  return { id: 3, kind: "wall", square: 0, hp: WALL.hp, cooldown: 0, ...changes };
}
