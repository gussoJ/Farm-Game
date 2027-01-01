import { isSowable } from "../../../shared/land";
import type { Action } from "../../../shared/actions";
import { isReady, isThirsty, tileAt, tileCenter } from "../../../shared/field";
import type { View } from "../../../shared/snapshot";
import { type CropId, distance, type MoveInput, nearest, type Player, type Point, type Tool, total } from "../../../shared/state";
import { COMPOST, COMPOST_HEAP, COOK_SECONDS, CROPS, KITCHEN, SHOOTER, SOIL, TILE_SIZE, WELL } from "../../../shared/tuning";
import { hasRoom, isHungry } from "../../../shared/mushrooms";
import { AMMO } from "../../../shared/weapons";
import { worldOf, wouldWork } from "../net/farmClient";
import { wayOut } from "./danger";

/** How far from its partner the bot farms, in meters. */
const WORK_RADIUS = 8;
/** How far the bot lets its partner get before following, in meters. */
const FOLLOW_DISTANCE = 3.5;
/** A partner further than this from the kitchen leaves the stoves to the bot, in meters. */
const KITCHEN_AWAY = 6;
/** Where the bot stands to use something: this far in front of it, toward the farm, in meters. */
const IN_FRONT = 0.9;
/** Share of thinking moments in which a bot in a lane rolls out instead of walking. */
const ROLL_CHANCE = 0.3;
/** Seeds of a kind the bot leaves for a new partner to learn planting with, until the partner has planted today. */
const SEEDS_TO_LEAVE = 6;
/** Tiles this close to the partner are theirs to harvest and water, in meters. */
const PARTNERS_REACH = TILE_SIZE * 1.1;

const PRESS = { type: "interact", down: true, tile: null, dish: null } as const;

/** What the bot wants to do next. The body in bot.ts carries it out. */
export type Intent =
  | { readonly kind: "wait" }
  | { readonly kind: "ready" }
  /** Walk to `to`, holding `tool`; once `then` would work, send it. */
  | { readonly kind: "go"; readonly to: Point; readonly tool?: Tool; readonly then?: Action }
  | { readonly kind: "shoot"; readonly at: Point }
  | { readonly kind: "dodge"; readonly way: MoveInput; readonly roll: boolean }
  | { readonly kind: "revive"; readonly partner: Point }
  /** Keep holding E where it is: clearing an overgrown tile takes a moment. */
  | { readonly kind: "keep" };

const front = (spot: Point): Point => ({ x: spot.x, z: spot.z + IN_FRONT });

/** Takes a finished dish off a stove, or delivers one, while the partner is busy elsewhere. */
function kitchen(view: View, self: Player, partner: Player | undefined): Intent | null {
  if (view.phase !== "day") return null;
  if (self.carrying?.cooked) return { kind: "go", to: { x: KITCHEN.crate.x, z: KITCHEN.crate.z + 1.1 }, then: PRESS };
  const isBusy = !partner || partner.chopping !== null || partner.carrying !== null || distance(partner, KITCHEN.board) > KITCHEN_AWAY;
  const done = view.stoves.findIndex((pot) => pot !== null && pot.seconds >= COOK_SECONDS);
  const stove = KITCHEN.stoves[done];
  if (!isBusy || self.carrying || !stove) return null;
  return { kind: "go", to: front(stove), then: PRESS };
}

/**
 * The crop to sow: whatever there are seeds for, the dearest first, but not what grew there last, if there is a choice.
 * The last few wait until the partner has planted today.
 */
function seedToSow(view: View, partnerSowed: boolean, last: CropId | null = null): CropId | null {
  const crops = (Object.keys(CROPS) as CropId[]).filter((crop) => view.seeds[crop] > (partnerSowed ? 0 : SEEDS_TO_LEAVE));
  const rank = (crop: CropId) => CROPS[crop].seedPrice - (crop === last ? Infinity : 0);
  return crops.sort((a, b) => rank(b) - rank(a))[0] ?? null;
}

/** Byproducts the bot keeps of each kind a crafted weapon shoots, before it makes compost of the rest. */
const AMMO_KEPT = 40;

/** Byproducts of the kind the heap would take that are not needed as ammunition. The Seed Shooter needs none. */
function spareByproducts({ byproducts, weapons }: View): number {
  const kind = (Object.keys(byproducts) as CropId[]).sort((a, b) => byproducts[b] - byproducts[a])[0];
  if (!kind) return 0;
  const isAmmo = (Object.keys(AMMO) as (keyof typeof AMMO)[]).some((weapon) => weapons[weapon] > 0 && AMMO[weapon] === kind);
  return byproducts[kind] - (isAmmo ? AMMO_KEPT : 0);
}

