import { along, knockedTo } from "./enemies";
import { tileAt } from "./field";
import { leavings } from "./harvesters";
import { isUp } from "./moles";
import { become } from "./slugs";
import { type Beetle, type Crow, distance, type EnemyKind, type Farm, type GameEvent, type Gun, type Harvester, mapChanged, type Mole, type Patch, type Player, type Point, type Slot, type Slug, type Spitter, type Spot } from "./state";
import { BEETLE, BLOATED, BLUEPRINT_EFFECTS, CROSSFIRE, CROW, ELITE_REWARD, FINISH, KNOCKBACK, POISE, PULP_SLOW, SKILLS, SLUG, STEALING, TARGET_SHOT_SECONDS, WEAK_DAMAGE } from "./tuning";
import { gainMaterial } from "./workshop";
import { afflict, isBleeding, markShare, type Wounded } from "./wounds";

/** One shot landing on one enemy. `angle` is the way it is knocked; `from` is where it was fired. */
export interface Blow {
  readonly gun: Gun;
  readonly angle: number;
  readonly slot: Slot | null;
  readonly from?: Point;
  /** Meters from where its shooter stood to where they see the enemy. Left out: nobody shot it. */
  readonly away?: number;
  /** A sticky shell bursting on the enemy that carries it: it has no side to come from, and no armor in its way. */
  readonly inside?: boolean;
  /** Meters it shoves, where its place in a burst or a blast decides. Left out: by its gun. */
  readonly knock?: number;
}

/** What every enemy has for poise and weak points. */
interface Poised extends Point, Wounded {
  readonly hp: number;
  readonly act: string;
  readonly angle: number;
  readonly slowed: number;
  readonly poise?: number;
  readonly staggered?: number;
  readonly sinceHit?: number;
}

/** Whether a shot flying along `blowAngle` came from behind something facing `facing`, within `arc` radians either side. */
export function isFromBehind(facing: number, blowAngle: number, arc: number): boolean {
  const off = Math.atan2(Math.sin(blowAngle - facing), Math.cos(blowAngle - facing));
  return Math.abs(off) <= arc;
}

/** Where a blow lands on a beetle: its belly when it lies on its back, else armor but from behind, lifted after a slam. */
function beetleSpot({ act, angle }: Poised, blow: number): Spot {
  if (act === "flipped") return "weak";
  if (isFromBehind(angle, blow, BEETLE.backArc)) return "weak";
  return act === "open" ? "plain" : "armor";
}

/** Where a blow lands on each kind, by its act and the way the blow flies. */
const SPOTS: { readonly [Kind in EnemyKind]: (enemy: Poised, angle: number) => Spot } = {
  // Lying flat after a lunge.
  slug: ({ act }) => (act === "recover" ? "weak" : "plain"),
  // Busy on the ground.
  crow: ({ act }) => (act === "peck" || act === "carry" ? "weak" : "plain"),
  beetle: beetleSpot,
  // Its throat glows while it swells.
  spitter: ({ act }) => (act === "swell" ? "weak" : "plain"),
  // Sitting there in the light.
  mole: ({ act }) => (act === "blink" ? "weak" : "plain"),
  // Busy with the crop.
  harvester: ({ act }) => (act === "take" ? "weak" : "plain"),
};

/** How much of a blow gets through where it lands. */
const shareAt = (spot: Spot, gun: Gun): number => (spot === "weak" ? (gun.weak ?? WEAK_DAMAGE) :spot === "armor" ? (gun.armored ?? 1) : 1);

interface Weighed {
  readonly damage: number;
  readonly poise: number;
  readonly spot: Spot;
  readonly crossed: boolean;
}

/** Where a blow lands. Armor that stops nothing of it is no armor, and under a beetle's armor it is soft. */
function spotOf(kind: EnemyKind, enemy: Poised, { gun, angle, inside, slot }: Blow): Spot {
  if (inside && kind === "beetle") return "weak";
  // To hit it just when it blinks takes a player: turrets fire at it all the time, and two would be done with it in one blink.
  if (kind === "mole" && slot === null) return "plain";
  const spot = SPOTS[kind](enemy, angle);
  return spot === "armor" && (gun.armored ?? 1) >= 1 ? "plain" : spot;
}

/** What the shooter's build makes of a blow on this enemy: everything that fits is summed, and the sum counts once. */
function buildShare({ gun: { shares }, away }: Blow, { slowed }: Poised): number {
  if (!shares || away === undefined) return 1;
  const reach = away > SKILLS.far ? shares.far : away < SKILLS.near ? shares.near : 0;
  return 1 + shares.always + reach + (slowed > 0 ? shares.slowed : 0);
}

/** Whether this blow is the second of two different weapons in a short while, on something that has poise to lose. */
function isCrossed({ secondsLeft }: Farm, kind: EnemyKind, { hitWith, staggered }: Poised, { weapon }: Gun): boolean {
  const canStagger = POISE.most[kind] > 0 && (staggered ?? 0) === 0;
  return canStagger && weapon !== undefined && hitWith !== undefined && hitWith.weapon !== weapon && secondsLeft >= hitWith.until;
}

/** The damage and poise one blow takes off this enemy. */
function weigh(farm: Farm, kind: EnemyKind, enemy: Poised, blow: Blow): Weighed {
  const { gun } = blow;
  const spot = spotOf(kind, enemy, blow);
  const staggered = (enemy.staggered ?? 0) > 0 ? (gun.staggered ?? POISE.staggeredDamage) : 1;
  const crossed = isCrossed(farm, kind, enemy, gun);
  // A weak point doubles the damage, not the poise; armor takes off both. A build never changes poise.
  const poise = (gun.poise ?? 0) * (spot === "armor" ? (gun.armored ?? 1) : 1) * (crossed ? CROSSFIRE.poise : 1);
  return { damage: gun.damage * buildShare(blow, enemy) * shareAt(spot, gun) * staggered * markShare(farm, enemy, blow.slot), poise, spot, crossed };
}

/** Poise after a blow, and whether it just staggered. Within `staggersWithin` of the shooter, any hit staggers at once. */
function shaken<T extends Poised>(kind: EnemyKind, enemy: T, poise: number, blow: Blow): { readonly next: T; readonly staggers: boolean } {
  const most = POISE.most[kind];
  const isClose = (blow.gun.staggersWithin ?? 0) > 0 && blow.from !== undefined && distance(blow.from, enemy) <= (blow.gun.staggersWithin ?? 0);
  const staggered = enemy.staggered ?? 0;
  // Staggered, it keeps the poise the stagger filled, or the first hit after it is up would stagger it again.
  const left = (enemy.poise ?? most) - (staggered > 0 ? 0 : poise);
  const staggers = most > 0 && staggered === 0 && (left <= 0 || isClose);
  // A stagger fills poise again, ready for the next one.
  const next = { ...enemy, sinceHit: 0, poise: staggers ? most : Math.max(0, left), staggered: staggers ? POISE.stagger : staggered };
  return { next, staggers };
}

/** Says which crop a player took a thief off, thrown or dead, so its ring can burst. */
const thrownOff = (enemy: "slug" | "crow" | "mole" | "harvester", id: number, tile: number | null): readonly GameEvent[] => (tile === null ? [] : [{ type: "thrownOff", enemy, id, tile }]);

const staggerEvent = (enemy: EnemyKind, { id, x, z }: Point & { readonly id: number }): GameEvent => ({ type: "staggered", enemy, id, x, z });

export interface Struck {
  readonly farm: Farm;
  readonly events: readonly GameEvent[];
  /** Health it actually lost. */
  readonly damage: number;
  /** Poise it lost. */
  readonly poise: number;
  readonly weak: boolean;
  readonly armored: boolean;
  /** It went whole through armor that stops other shots. Left out: it did not. */
  readonly through?: boolean;
  /** The second of two different weapons in a short while. Left out: it was not. */
  readonly crossed?: boolean;
}

/** Bolts push harder than seeds. A grumpy turret's shot shoves as far as it says, and a hit that knows its place as far as that says. */
function knockOf({ gun: { splash, pierces, push }, knock }: Blow): number {
  if (knock !== undefined) return knock;
  if (push !== undefined) return push;
  // A burst with no word on where it landed is a puffball's.
  if (splash > 0) return KNOCKBACK.edge;
  return pierces ? KNOCKBACK.bolt : KNOCKBACK.seed;
}

/** Meters a burst shoves what lies this share of the way from its middle to its edge. */
export const burstKnock = (share: number): number => KNOCKBACK.burst + (KNOCKBACK.edge - KNOCKBACK.burst) * Math.min(1, share);

/** A hit from a player or a plant, not from a turret: staggering moves and materials stay out of a turret's reach. */
const isEarned = ({ gun, slot }: Blow) => slot !== null || gun.plant === true;

/** Bolts and bursts break off a windup or a spit, unless a turret sent them; seeds do not. */
const isHeavy = (blow: Blow) => isEarned(blow) && (blow.gun.splash > 0 || blow.gun.pierces);

/** How a slug's act changes when hit. */
function reaction(slug: Slug, blow: Blow): Slug {
  const { angle, slot } = blow;
  if (slug.act === "windup" && isHeavy(blow)) return become(slug, "hurt");
  const shy = slug.temper === "shy" && !slug.full && (slug.act === "crawl" || slug.act === "eat");
  // Off to one side, so it comes back another way.
  if (shy) return become(slug, "retreat", { angle: angle + (slug.id % 2 === 0 ? 1 : -1) * SLUG.retreatTurn });
  // Turrets alone cannot keep a slug from its meal; that takes a player.
  if (slug.act !== "eat" || slot === null) return slug;
  // Dazed: hurt for longer, by starting before nothing. An act of its own would be a new thing in the save.
  return { ...become(slug, "hurt"), since: SLUG.hurtSeconds - STEALING.dazeSeconds };
}