/** Picks up a find nearby, or turns spare byproducts into compost when there is none to use. */
function spare(view: View, self: Player, near: Point): Intent | null {
  if (view.phase !== "day") return null;
  const find = nearest(self, view.finds.filter((each) => distance(each, near) <= WORK_RADIUS && (each.kind !== "mushrooms" || hasRoom(view))));
  if (find) return { kind: "go", to: find, then: PRESS };
  if (view.compost > 0 || spareByproducts(view) < COMPOST.byproducts) return null;
  return { kind: "go", to: COMPOST_HEAP, then: PRESS };
}

/** The tile the partner points at or stands next to is theirs: the bot does not take the work out of their hands. */
function isPartners(partner: Player | undefined, index: number): boolean {
  if (!partner) return false;
  const pointed = tileAt({ x: partner.x + Math.cos(partner.angle) * partner.aimDistance, z: partner.z + Math.sin(partner.angle) * partner.aimDistance });
  return pointed === index || distance(tileCenter(index), partner) <= PARTNERS_REACH;
}

/** Harvests, waters and sows near the partner, nearest first. While the partner cooks, anywhere in the field. */
function farm(view: View, self: Player, partner: Player | undefined, partnerSowed: boolean): Intent | null {
  if (view.phase !== "day" && view.phase !== "dusk") return null;
  if (view.clearing.some(({ slot }) => slot === self.slot)) return { kind: "keep" };
  const isCooking = partner !== undefined && view.phase === "day" && distance(partner, KITCHEN.board) <= KITCHEN_AWAY;
  const tiles = view.tiles
    .map((tile, index) => ({ ...tileCenter(index), tile, index }))
    .filter((each) => (isCooking || distance(each, partner ?? self) <= WORK_RADIUS) && !isPartners(partner, each.index));
  const ripe = nearest(self, tiles.filter(({ tile }) => isReady(tile)));
  if (ripe) return { kind: "go", to: ripe, then: { type: "interact", down: true, tile: ripe.index, dish: null } };
  const thirsty = nearest(self, tiles.filter(({ tile }) => isThirsty(tile)));
  if (thirsty && self.water === 0) return { kind: "go", to: { x: WELL.x + 1.6, z: WELL.z }, then: PRESS };
  if (thirsty) return { kind: "go", to: thirsty, tool: "can", then: { type: "use", tool: "can", tile: thirsty.index } };
  const tired = view.compost > 0 && nearest(self, tiles.filter(({ tile }) => tile.crop && !tile.composted && tile.soil < SOIL.most));
  if (tired) return { kind: "go", to: tired, tool: "seeds", then: { type: "use", tool: "seeds", tile: tired.index, crop: "compost" } };
  const bare = nearest(self, tiles.filter(({ tile, index }) => !tile.crop && !tile.guard && isSowable(view, tile, index) && seedToSow(view, partnerSowed)));
  const crop = bare && seedToSow(view, partnerSowed, bare.tile.last);
  if (bare && crop) return { kind: "go", to: bare, tool: "seeds", then: { type: "use", tool: "seeds", tile: bare.index, crop } };
  const wild = view.phase === "day" && view.land.east && nearest(self, tiles.filter(({ tile }) => tile.overgrown));
  if (wild) return { kind: "go", to: wild, then: { type: "interact", down: true, tile: wild.index, dish: null } };
  return spare(view, self, partner ?? self);
}

/** Shoots the nearest enemy in range that has not eaten yet; whoever has eaten leaves by itself. */
function fight(view: View, self: Player): Intent | null {
  const enemy = nearest(self, [...view.slugs, ...view.crows].filter(({ full }) => !full));
  if (!enemy || total(view.byproducts) === 0 || distance(self, enemy) > SHOOTER.range) return null;
  return { kind: "shoot", at: enemy };
}

/**
 * Simple rules, in order of what matters most. `dice` is a random number from 0 to 1.
 * `partnerSowed`: the partner has planted something today.
 */
export function decide(view: View, self: Player, partner: Player | undefined, dice: number, partnerSowed = false): Intent {
  if (view.phase === "morning") return partner?.ready && !self.ready ? { kind: "ready" } : { kind: "wait" };
  if (self.hp === 0) return partner ? { kind: "go", to: partner } : { kind: "wait" };
  const way = wayOut(view, self);
  if (way) return { kind: "dodge", way, roll: dice < ROLL_CHANCE };
  if (partner?.hp === 0) return { kind: "revive", partner };
  if (isHungry(worldOf(view).farm, self)) return { kind: "go", to: self, then: PRESS };
  const job = fight(view, self) ?? kitchen(view, self, partner) ?? farm(view, self, partner, partnerSowed);
  if (job) return job;
  // Standing by a partner who cooks only gets in the way.
  if (partner && view.phase === "day" && distance(partner, KITCHEN.board) <= KITCHEN_AWAY) return { kind: "wait" };
  return partner && distance(self, partner) > FOLLOW_DISTANCE ? { kind: "go", to: partner } : { kind: "wait" };
}

/** True once `then` can be done from where the bot stands. */
export function canDo(view: View, self: Player, then: Action): boolean {
  return wouldWork(view, self, then);
}