/** Whoever shot it stands higher on its list for a while. See targets.ts. */
export function provoked<T extends { readonly foe: Slot | null; readonly foeUntil?: number }>(farm: Farm, enemy: T, slot: Slot | null): T {
  return slot === null ? enemy : { ...enemy, foe: slot, foeUntil: farm.secondsLeft - TARGET_SHOT_SECONDS };
}

function strikeSlug(farm: Farm, slug: Slug, blow: Blow): Struck {
  const { damage, poise, spot, crossed } = weigh(farm, "slug", slug, blow);
  const marks = { poise, weak: spot === "weak", armored: spot === "armor", ...(crossed && { crossed }) };
  const hp = slug.hp - damage;
  // Turrets alone cannot keep a slug from its meal: only a player's hit throws it off and undoes what it ate.
  const isThief = slug.act === "eat" && blow.slot !== null;
  const off = isThief ? thrownOff("slug", slug.id, tileAt(slug)) : [];
  if (hp <= 0) {
    const left = { ...farm, slugs: farm.slugs.filter((each) => each !== slug) };
    const popped = slug.bloated ? pop(left, slug, slug, blow.slot) : { farm: left, events: [] };
    return { farm: popped.farm, events: [...off, ...popped.events], damage: slug.hp, ...marks };
  }
  const meters = isThief ? Math.max(STEALING.knock, knockOf(blow)) : knockOf(blow);
  const { x, z } = knockedTo(farm, slug, blow.angle, meters);
  const reacted = reaction(slug, blow);
  const moved: Slug = provoked(farm, { ...reacted, x, z, hp, slowed: Math.max(slug.slowed, blow.gun.slowSeconds), meal: isThief ? 0 : slug.meal }, blow.slot);
  const { next, staggers } = shaken("slug", moved, poise, blow);
  const broke = reacted.act === "hurt" && slug.act !== "hurt" && !isThief ? [{ type: "interrupted", id: slug.id } as const] : [];
  const events = [...broke, ...off, ...(staggers ? [staggerEvent("slug", next)] : [])];
  return { farm: { ...farm, slugs: farm.slugs.map((each) => (each === slug ? next : each)) }, events, damage, ...marks };
}

/** A thief lets go of the crop it carries, and the crop lands in the farm's harvest. A crow does at any hit. */
function drop(farm: Farm, crow: Point & Pick<Crow, "id" | "loot">, thief?: "harvester"): Struck {
  if (!crow.loot) return { farm, events: [], damage: 0, poise: 0, weak: false, armored: false };
  const crops = { ...farm.crops, [crow.loot]: farm.crops[crow.loot] + 1 };
  return { farm: { ...farm, crops }, events: [{ type: "dropped", id: crow.id, crop: crow.loot, x: crow.x, z: crow.z, ...(thief && { thief }) }], damage: 0, poise: 0, weak: false, armored: false };
}

/** How a crow's act changes when hit: before its theft it flees and tries again, at most twice; after, it gives up. */
function scare(crow: Crow): Crow {
  if (crow.queen) return crow;
  const isLate = crow.act === "carry" || crow.act === "leave" || crow.scares >= CROW.tries;
  if (isLate) return { ...crow, act: "leave", since: 0, loot: null, full: true };
  return crow.act === "flee" ? crow : { ...crow, act: "flee", since: 0, target: null, scares: crow.scares + 1 };
}

function strikeCrow(farm: Farm, crow: Crow, blow: Blow): Struck {
  const { damage, poise, spot, crossed } = weigh(farm, "crow", crow, blow);
  const marks = { poise, weak: spot === "weak", armored: spot === "armor", ...(crossed && { crossed }) };
  const dropped = drop(farm, crow);
  const hp = crow.hp - damage;
  const crows = dropped.farm.crows;
  // A crow at its crop is tossed off it and up; fleeing, it starts its theft over when it comes back.
  const isThief = crow.act === "peck" && blow.slot !== null;
  const events = [...dropped.events, ...(isThief ? thrownOff("crow", crow.id, crow.target) : [])];
  if (hp <= 0) return { ...dropped, events, farm: rewardFor({ ...dropped.farm, crows: crows.filter((each) => each !== crow) }, crow), damage: crow.hp, ...marks };
  const knocked = along(crow, blow.angle, isThief ? Math.max(STEALING.crowKnock, knockOf(blow)) : knockOf(blow));
  const height = isThief ? Math.max(crow.height, STEALING.crowLift) : crow.height;
  const next: Crow = { ...scare(crow), ...knocked, height, hp, slowed: Math.max(crow.slowed, blow.gun.slowSeconds), sinceHit: 0 };
  return { ...dropped, events, farm: { ...dropped.farm, crows: crows.map((each) => (each === crow ? next : each)) }, damage, ...marks };
}

const NO_MARKS = { poise: 0, weak: false, armored: false } as const;

/** An elite's death is worth money; the golden seed waits for phase 4. */
const rewardFor = (farm: Farm, enemy: { readonly elite?: boolean; readonly queen?: boolean }): Farm =>
  enemy.elite || enemy.queen ? { ...farm, money: farm.money + ELITE_REWARD.money } : farm;

/** Beetles are too heavy to knock back, and only a stagger or their own moves stop them. */
function strikeBeetle(farm: Farm, beetle: Beetle, blow: Blow): Struck {
  const { damage, poise, spot, crossed } = weigh(farm, "beetle", beetle, blow);
  const isThrough = spot === "plain" && beetleSpot(beetle, blow.angle) === "armor";
  const marks = { poise, weak: spot === "weak", armored: spot === "armor", ...(isThrough && { through: true }), ...(crossed && { crossed }) };
  const hp = beetle.hp - damage;
  if (hp <= 0) return { farm: rewardFor({ ...farm, beetles: farm.beetles.filter((each) => each !== beetle) }, beetle), events: [], damage: beetle.hp, ...marks };
  const moved = provoked(farm, { ...beetle, hp, slowed: Math.max(beetle.slowed, blow.gun.slowSeconds) }, blow.slot);
  const { next, staggers } = shaken("beetle", moved, poise, blow);
  const events = staggers ? [staggerEvent("beetle", next)] : [];
  return { farm: { ...farm, beetles: farm.beetles.map((each) => (each === beetle ? next : each)) }, events, damage, ...marks };
}

/** A spitter is knocked back like a slug, and a bolt or burst while it swells stops its spit. */
function strikeSpitter(farm: Farm, spitter: Spitter, blow: Blow): Struck {
  const { damage, poise, spot, crossed } = weigh(farm, "spitter", spitter, blow);
  const marks = { poise, weak: spot === "weak", armored: spot === "armor", ...(crossed && { crossed }) };
  const hp = spitter.hp - damage;
  if (hp <= 0) return { farm: { ...farm, spitters: farm.spitters.filter((each) => each !== spitter) }, events: [], damage: spitter.hp, ...marks };
  const { x, z } = knockedTo(farm, spitter, blow.angle, knockOf(blow));
  const stopped = spitter.act === "swell" && isHeavy(blow);
  const reacted: Spitter = stopped ? { ...spitter, act: "hurt", since: 0 } : spitter;
  const moved = provoked(farm, { ...reacted, x, z, hp, slowed: Math.max(spitter.slowed, blow.gun.slowSeconds) }, blow.slot);
  const { next, staggers } = shaken("spitter", moved, poise, blow);
  const events = [...(stopped ? [{ type: "interrupted", id: spitter.id } as const] : []), ...(staggers ? [staggerEvent("spitter", next)] : [])];
  return { farm: { ...farm, spitters: farm.spitters.map((each) => (each === spitter ? next : each)) }, events, damage, ...marks };
}

/** A hit that throws, slows and shakes, and no more. `next` is null once it is dead. */
function takeHit<T extends Poised>(farm: Farm, kind: EnemyKind, enemy: T, blow: Blow): Omit<Struck, "farm"> & { readonly next: T | null } {
  const { damage, poise, spot, crossed } = weigh(farm, kind, enemy, blow);
  const marks = { poise, weak: spot === "weak", armored: spot === "armor", ...(crossed && { crossed }) };
  const hp = enemy.hp - damage;
  if (hp <= 0) return { next: null, events: [], damage: enemy.hp, ...marks };
  const { x, z } = knockedTo(farm, enemy, blow.angle, knockOf(blow));
  const { next, staggers } = shaken(kind, { ...enemy, x, z, hp, slowed: Math.max(enemy.slowed, blow.gun.slowSeconds) }, poise, blow);
  return { next, events: staggers ? [staggerEvent(kind, next)] : [], damage, ...marks };
}

/** `herd` with `next` in the place of `old`, or without it. */
const swapped = <T>(herd: readonly T[], old: T, next: T | null): readonly T[] => herd.flatMap((each) => (each !== old ? [each] : next ? [next] : []));

/** Pushed up through the ground by a burst or a boot: unhurt, and staggered at once. `by`: whose boot. */
export function pushUp(farm: Farm, mole: Mole, by?: Slot): Pick<Struck, "farm" | "events"> {
  const { id, x, z } = mole;
  const up: Mole = { ...mole, act: "hurt", since: 0, goal: null, staggered: POISE.stagger, poise: POISE.most.mole, sinceHit: 0 };
  const events: readonly GameEvent[] = [{ type: "surfaced", id, ...(by !== undefined && { by }), x, z }, staggerEvent("mole", up)];
  return { farm: { ...farm, moles: swapped(farm.moles, mole, up) }, events };
}

/** Any hit of a player's while it blinks throws it out of its hole, as it throws any thief; before or after, only a bolt, a burst or a stagger does. That calls off its bite. */
function strikeMole(farm: Farm, mole: Mole, blow: Blow): Struck {
  if (!isUp(mole) && blow.gun.splash > 0) return { ...pushUp(farm, mole), damage: 0, ...NO_MARKS };
  const isCaught = mole.act === "blink" && blow.slot !== null;
  const crop = isCaught && mole.goal && "tile" in mole.goal ? mole.goal.tile : null;
  const { next: hit, events, ...struck } = takeHit(farm, "mole", mole, crop === null ? blow : { ...blow, knock: Math.max(STEALING.knock, knockOf(blow)) });
  const isOut = mole.act === "hurt";
  const comesOut = !hit || isCaught || isHeavy(blow) || (hit.staggered ?? 0) > 0;
  const next = !hit || isOut ? hit : comesOut ? { ...hit, act: "hurt" as const, since: 0, goal: null } : { ...hit, x: mole.x, z: mole.z };
  return { ...struck, farm: { ...farm, moles: swapped(farm.moles, mole, next) }, events: [...events, ...(comesOut ? thrownOff("mole", mole.id, crop) : [])] };
}

/** The farm without a harvester pest, and all it had: the ring over its crop bursts, and what it carried or came with is the farm's. */
function endHarvester(farm: Farm, harvester: Harvester, slot: Slot | null, isEarned: boolean): Pick<Struck, "farm" | "events"> {
  const off = harvester.act === "take" ? thrownOff("harvester", harvester.id, tileAt(harvester)) : [];
  const dropped = drop({ ...farm, harvesters: swapped(farm.harvesters, harvester, null) }, harvester, "harvester");
  const left = leavings(dropped.farm, harvester, slot, isEarned);
  return { farm: left.farm, events: [...off, ...dropped.events, ...left.events] };
}

/** As with a slug at its meal, only a player's hit throws it off its crop. Running, it is only shoved. */
function strikeHarvester(farm: Farm, harvester: Harvester, blow: Blow): Struck {
  const isThief = harvester.act === "take" && blow.slot !== null;
  const { next, ...struck } = takeHit(farm, "harvester", harvester, isThief ? { ...blow, knock: Math.max(STEALING.knock, knockOf(blow)) } : blow);
  if (!next) return { ...struck, ...endHarvester(farm, harvester, blow.slot, isEarned(blow)) };
  const off = isThief ? thrownOff("harvester", harvester.id, tileAt(harvester)) : [];
  // Shoved onto another crop by a turret it starts over, or that crop would go under a ring nobody saw fill.
  const isShovedOff = harvester.act === "take" && tileAt(next) !== tileAt(harvester);
  const after: Harvester = isThief ? { ...next, act: "hurt", since: 0 } : isShovedOff ? { ...next, act: "run", since: 0 } : next;
  return { ...struck, events: [...off, ...struck.events], farm: { ...farm, harvesters: swapped(farm.harvesters, harvester, after) } };
}

/** What one hit does to the enemy with this id. Nothing if it is already gone. Players are no longer needed: see targets.ts. */
export function strikeEnemy(farm: Farm, _players: readonly Player[], id: number, blow: Blow): Struck {
  const struck = hitWith(wounded(strikeOne(farm, id, blow), id, blow), id, blow);
  // Materials come from skill: a turret's kill leaves none, whatever it hit.
  return struck.weak && isEarned(blow) ? withMaterial(farm, struck, id, blow.slot) : struck;
}

/** The enemy remembers which weapon hit it last, for the next one's crossfire. */
function hitWith(struck: Struck, id: number, { gun: { weapon } }: Blow): Struck {
  if (weapon === undefined) return struck;
  const until = struck.farm.secondsLeft - CROSSFIRE.seconds;
  return { ...struck, farm: withEnemy(struck.farm, id, (enemy) => ({ ...enemy, hitWith: { weapon, until } })) };
}

/** Whether the enemy `id` is still on the farm: one blow can take several. */
export const isHere = ({ slugs, crows, beetles, spitters, moles, harvesters }: Farm, id: number): boolean =>
  [slugs, crows, beetles, spitters, moles, harvesters].some((herd) => herd.some((each) => each.id === id));

/** A bloated slug's burst, as a hit. It takes no poise: staggers stay with the players' weapons. */
const GOO: Gun = { damage: BLOATED.pestDamage, cooldown: 0, pierces: false, splash: BLOATED.radius, slowSeconds: 0 };

/** What a bloated slug that is off the farm already does to the pests around `at`, as a hit by `slot`: each is hurt and thrown outward. */
export function pop(farm: Farm, { id }: Pick<Slug, "id">, { x, z }: Point, slot: Slot | null, swelled = false): Pick<Struck, "farm" | "events"> {
  const { slugs, crows, beetles, spitters, moles, harvesters } = farm;
  const low = crows.filter(({ height }) => height < CROW.reachHeight);
  const herds = [["slug", slugs], ["crow", low], ["beetle", beetles], ["spitter", spitters], ["mole", moles.filter(isUp)], ["harvester", harvesters]] as const;
  const caught = herds.flatMap(([enemy, herd]) => herd.filter((each) => distance(each, { x, z }) <= BLOATED.radius).map((each) => ({ enemy, id: each.id, x: each.x, z: each.z })));
  const said: GameEvent = { type: "popped", id, x, z, ...(swelled && { swelled }) };
  return caught.reduce<Pick<Struck, "farm" | "events">>((now, pest) => {
    // Another bloated one it set off may have taken it already.
    if (!isHere(now.farm, pest.id)) return now;
    const angle = Math.atan2(pest.z - z, pest.x - x);
    const { farm: next, events, damage, poise, weak, armored } = strikeEnemy(now.farm, [], pest.id, { gun: GOO, angle, slot, knock: burstKnock(distance(pest, { x, z }) / BLOATED.radius) });
    const hit: GameEvent = { type: isHere(next, pest.id) ? "hit" : "killed", ...pest, slot, damage, poise, weak, armored, angle };
    return { farm: next, events: [...now.events, hit, ...events] };
  }, { farm, events: [said] });
}

/** The farm with the enemy `id` changed, whatever kind it is. */
export function withEnemy(farm: Farm, id: number, change: <T extends Wounded>(enemy: T, kind: EnemyKind) => T): Farm {
  const each = (kind: EnemyKind) => <T extends Wounded>(enemy: T): T => (enemy.id === id ? change(enemy, kind) : enemy);
  const { slugs, crows, beetles, spitters, moles, harvesters } = farm;
  return {
    ...farm,
    ...{ slugs: mapChanged(slugs, each("slug")), crows: mapChanged(crows, each("crow")), beetles: mapChanged(beetles, each("beetle")), spitters: mapChanged(spitters, each("spitter")) },
    ...{ moles: mapChanged(moles, each("mole")), harvesters: mapChanged(harvesters, each("harvester")) },
  };
}

/** What a barbed bolt, a marker seed or a Spotter's hit on a weak point leaves on the enemy, if it lived. */
function wounded(struck: Struck, id: number, { gun, slot }: Blow): Struck {
  const marks = gun.marks === true || (gun.spots === true && struck.weak);
  if (!gun.bleeds && !marks) return struck;
  const events: GameEvent[] = [];
  const farm = withEnemy(struck.farm, id, (enemy, kind) => {
    const left = afflict(struck.farm, kind, enemy, { ...gun, marks }, slot);
    events.push(...left.events);
    return left.enemy;
  });
  return { ...struck, farm, events: [...struck.events, ...events] };
}

/** Dying of a wound is dying of a hit, so each kind's own end applies: a crow drops its loot, an elite pays. */
const FATAL: Gun = { damage: Infinity, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0 };
/** Part of a second by which the clock may be off from a whole one and still count as on it. */
const BEAT_SLACK = 1e-6;

/** One beat of one wound: the health it costs, as a hit by whoever shot the barb. Armor and poise have no say. */
function bleed({ farm, events }: Bled, kind: EnemyKind, enemy: Wounded): Bled {
  const { id, x, z, angle } = enemy;
  const { perSecond } = BLUEPRINT_EFFECTS.barbedBleed;
  const slot = enemy.bleeding?.by ?? null;
  const dies = enemy.hp <= perSecond;
  const next = dies ? strikeOne(farm, id, { gun: FATAL, angle, slot }) : { farm: withEnemy(farm, id, (each) => ({ ...each, hp: each.hp - perSecond })), events: [] };
  const said: GameEvent = { type: dies ? "killed" : "hit", enemy: kind, id, slot, damage: Math.min(enemy.hp, perSecond), angle, ...NO_MARKS, x, z };
  return { farm: next.farm, events: [...events, said, ...next.events] };
}

interface Bled {
  readonly farm: Farm;
  readonly events: readonly GameEvent[];
}

/** Wounds bleed once for every whole second that passes on the night's clock, all on the same beat. */
export function bleedOut(farm: Farm, seconds: number): Bled {
  const isBeat = Math.ceil(farm.secondsLeft - BEAT_SLACK) > Math.ceil(farm.secondsLeft - seconds - BEAT_SLACK);
  if (!isBeat) return { farm, events: [] };
  const of = (kind: EnemyKind, herd: readonly Wounded[]) => herd.filter((each) => isBleeding(farm, each)).map((enemy) => ({ kind, enemy }));
  const bleeding = [...of("slug", farm.slugs), ...of("crow", farm.crows), ...of("beetle", farm.beetles), ...of("spitter", farm.spitters), ...of("mole", farm.moles), ...of("harvester", farm.harvesters)];
  return bleeding.reduce<Bled>((bled, { kind, enemy: { id } }) => {
    // As it is now: a bloated slug that bled to death may have hurt or taken it.
    const { slugs, crows, beetles, spitters, moles, harvesters } = bled.farm;
    const enemy = [slugs, crows, beetles, spitters, moles, harvesters].flatMap((herd): readonly Wounded[] => herd).find((each) => each.id === id);
    return enemy ? bleed(bled, kind, enemy) : bled;
  }, { farm, events: [] });
}

/** A kill by a weak-point hit leaves a piece of the enemy's material. */
function withMaterial(before: Farm, struck: Struck, id: number, slot: Slot | null): Struck {
  const kinds = [
    ["slug", before.slugs, struck.farm.slugs],
    ["crow", before.crows, struck.farm.crows],
    ["beetle", before.beetles, struck.farm.beetles],
    ["spitter", before.spitters, struck.farm.spitters],
    ["mole", before.moles, struck.farm.moles],
    ["harvester", before.harvesters, struck.farm.harvesters],
  ] as const;
  for (const [kind, was, now] of kinds) {
    const enemy = was.find((each) => each.id === id);
    if (enemy && !now.some((each) => each.id === id)) {
      const gained = gainMaterial(struck.farm, kind, enemy, slot);
      return { ...struck, farm: gained.farm, events: [...struck.events, gained.event] };
    }
  }
  return struck;
}

function strikeOne(farm: Farm, id: number, blow: Blow): Struck {
  const slug = farm.slugs.find((each) => each.id === id);
  if (slug) return strikeSlug(farm, slug, blow);
  const crow = farm.crows.find((each) => each.id === id);
  if (crow) return strikeCrow(farm, crow, blow);
  const beetle = farm.beetles.find((each) => each.id === id);
  if (beetle) return strikeBeetle(farm, beetle, blow);
  const spitter = farm.spitters.find((each) => each.id === id);
  if (spitter) return strikeSpitter(farm, spitter, blow);
  const mole = farm.moles.find((each) => each.id === id);
  if (mole) return strikeMole(farm, mole, blow);
  const harvester = farm.harvesters.find((each) => each.id === id);
  return harvester ? strikeHarvester(farm, harvester, blow) : { farm, events: [], damage: 0, ...NO_MARKS };
}

/** Poise comes back after a quiet while, and a stagger wears off. Then nothing changes until the next hit. */
function settle<T extends Poised>(kind: EnemyKind, enemy: T, seconds: number): T {
  const most = POISE.most[kind];
  const staggered = enemy.staggered ?? 0;
  const sinceHit = enemy.sinceHit ?? POISE.back;
  if (staggered === 0 && sinceHit >= POISE.back && (enemy.poise ?? most) === most) return enemy;
  const later = Math.min(POISE.back, sinceHit + seconds);
  // Fields stay once set, so snapshots that send only what is there never miss one going away.
  return { ...enemy, staggered: Math.max(0, staggered - seconds), sinceHit: later, poise: later >= POISE.back ? most : enemy.poise };
}

/** Slugs in pulp stay slowed a moment after. */
function stuckIn(patches: readonly Patch[], slug: Slug): Slug {
  const isIn = patches.some((patch) => patch.kind === "pulp" && distance(patch, slug) <= patch.radius);
  return isIn && slug.slowed < PULP_SLOW ? { ...slug, slowed: PULP_SLOW } : slug;
}

/** Each tick: poise and staggers, and pulp that slows slugs until it dries. */
export function settleHits(farm: Farm, seconds: number): Farm {
  const wet = farm.patches.filter((each) => farm.secondsLeft > each.dries);
  const patches = wet.length === farm.patches.length ? farm.patches : wet;
  const slugs = farm.slugs.map((slug) => stuckIn(patches, settle("slug", slug, seconds)));
  const crows = farm.crows.map((crow) => settle("crow", crow, seconds));
  const beetles = farm.beetles.map((beetle) => settle("beetle", beetle, seconds));
  const spitters = farm.spitters.map((spitter) => settle("spitter", spitter, seconds));
  const moles = farm.moles.map((mole) => settle("mole", mole, seconds));
  const harvesters = farm.harvesters.map((harvester) => settle("harvester", harvester, seconds));
  return { ...farm, slugs, crows, beetles, spitters, moles, harvesters, patches };
}

/** A staggered enemy, or a beetle on its back, within reach of a finishing blow, the nearest first. */
export function finishable(farm: Farm, player: Point): { readonly enemy: EnemyKind; readonly id: number } | null {
  const all = [
    ...farm.slugs.map((each) => ({ enemy: "slug" as const, each, open: false })),
    ...farm.crows.map((each) => ({ enemy: "crow" as const, each, open: false })),
    ...farm.beetles.map((each) => ({ enemy: "beetle" as const, each, open: each.act === "flipped" })),
    ...farm.spitters.map((each) => ({ enemy: "spitter" as const, each, open: false })),
    ...farm.moles.filter(isUp).map((each) => ({ enemy: "mole" as const, each, open: false })),
    ...farm.harvesters.map((each) => ({ enemy: "harvester" as const, each, open: false })),
  ];
  const near = all.filter(({ each, open }) => (open || (each.staggered ?? 0) > 0) && distance(player, each) <= FINISH.reach);
  const [first] = near.sort((a, b) => distance(player, a.each) - distance(player, b.each));
  return first ? { enemy: first.enemy, id: first.each.id } : null;
}

/** A beetle takes BEETLE.finishDamage and gets up again if that was not enough. */
function finishBeetle(farm: Farm, beetle: Beetle): Struck & { readonly at: Point } {
  const at = { x: beetle.x, z: beetle.z };
  const hp = beetle.hp - BEETLE.finishDamage;
  if (hp <= 0) return { farm: rewardFor({ ...farm, beetles: farm.beetles.filter((each) => each !== beetle) }, beetle), events: [], damage: beetle.hp, ...NO_MARKS, at };
  const next: Beetle = { ...beetle, hp, staggered: 0, act: "march", since: 0, charges: 0 };
  return { farm: { ...farm, beetles: farm.beetles.map((each) => (each === beetle ? next : each)) }, events: [], damage: BEETLE.finishDamage, ...NO_MARKS, at };
}

const { push: FLING_METERS, poise: LANDING_POISE, reach: LANDING_REACH } = SKILLS.hybrids.brawler;
/** A hit without damage, so everything a hit does but the hurt follows, as with Shoulder's shove. */
const LANDING: Gun = { damage: 0, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0, poise: LANDING_POISE, push: 0 };

/** Brawler: what `slot` just kicked flies on from `at` along `angle`, a beetle that lived through it too, and lands on whatever is there. */
export function fling(farm: Farm, id: number, at: Point, angle: number, slot: Slot): { readonly farm: Farm; readonly events: readonly GameEvent[]; readonly to: Point } {
  const { x, z } = knockedTo(farm, at, angle, FLING_METERS);
  const landed = withEnemy(farm, id, (each) => ({ ...each, x, z }));
  const { slugs, beetles, spitters, moles, harvesters } = landed;
  const herds = [["slug", slugs], ["beetle", beetles], ["spitter", spitters], ["mole", moles.filter(isUp)], ["harvester", harvesters]] as const;
  const under = herds.flatMap(([enemy, herd]) => herd.filter((each) => each.id !== id && distance(each, { x, z }) <= LANDING_REACH).map((each) => ({ enemy, id: each.id, x: each.x, z: each.z })));
  return under.reduce((now, pest) => {
    const { farm: next, events, poise } = strikeEnemy(now.farm, [], pest.id, { gun: LANDING, angle, slot });
    const said: GameEvent = { type: "hit", ...pest, slot, damage: 0, poise, weak: false, armored: false, angle };
    return { ...now, farm: next, events: [...now.events, said, ...events] };
  }, { farm: landed, events: [] as readonly GameEvent[], to: { x, z } });
}

/** Takes the enemy off the farm. Beetles take BEETLE.finishDamage instead of dying. */
export function finishOff(farm: Farm, id: number): Struck & { readonly at: Point } {
  const beetle = farm.beetles.find((each) => each.id === id);
  if (beetle) return finishBeetle(farm, beetle);
  const spitter = farm.spitters.find((each) => each.id === id);
  if (spitter) return { farm: { ...farm, spitters: farm.spitters.filter((each) => each !== spitter) }, events: [], damage: spitter.hp, ...NO_MARKS, at: { x: spitter.x, z: spitter.z } };
  const mole = farm.moles.find((each) => each.id === id);
  if (mole) return { farm: { ...farm, moles: swapped(farm.moles, mole, null) }, events: [], damage: mole.hp, ...NO_MARKS, at: { x: mole.x, z: mole.z } };
  const harvester = farm.harvesters.find((each) => each.id === id);
  if (harvester) return { ...endHarvester(farm, harvester, null, true), damage: harvester.hp, ...NO_MARKS, at: { x: harvester.x, z: harvester.z } };
  const enemy = [...farm.slugs, ...farm.crows].find((each) => each.id === id);
  const marks = { poise: 0, weak: false, armored: false };
  if (!enemy) return { farm, events: [], damage: 0, ...marks, at: { x: 0, z: 0 } };
  // A crow never staggers, so the boot only ever finds a slug at its meal.
  const dropped = "loot" in enemy ? drop(farm, enemy) : { farm, events: enemy.act === "eat" ? thrownOff("slug", id, tileAt(enemy)) : [] };
  const left = { ...dropped.farm, slugs: dropped.farm.slugs.filter((each) => each !== enemy), crows: dropped.farm.crows.filter((each) => each !== enemy) };
  return { farm: left, events: dropped.events, damage: enemy.hp, ...marks, at: { x: enemy.x, z: enemy.z } };
}
