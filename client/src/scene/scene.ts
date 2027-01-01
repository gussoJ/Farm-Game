import { Vector3 } from "three";
import { squareCenter, tileAt, tileCenter } from "../../../shared/field";
import { DEFAULT_LOOKS, type Look } from "../../../shared/looks";
import { COLD_STOVES, type Clearing, type DishCounts, EMPTY_TILE, type Farm, type Find, distance, type GameEvent, nearest, NO_DISHES, type Phase, type Point, type Pot, type Slot, type Structure, type Thorn, type Tile, type WeaponHolder, type Worn } from "../../../shared/state";
import { BLUNDERBUSS, FIELD_COLUMNS, FIELD_ROWS, GLUE_TRAP, KITCHEN, NIGHT_MAX_SLUGS, PLAYER_SLOTS, ROLL, SLUG, TICK_HZ } from "../../../shared/tuning";
import type { TurretMake } from "../../../shared/turrets";
import { isThrown } from "../../../shared/mushrooms";
import { isDrop } from "../../../shared/rare";
import { EMPTY_TREE } from "../../../shared/skills";
import { takings } from "../../../shared/stealing";
import { solidsOf } from "../../../shared/structures";
import { spread } from "../../../shared/weapons";
import { HOME_ONLY, landKey, type Owned } from "../../../shared/world";
import type { Models } from "../art/models";
import type { Pointing } from "../controls";
import type { Impact } from "../net/ownShots";
import type { SettingsStore } from "../settings";
import { createAimMark } from "./aimMark";
import { createAloft } from "./aloft";
import { fuseOf } from "./bloat";
import { createBlobShadows } from "./blobShadows";
import { createBonds } from "./bonds";
import { createBuildPreview } from "./buildPreview";
import { createCropRings } from "./cropRings";
import { createCrows, type CrowState } from "./crows";
import { createDecals, puddle } from "./decals";
import { createEffects } from "./effects/effects";
import { createPain } from "./effects/feel";
import { liftOver, type Mover } from "./effects/knacks";
import { createFarmer, type Farmer, type FarmerState } from "./farmer";
import { createField } from "./field";
import type { ShotLook } from "./flight";
import { createStep, spotAtBoard, spotBeside } from "./gait";
import { createFarm4, type Marked } from "./farm4";
import { createGarden } from "./garden";
import { createGates } from "./gates";
import { createGlass } from "./glass";
import { createGlow, type Outlined } from "./glow";
import { createGround } from "./ground";
import { createKitchen } from "./kitchen";
import { createLying } from "./lying";
import { createOmens } from "./omens";
import { createOwnMark } from "./ownMark";
import { createPings } from "./pings";
import { createPortrait, type Sitter } from "./portrait";
import { createRoad } from "./road";
import { createScenery } from "./scenery";
import { createShots } from "./shots";
import { createSlugs, type SlugState } from "./slugs";
import { createStage } from "./stage";
import { createStunned, stunnedOf } from "./stunned";
import { createStructures } from "./structures";
import { createSwooshes } from "./swoosh";
import { FIT_ITEMS } from "./held";
import { createTelegraphs } from "./telegraph";
import { createBrutes } from "./brutes";
import { createMoles } from "./moles";
import { createThieves } from "./thieves";
import { createLobs } from "./lobs";
import { createEnemyBars } from "./enemyBars";
import { type Heavy, NO_PHASE2, type Phase2Event, type Phase2State } from "./phase2";
import { createVan, timeOfDay, type VanTimes } from "./van";
import { createWorkbench, isBenchWeapon } from "./workbench";

export interface Actor extends Omit<FarmerState, "helping"> {
  readonly slot: Slot;
  readonly look: Look;
  readonly hp: number;
  /** How far along being helped up is, from 0 to 1. */
  readonly revive: number;
  /** Which tick of a dodge, from 1 to ROLL.ticks (8 on is recovery), or 0. */
  readonly dodge: number;
  readonly sprinting: boolean;
  /** Nothing can hurt them now: early in a dodge, just hit, or downed. */
  readonly safe: boolean;
  /** The boots and belt this player wears. Missing means none. */
  readonly worn?: Worn;
  /** The knacks this player's seat has, and whether the doubled shot of a perfect dodge is in hand. */
  readonly knacks?: Mover["knacks"];
  readonly empowered?: boolean;
}

/**
 * Where an event comes from. "early" ones are this player's own, shown before the server has answered.
 * "confirmed" is the server's answer to one of those, so it has mostly been shown already.
 */
export type EventSource = "server" | "early" | "confirmed";

export interface Frame {
  readonly seconds: number;
  /** Which of the actors is this player. */
  readonly self: Slot;
  readonly phase: Phase;
  readonly focus: Point;
  readonly aim: Point | null;
  /** Meters a second this player can run right now, with this breath, these boots and this weapon. */
  readonly pace: number;
  readonly actors: readonly Actor[];
  readonly slugs: readonly SlugState[];
  readonly crows: readonly CrowState[];
  readonly structures: readonly Structure[];
  /** Levels of the crafted weapons, 0 for none. */
  readonly weapons: Farm["weapons"];
  readonly tech: Farm["tech"];
  /** Where the thing in hand would go, while building. */
  readonly build: Pointing["build"];
  /** How far away this player points, in meters. The mortar lands there. */
  readonly aimDistance: number;
  readonly tiles: readonly Tile[];
  /** The tile that a click would affect, if any. */
  readonly highlight: number | null;
  /** What the interact key would do, if anything. */
  readonly target: Pointing["target"];
  /** Seconds left in the phase right now. */
  readonly secondsLeft: number;
  /** Seconds into the day when the van comes and leaves. */
  readonly van: VanTimes;
  readonly stoves: readonly (Pot | null)[];
  readonly crate: DishCounts;
  /** This player's own seeds that reached an enemy on this screen since the last frame. Each stops there with a small puff. */
  readonly impacts: readonly Impact[];
  /** Beetles, spitters, moles, what they throw and the puddles. */
  readonly phase2?: Phase2State;
  /** Thornbushes on open ground, what lies on the farm today, and baskets of compost. Missing means none. */
  readonly thorns?: readonly Thorn[];
  readonly finds?: readonly Find[];
  /** This player can pocket another mushroom, so a thrown one is worth walking to. */
  readonly hasRoom?: boolean;
  readonly compost?: number;
  /** The land the farm owns. Missing means only the home farm. */
  readonly land?: Owned;
  /** The blueprint the turret, the kitchen and the field hold, and tiles being cleared. Missing means none. */
  readonly fitted?: Farm["fitted"];
  readonly clearing?: Farm["clearing"];
}

/** A thrown mushroom this close gets its line, in meters: the partner sees where it came down. */
const THROWN_NEAR = 7;
/** Gold motes behind a mushroom in the air, as many as this many times a fine dish gives off, so the throw is followed in the dark. */
const TOSS_MOTES = 16;
/** Seconds between swings at the weeds of a tile being cleared. */
const SWING_SECONDS = 0.42;
/** Seconds from the start of a dodge that loads the weapon until it glints: the dodge, and the moment the hands take to come back to it. */
const GLINT_WAIT = ROLL.ticks / TICK_HZ + 0.25;

/** Slugs slowed while on a glue trap are stuck in it. */
function stuckIn(crawling: readonly SlugState[], structures: readonly Structure[]): readonly SlugState[] {
  const traps = structures.filter(({ kind }) => kind === "glueTrap").map(({ square }) => squareCenter(square));
  if (traps.length === 0) return crawling;
  return crawling.map((slug) => (slug.slowed && traps.some((trap) => distance(trap, slug) <= GLUE_TRAP.reach + SLUG.radius) ? { ...slug, stuck: true } : slug));
}

/** Every slug, a bloated one with how near it is to its burst. */
function fused({ slugs, actors, structures }: Frame): readonly SlugState[] {
  const standing = actors.filter(({ downed }) => !downed);
  return slugs.map((slug) => (slug.bloated ? { ...slug, fuse: fuseOf(slug, standing, structures) } : slug));
}

/** Every enemy that carries a wound the rules gave it. */
function marked({ slugs, crows, phase2 }: Frame): readonly Marked[] {
  const all: readonly Marked[] = [...slugs, ...crows, ...(phase2?.beetles ?? []), ...(phase2?.spitters ?? []), ...(phase2?.moles ?? []).filter(({ act }) => act !== "tunnel" && act !== "dive"), ...(phase2?.harvesters ?? [])];
  return all.filter((each) => each.marked !== undefined || each.bleeding !== undefined || each.sticky !== undefined);
}

/** Long enough for every shot to land, every slug to finish dying and every stain to fade, in seconds. */
const CLEAR_SECONDS = 10;
/** Further than this, nobody can have just put something down, in meters. */
const ARM_LENGTH = 2.6;
/** Drops of slime on the ground at once. */
const SLIME_DROPS = NIGHT_MAX_SLUGS * 25;
/** Half the size of the shadow below each kind of thing, in meters. */
const SHADOW = { farmer: 0.62, slug: 0.85, crow: 0.62, tomato: 0.3, spitter: 0.8, mole: 0.85, glob: 0.25 } as const;
/** A shot off armor only nudges. */
const ARMORED_JOLT = 0.2;
/** A bolt that glances off a shell flies on at this height, in meters. */
const RICOCHET_HEIGHT = 0.6;
/** How hard a hit looks, from its damage: a seed is a tap, a bolt a shove, a mortar burst a blow. */
const hitStrength = (damage: number): number => Math.min(1.2, Math.max(0.25, damage / 22));
/** The blunderbuss's fan of seeds is drawn by `blunderbuss`; one of its shots that comes here is a slug shot's ball. */
const SHOTS: Readonly<Record<WeaponHolder, ShotLook>> = { shooter: "seed", crossbow: "bolt", mortar: "tomato", blunderbuss: "slug" };
/** What each make of turret sends off: the scarecrow its pellet, the other two what the players' own mortar and crossbow do. A rattle sends nothing. */
const TURRET_SHOTS: Readonly<Partial<Record<TurretMake, ShotLook>>> = { scarecrow: "pellet", mortar: "tomato", bolt: "bolt" };
/** A crow a rattle turned flinches as from a light hit. */
const RATTLED_JOLT = 0.5;
/** Events this close together, in milliseconds, came in one message. */
const SAME_BREATH_MS = 30;

/** A farm in full swing, for the title screen. */
const SHOW_TILES: readonly Tile[] = Array.from({ length: FIELD_COLUMNS * FIELD_ROWS }, (_, index) => ({
  ...EMPTY_TILE,
  crop: (["pumpkin", "tomato", "carrot", "carrot"] as const)[Math.floor(index / FIELD_COLUMNS)] ?? "carrot",
  grown: [4, 3, 2, 1][Math.floor(index / FIELD_COLUMNS)] ?? 1,
  watered: index % 3 !== 0,
}));
const SHOW_STOVES = COLD_STOVES;
/** What the farmers do on the title screen. */
const TITLE_WORK = {
  idle: { tool: "can", downed: false, carrying: null, chopping: null, helping: null, bigCan: false, weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 }, emptyHanded: false, rolling: false },
  waterer: { x: -1.6, z: 0.9, angle: Math.PI },
  /** From the waterer to where the title is seen from. */
  toCamera: 0.85,
  carrier: { tool: "seeds", carrying: { dish: "soup", cooked: true } },
  from: { x: 0.6, z: -3.2 },
  to: { x: 4.4, z: -8.6 },
  toward: -0.95,
  walkMs: 2_600,
  waterMs: 2_200,
} as const;

export function createScene(canvas: HTMLCanvasElement, models: Models, settings: SettingsStore) {
  const stage = createStage(canvas);
  const ground = createGround();
  const omens = createOmens(models, ground.danger);
  const scenery = createScenery(models, (byWay) => omens.plant(byWay));
  const field = createField(models, (at) => {
    effects.glint(at);
  });
  const garden = createGarden(models, {
    steam: (at) => {
      effects.steam(at);
    },
    glint: (at) => {
      effects.shine(at);
    },
    scent: (from, to) => {
      effects.scent(from, to);
    },
    landed: (at) => {
      effects.scuff(at, "scuff");
    },
    flying: ({ x, z, up }, seconds) => {
      effects.fine(barrel.set(x, up, z), TOSS_MOTES, seconds);
    },
  });
  let grown: { tiles: readonly Tile[]; thorns: readonly Thorn[] } = { tiles: [], thorns: [] };
  const bonds = createBonds((from, to) => {
    effects.bond(tileCenter(from), tileCenter(to));
  });
  const slime = createDecals(puddle(), SLIME_DROPS);
  const slugs = createSlugs(models, slime);
  const crows = createCrows(models);
  const aloft = createAloft();
  const brutes = createBrutes(models);
  const moles = createMoles(models, slime, (at) => {
    effects.dig(at);
  });
  /** Where a beetle, a spitter or a mole is drawn. */
  const heavyAt = (kind: Heavy, id: number): Point | null => (kind === "mole" ? moles.at(id) : brutes.at(kind, id));
  const thieves = createThieves(models, {
    dust: (at) => {
      effects.scuff(at, "scuff");
    },
    glint: (at) => {
      effects.twinkle(at);
    },
  });
  const lobs = createLobs(models);
  const bars = createEnemyBars();
  const shots = createShots(models);
  const kitchen = createKitchen(models);
  const van = createVan(models);
  const gates = createGates(models);
  const glow = createGlow();
  const shadows = createBlobShadows();
  const pings = createPings();
  const portrait = createPortrait(models);
  const preview = createBuildPreview(models);
  const aimMark = createAimMark();
  const ownMark = createOwnMark();
  const glass = createGlass(models);
  const telegraphs = createTelegraphs();
  const stunned = createStunned();
  const cropRings = createCropRings((at) => {
    effects.popped(at);
  });
  const farmerIn = (slot: Slot, look: Look): Farmer =>
    createFarmer(models.farmerOf(look), (spot, kind) => {
      effects.scuff(spot, kind, effects.knacks.isFlowing(slot));
    });
  const farmers: Record<Slot, Farmer> = { 0: farmerIn(0, DEFAULT_LOOKS[0]), 1: farmerIn(1, DEFAULT_LOOKS[1]) };
  const people = PLAYER_SLOTS.map((slot) => ({ slot, feels: createPain(), step: createStep() }));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const lying = createLying();
  const swooshes = createSwooshes((slot) => farmers[slot].root.position);
  const hands = (slot: Slot, target: Vector3) => target.copy(farmers[slot].hands.at());
  const muzzle = (slot: Slot, target: Vector3) => farmers[slot].muzzle(target);
  const effects = createEffects({
    ...{ models, hands, muzzle },
    turretMuzzle: (turret, target) => structures.turret(turret)?.muzzle(target) ?? null,
    crowAt: crows.at,
    enemyAt: heavyAt,
    aloftAt: (id) => (aloft.has(id) ? enemyAt(id) : null),
    ownSpot: () => (self === null ? null : farmers[self].root.position),
    canShake: () => settings.get().shake && !calm.matches,
    canFreeze: () => !calm.matches,
  });
  const structures = createStructures(models, { chewed: effects.chew, spray: effects.spray, items: kitchen.items });
  const farm4 = createFarm4(kitchen.items, {
    hands,
    caught: (at, material) => {
      effects.caught(at, material);
    },
    weeding: (at, seconds) => {
      effects.weeding(at, seconds);
    },
    bleed: (at, seconds) => {
      effects.bleed(at, seconds);
    },
  });
  /** Seconds until each farmer clearing a tile swings again. */
  const swings: Record<Slot, number> = { 0: 0, 1: 0 };
  /** Seconds until each farmer's weapon glints. 0 or less: nothing to come. */
  const glints: Record<Slot, number> = { 0: 0, 1: 0 };
  const workbench = createWorkbench(models, { hands, onTaken: effects.twinkle });
  const barrel = new Vector3();
  const pests: (Point & { readonly eating: boolean })[] = [];
  let self: Slot | null = null;
  let walkersHaveShadows = false;
  let landDrawn = "";

  /** The farm as it is with this land: at once on coming to a farm, and as an event one sees when land is bought. */
  function showLand(land: Owned, instant: boolean): void {
    const key = landKey(land);
    if (key === landDrawn) return;
    landDrawn = key;
    scenery.setLand(land, instant);
    ground.setLand(land, instant);
    stage.setLand(land);
    for (const spot of gates.setLand(land, instant)) effects.scuff(spot, "dust");
  }
  showLand(HOME_ONLY, true);

  let lastActors: readonly Actor[] = [];
  /** What shapes this player's own farmer, as last drawn on a farm. The mirror and the title have no farm to ask. */
  let ownSkills: Farm["skills"] | undefined;
  let lastFitted: Farm["fitted"] | undefined;
  let lastPhase: Phase | null = null;
  /** When a beetle last ran into something, on the page's clock. */
  let rammedAt = -Infinity;

  stage.add(ground.mesh, createRoad(), ...scenery.objects, gates.group, omens.group, field.group, garden.mesh, slime.mesh, slugs.group, crows.group, brutes.group, moles.group, thieves.group, ...lobs.meshes, shots.group);
  stage.add(kitchen.group, workbench.mesh, structures.group, van.group, glow.group, shadows.mesh, effects.group, preview.group, aimMark.mesh, ownMark.mesh, pings.group, telegraphs.mesh, stunned.mesh, bars.mesh, cropRings.mesh, lying.mesh, swooshes.group);
  for (const { root } of Object.values(farmers)) {
    root.visible = false;
    stage.add(root);
  }
  const worn: Record<Slot, Look> = { ...DEFAULT_LOOKS };
  /** Puts other clothes, or another body, on a farmer, who stays where they are. Costs a few milliseconds, so only when the look changed. */
  function wear(slot: Slot, wanted: Look): void {
    const look = models.wearable(wanted);
    if (look === worn[slot] || String(look) === String(worn[slot])) return;
    worn[slot] = look;
    const before = farmers[slot];
    const farmer = farmerIn(slot, look);
    farmer.root.visible = before.root.visible;
    farmer.root.position.copy(before.root.position);
    before.dispose();
    stage.add(farmer.root);
    farmers[slot] = farmer;
  }
  const suggested = stage.suggestedQuality();
  if (suggested) settings.suggest({ quality: suggested });
  settings.watch(({ quality }) => {
    stage.setQuality(quality);
    walkersHaveShadows = quality !== "low";
  });
  stage.prepare();

  /** What was hit flinches, or dies. */
  function strike({ type, enemy, id, angle, damage, to }: Extract<GameEvent, { type: "hit" | "killed" }>): void {
    // The others have pictures of their own, through reactPhase2.
    if (enemy !== "slug" && enemy !== "crow" && enemy !== "harvester") return;
    const kind = enemy === "slug" ? slugs : enemy === "crow" ? crows : thieves;
    if (type === "hit") kind.hit(id, angle, hitStrength(damage));
    else kind.kill(id, angle, to);
  }

  /** What the farmers, the pests and the things that were built do about an event. Effects come on top. */
  function act(event: GameEvent): void {
    switch (event.type) {
      case "blocked":
        effects.stopped(event);
        break;
      case "shot":
        effects.combat.fired(event.slot);
        if (event.weapon === "shooter") farmers[event.slot].gesture("Gun_Shoot");
        farmers[event.slot].kick(event.weapon);
        break;
      case "swung":
        effects.combat.fired(event.slot);
        farmers[event.slot].kick("wobbler");
        swooshes.show(event.slot, event.angle, farmers[event.slot].swungFrom());
        break;
      case "hit":
      case "killed":
        strike(event);
        break;
      case "repaired":
        structures.mend(event.square);
        break;
      case "broken":
        structures.burst(event.square);
        break;
      case "sprinkled":
        structures.sprinkle(event.square);
        break;
      case "rattled":
        rattle(event);
        break;
      // A beetle that ran into a turret says so first and in the same breath: that one is stopped by the blow, and no slime lies on it.
      case "crashed":
        rammedAt = performance.now();
        break;
      case "jammed":
        structures.turret(event.turret)?.jam(performance.now() - rammedAt > SAME_BREATH_MS);
        break;
      case "crafted":
        workbench.craft(event.recipe, event.slot);
        break;
      // Outside the morning a weapon is fitted only by the free pick at the bench: it comes up changed, as when it was made.
      case "fitted":
        if (lastPhase !== "morning" && isBenchWeapon(event.holder)) workbench.craft(event.holder, event.slot);
        break;
      case "pinged":
        pings.add(event);
        break;
      case "eaten":
        slugs.burp(tileCenter(event.tile));
        cropRings.gone(event.tile);
        break;
      case "popped":
        slugs.pop(event.id);
        break;
      case "thrownOff":
        cropRings.burst(event.tile);
        if (event.enemy !== "mole") aloft.toss(event.id);
        if (event.enemy === "slug") slugs.toss(event.id);
        if (event.enemy === "harvester") thieves.toss(event.id);
        break;
      case "tossed":
        garden.tossed(event, event.to);
        farmers[event.slot].gesture("Interact");
        break;
      case "gained":
        // A turret's kill was earned by no one, so it goes to whoever stands nearest.
        farm4.gained(event.material, event, event.slot ?? nearest(event, lastActors)?.slot ?? self ?? 0);
        break;
      case "pricked":
        garden.pricked(event, grown);
        break;
      case "stole":
        effects.snatch(event.tile);
        cropRings.gone(event.tile);
        break;
      case "dropped":
        effects.rescue(event.crop, self ?? 0, crows.at(event.id) ?? new Vector3(event.x, event.thief ? 0.5 : 1, event.z), event.thief !== undefined);
        break;
      case "revived":
        farmers[event.slot].cheer();
        effects.knacks.revived(event.slot);
        break;
      case "hurt":
        if (event.stood) effects.combat.stood(() => farmers[event.slot].root.position, event.slot === self);
        break;
      case "planted":
        bonds.planted(event.tile);
        farmers[event.slot].hands.work();
        break;
      case "watered":
        farmers[event.slot].hands.work();
        break;
      case "burnt":
        kitchen.burn(event.stove);
        break;
      case "harvested":
      case "refilled":
      case "cooking":
      case "taken":
      case "delivered":
      case "placed":
      case "pickedUp":
        farmers[event.slot].gesture("Interact");
        break;
    }
  }

  /** On the title screen: one farmer waters a plot, the other carries soup to the kitchen and back. */
  function showFarmersAtWork(now: number, seconds: number, isChoosing: boolean): void {
    const walked = (Math.sin(now / TITLE_WORK.walkMs) + 1) / 2;
    const shown = [
      { ...TITLE_WORK.waterer, x: TITLE_WORK.waterer.x, z: TITLE_WORK.waterer.z, ...(isChoosing && { angle: TITLE_WORK.toCamera }), skills: ownSkills },
      { ...TITLE_WORK.carrier, x: TITLE_WORK.from.x + (TITLE_WORK.to.x - TITLE_WORK.from.x) * walked, z: TITLE_WORK.from.z + (TITLE_WORK.to.z - TITLE_WORK.from.z) * walked, angle: Math.cos(now / TITLE_WORK.walkMs) > 0 ? TITLE_WORK.toward : TITLE_WORK.toward + Math.PI },
    ];
    shown.forEach((state, index) => {
      const slot: Slot = index === 0 ? 0 : 1;
      farmers[slot].root.visible = true;
      farmers[slot].update({ ...TITLE_WORK.idle, ...state }, () => hands(slot, new Vector3()), seconds);
    });
    if (!isChoosing && Math.floor(now / TITLE_WORK.waterMs) !== Math.floor((now - seconds * 1000) / TITLE_WORK.waterMs)) farmers[0].gesture("Interact");
  }

  /** Sends off the picture of a shot. */
  function fire(event: GameEvent): void {
    if (event.type === "shot") {
      muzzle(event.slot, barrel);
      shots.add(SHOTS[event.weapon], event.slot, event, event.distance, barrel);
    } else if (event.type === "turretShot") {
      const turret = structures.turret(event.turret);
      if (!turret) return;
      turret.shoot(event.angle);
      turret.muzzle(barrel);
      const look = TURRET_SHOTS[event.make ?? "scarecrow"];
      if (look) shots.add(look, null, event, event.distance, barrel, true);
    }
  }

  /** A rattle whirls toward the crow it claps at, and the crow starts away from it. */
  function rattle({ turret, crow, x, z }: Extract<GameEvent, { type: "rattled" }>): void {
    const flying = crows.at(crow);
    const angle = flying ? Math.atan2(flying.z - z, flying.x - x) : 0;
    structures.turret(turret)?.shoot(angle);
    crows.hit(crow, angle, RATTLED_JOLT);
  }

  /** Beetles, spitters and the new moves. */
  function reactPhase2(event: Phase2Event): void {
    effects.combat.react(event, "slot" in event && event.slot === self);
    switch (event.type) {
      case "struck":
        if (event.enemy === "mole") moles.hit(event.id, event.angle, hitStrength(event.damage));
        else brutes.hit(event.enemy, event.id, event.angle, event.armored ? ARMORED_JOLT : hitStrength(event.damage));
        bars.hit(event.enemy, event.id);
        break;
      case "felled":
        if (event.enemy === "mole") moles.kill(event.id, event.angle, event.finished, event.to);
        else brutes.kill(event.enemy, event.id, event.angle, event.finished, event.to);
        break;
      case "finish":
        farmers[event.slot].finish();
        break;
      case "perfectDodge":
        effects.combat.halo(farmers[event.slot].root.position);
        break;
      case "ricochet": {
        const angle = Math.atan2(event.to.z - event.from.z, event.to.x - event.from.x);
        barrel.set(event.from.x, RICOCHET_HEIGHT, event.from.z);
        shots.add(event.seed ? "seed" : "bolt", null, { ...event.from, angle }, Math.hypot(event.to.x - event.from.x, event.to.z - event.from.z), barrel);
        break;
      }
      default:
        break;
    }
  }

  /** The blunderbuss goes off: a fan of pumpkin seeds from the barrel, a flash, smoke and a kick. */
  function blunderbuss(slot: Slot, { x, z, angle }: Point & { readonly angle: number }, level: number): void {
    const seeds = (BLUNDERBUSS.levels[level - 1] ?? BLUNDERBUSS.levels[0]).seeds;
    muzzle(slot, barrel);
    for (const way of spread(angle, seeds)) {
      shots.add("pumpkin", slot, { x, z, angle: way }, BLUNDERBUSS.range * (0.85 + Math.random() * 0.15), barrel);
    }
    effects.combat.blunderbuss(slot, slot === self);
    farmers[slot].kick("blunderbuss");
  }

  /** What the interact key would use, or a click would pick up, as something to draw a line around. */
  function outlined({ target, build, finds = [], hasRoom, focus }: Pick<Frame, "target" | "build" | "finds" | "hasRoom" | "focus">): Outlined | null {
    if (build?.click === "pickUp") return structures.outlineAt(build.square);
    switch (target?.kind) {
      case "chop":
        return kitchen.set.board;
      case "cook":
      case "take":
        return kitchen.set.stoves[target.stove] ?? null;
      case "deliver":
        return kitchen.set.crate;
      case "refill":
        return scenery.well;
      case "harvest":
        return field.ripeAt(target.tile);
      case "craft":
        return workbench.outline;
      case "find": {
        const find = finds.find((each) => each.id === target.id);
        return find ? garden.outlineAt(find) : null;
      }
      default: {
        // A thrown mushroom needs no key, so its line says that walking there is enough.
        const thrown = hasRoom ? nearest(focus, finds.filter(isThrown)) : undefined;
        return thrown && distance(focus, thrown) < THROWN_NEAR ? garden.outlineAt(thrown) : null;
      }
    }
  }

  /** Where someone lies who is being helped up by this farmer, if anyone. */
  function helpedBy(actor: Actor, actors: readonly Actor[]): Point | null {
    return (!actor.downed && actors.find((each) => each !== actor && each.downed && each.revive > 0)) || null;
  }

  /** The hands of whoever stands closest to a place. */
  function handsNear(actors: readonly Actor[], place: Point): Vector3 | null {
    const closest = nearest(place, actors);
    if (!closest || distance(place, closest) > ARM_LENGTH) return null;
    return farmers[closest.slot].hands.at();
  }

  /** Where food in someone's hands came from: the closest stove, or the cutting board. */
  function sourceOf(actor: Actor, cooked: boolean): Vector3 {
    const { x, z } = (cooked ? nearest(actor, KITCHEN.stoves) : undefined) ?? KITCHEN.board;
    return new Vector3(x, 1, z);
  }

  /** What a blueprint adds: dust where a spring stock throws its farmer back, a shove of air off a grumpy turret. */
  function fittedLook(event: GameEvent): void {
    if (event.type === "thrown") effects.scuff(event, "scuff");
    else if (event.type === "turretShot" && lastFitted?.turret === "grumpy") effects.shove(event, event.angle);
  }

  /** A farmer clearing a tile swings at the weeds, again and again. */
  function swing(slot: Slot, clearing: readonly Clearing[], seconds: number): void {
    swings[slot] -= seconds;
    if (!clearing.some((each) => each.slot === slot) || swings[slot] > 0) return;
    swings[slot] = SWING_SECONDS;
    farmers[slot].gesture("Interact");
  }

  /** The glint of a weapon that a dodge loaded, when its time has come. */
  function glint(slot: Slot, seconds: number): void {
    if (glints[slot] <= 0) return;
    glints[slot] -= seconds;
    if (glints[slot] > 0) return;
    muzzle(slot, barrel);
    effects.loaded(barrel);
  }

  /** Where a slug, crow or harvester pest is drawn right now. */
  const enemyAt = (id: number): Point | null => slugs.at(id) ?? crows.at(id) ?? thieves.at(id);

  /** Patches below whoever flies, and below everyone when there are no real shadows. */
  function castPatches(actors: readonly Actor[], crawling: readonly SlugState[], phase2: Phase2State): void {
    shadows.clear();
    brutes.eachSpitter((at) => {
      shadows.put(at, SHADOW.spitter);
    });
    lobs.eachGlob((at) => {
      shadows.put(at, SHADOW.glob);
    }, phase2);
    crows.eachSpot((at) => {
      shadows.put(at, SHADOW.crow);
      // Twice, so it is darker than a farmer's and easy to follow.
      shadows.put(at, SHADOW.crow * 0.7);
    });
    for (const at of shots.lobbed()) shadows.put(at, SHADOW.tomato);
    if (walkersHaveShadows) return;
    for (const actor of actors) shadows.put(actor, SHADOW.farmer);
    for (const slug of crawling) shadows.put(slug, SHADOW.slug);
    for (const mole of phase2.moles) shadows.put(mole, SHADOW.mole);
  }

  return {
    groundAt: stage.groundAt,
    leaveTitle(): void {
      kitchen.reset();
      // The next farm's land is drawn at once on its first frame, not bought before one's eyes.
      landDrawn = "";
      stage.leaveTitle();
    },
    screenAt: stage.screenAt,

    /** Draws a farmer's picture on the skill page, in the clothes they have on. Before the farm's own frame, as for `drawInto`. */
    drawPortrait(into: HTMLCanvasElement, sitter: Sitter, seconds: number): void {
      // Just opened, its page may not have been laid out yet.
      if (into.width === 0 || into.height === 0) return;
      portrait.update(sitter, worn[sitter.slot], into.width / into.height, seconds);
      stage.drawInto(into, portrait.scene, portrait.eye);
    },

    /** Draws the farmer in the mirror into its glass, in this player's own body. Before the farm's own frame, which goes over the corner this one is drawn in. */
    drawGlass(into: HTMLCanvasElement, look: Look, seconds: number): void {
      // Just opened, its page may not have been laid out yet.
      if (into.width === 0 || into.height === 0) return;
      glass.update({ look, tree: ownSkills?.[0] ?? EMPTY_TREE }, into.width / into.height, calm.matches, seconds);
      stage.drawInto(into, glass.scene, glass.eye);
    },

    /** Clears away the farm that was just left, so the title has the stage to itself. */
    enterTitle(): void {
      for (const { root } of Object.values(farmers)) root.visible = false;
      for (const pest of [slugs, crows]) {
        // Whoever is still here leaves first, and then is gone.
        pest.update([], CLEAR_SECONDS);
        pest.update([], CLEAR_SECONDS);
      }
      // The title never draws a night, so nothing else would take its beetles, globs, warnings, bars and red glow away.
      brutes.update([], [], CLEAR_SECONDS);
      // The first sends them under, and the second clears their mounds away.
      moles.update([], CLEAR_SECONDS);
      moles.update([], CLEAR_SECONDS);
      thieves.update([], () => 0, CLEAR_SECONDS);
      lobs.update(NO_PHASE2);
      bars.update(NO_PHASE2, heavyAt, CLEAR_SECONDS);
      telegraphs.update([], CLEAR_SECONDS);
      omens.update("day", CLEAR_SECONDS);
      ground.tick(0, 0);
      // The first lands every bolt, and the second takes the ones stuck in the ground.
      shots.update(CLEAR_SECONDS, []);
      shots.update(CLEAR_SECONDS, []);
      slime.update(CLEAR_SECONDS);
      effects.wipe();
      for (const part of [structures, preview, pings, workbench, aimMark, ownMark, farm4, cropRings, stunned, lying, swooshes]) part.reset();
      shadows.clear();
      showLand(HOME_ONLY, true);
      stage.enterTitle();
    },

    /** Shows something that just happened. */
    react(event: GameEvent, source: EventSource = "server"): void {
      // Nothing is drawn in a hidden tab, so all of it would go off at once on coming back.
      if (document.hidden) return;
      // Own shots fly at once; the server's copy of one is not drawn again.
      if (source !== "confirmed") fire(event);
      // Own seeds already stopped where they met an enemy on this screen.
      const isOwn = "slot" in event && event.slot === self;
      if ((event.type === "hit" || event.type === "killed") && !isOwn) shots.stop(event.slot, event);
      if (event.type === "burst") shots.burst(event.slot, event);
      if (source === "confirmed") return;
      // Effects first, while whatever died or broke is still where it was.
      effects.react(event, "slot" in event && event.slot === self);
      fittedLook(event);
      omens.react(event);
      act(event);
    },

    reactPhase2,
    blunderbuss,
    /** Tumble load: the dodge that just began loads the weapon, whose barrel glints once it is back in the hands. */
    loaded(slot: Slot): void {
      glints[slot] = GLINT_WAIT;
    },

    render(frame: Frame): void {
      const { seconds, phase, secondsLeft, stoves, crate } = frame;
      lastPhase = phase;
      const land = frame.land ?? HOME_ONLY;
      showLand(land, landDrawn === "");
      const actors: Actor[] = [];
      ({ self } = frame);
      ownSkills = frame.actors.find(({ slot }) => slot === self)?.skills;
      for (const impact of frame.impacts) {
        // A seed stopped by something in its way ends there by itself; stopping another would take the wrong one.
        if (impact.id !== null) shots.stop(self, impact);
        effects.scuff(impact, "scuff");
      }
      kitchen.begin(seconds);
      for (const { slot, feels, step } of people) {
        const known = frame.actors.find((each) => each.slot === slot);
        if (known) wear(slot, known.look);
        const farmer = farmers[slot];
        if (known && !farmer.root.visible) {
          farmer.reset();
          step.reset();
        }
        farmer.root.visible = known !== undefined;
        if (!known) continue;
        const helping = helpedBy(known, frame.actors);
        const spot = known.chopping ? spotAtBoard(known) : helping && spotBeside(known, helping);
        const actor = { ...known, ...step.update(known, spot, seconds), lift: liftOver(known, frame.structures) };
        actors.push(actor);
        farmer.update({ ...actor, helping }, (cooked) => sourceOf(actor, cooked), seconds);
        farmer.hands.draw(kitchen.items);
        farmer.dress(kitchen.items, known.worn);
        const smoke = farmer.smoke();
        if (smoke > 0) {
          muzzle(slot, barrel);
          effects.smoulder(barrel, smoke, seconds);
        }
        swing(slot, frame.clearing ?? [], seconds);
        glint(slot, seconds);
        const fine = known.carrying?.bonus ?? 0;
        if (fine > 0) effects.fine(hands(slot, barrel), fine, seconds);
        if (!feels(actor.hp, seconds)) continue;
        farmer.hurt();
        effects.hurt(slot, slot === self);
      }
      const phase2 = frame.phase2 ?? NO_PHASE2;
      pests.length = 0;
      for (const slug of frame.slugs) pests.push({ ...slug, eating: slug.act === "eat" });
      for (const crow of frame.crows) pests.push({ ...crow, eating: crow.act === "peck" });
      for (const thief of phase2.harvesters) pests.push({ ...thief, eating: thief.act === "take" });
      for (const pest of pests) {
        const tile = pest.eating ? tileAt(pest) : null;
        if (tile !== null) field.shiver(tile);
      }
      for (const slug of frame.slugs) {
        const tile = slug.act === "eat" ? tileAt(slug) : null;
        // The meal comes with every tick of it; the time spent eating stands in for a slug drawn without one.
        if (tile !== null) field.bite(tile, Math.max(slug.meal ?? 0, slug.since) / SLUG.eatSeconds);
      }
      for (const { act: doing, goal } of frame.phase2?.moles ?? []) if (doing === "blink" && goal && "tile" in goal) field.shiver(goal.tile);
      bonds.update(frame.tiles, seconds);
      grown = { tiles: frame.tiles, thorns: frame.thorns ?? [] };
      garden.update({ ...grown, finds: frame.finds ?? [], compost: frame.compost ?? 0, enemies: frame.slugs }, seconds);
      lying.update(kitchen.items, (frame.finds ?? []).filter(isDrop), seconds, calm.matches);
      swooshes.update(seconds);
      field.update(frame.tiles, frame.highlight, seconds, land);
      stoves.forEach((pot, index) => {
        const stove = KITCHEN.stoves[index];
        if (pot?.bonus && stove) effects.fine(barrel.set(stove.x, 1.3, stove.z), pot.bonus, seconds);
      });
      effects.knacks.update(actors, frame.structures, seconds);
      const passed = effects.update({ seconds, actors, pests });
      aloft.update(passed);
      slugs.update(stuckIn(fused(frame), frame.structures), passed);
      crows.update(frame.crows, passed);
      brutes.update(phase2.beetles, phase2.spitters, passed);
      moles.update(phase2.moles, passed);
      thieves.update(phase2.harvesters, (at) => liftOver(at, frame.structures), passed);
      lobs.update(phase2);
      bars.update(phase2, heavyAt, seconds);
      telegraphs.update(frame.crows, seconds, phase2, frame.slugs);
      cropRings.update(takings({ ...frame, moles: phase2.moles, harvesters: phase2.harvesters }), seconds);
      // The boot is only for someone on their feet.
      const runner = actors.find((each) => each.slot === self && !each.downed);
      stunned.update(stunnedOf(frame.slugs.filter(({ id }) => !aloft.has(id)), phase2), runner ? { ...runner, pace: frame.pace } : null, solidsOf(frame), seconds);
      slime.update(passed);
      // Never held back by a kill, because the server's shots are not either.
      shots.update(seconds, frame.crows);
      for (const at of shots.lobbed()) effects.drip(at, seconds);
      const turretFit = frame.fitted?.turret;
      structures.update(frame.structures, frame.slugs, stage.lamps(), seconds, turretFit ? FIT_ITEMS[turretFit] : null, [...phase2.beetles, ...phase2.spitters, ...phase2.harvesters]);
      lastActors = actors;
      lastFitted = frame.fitted;
      farm4.update({ tiles: frame.tiles, land: frame.land, fitted: frame.fitted, clearing: frame.clearing ?? [], enemies: marked(frame), secondsLeft: frame.secondsLeft }, seconds);
      workbench.update(kitchen.items, seconds);
      preview.update(frame.build, seconds);
      aimMark.update(frame, seconds);
      ownMark.update({ self: frame.self, actors }, seconds);
      pings.update(enemyAt, seconds);
      castPatches(actors, frame.slugs, phase2);
      scenery.update(phase === "night", seconds);
      van.update(timeOfDay(phase, secondsLeft), seconds, frame.van);
      gates.update(van.group.visible, stage.lamps(), seconds);
      ground.tick(seconds, stage.lamps());
      omens.update(phase, seconds);
      kitchen.update(
        {
          isQuick: frame.tech.quickStove > 0,
          stoves,
          crate,
          chopping: actors.find(({ chopping }) => chopping)?.chopping ?? null,
          vanIsThere: van.group.visible,
          lamps: stage.lamps(),
          handsNear: (place) => handsNear(actors, place),
          north: frame.land?.north ?? false,
          fit: frame.fitted?.kitchen ?? null,
          chopper: actors.find(({ chopping }) => chopping) ?? null,
        },
        seconds,
      );
      glow.update(outlined(frame), seconds);
      const partner = frame.actors.find(({ slot }) => slot !== frame.self) ?? null;
      stage.render(frame.focus, frame.aim, partner, phase, seconds, effects.shake());
    },

    /** `looks` are the player's own and their partner's to be. While a look is chosen, the farmer who wears it turns to be looked at. */
    renderTitle(now: number, seconds: number, looks: Readonly<Record<Slot, Look>>, isChoosing: boolean): void {
      // Nothing has put a shadow patch yet on the first title, and an empty patch list draws them all at the farm's middle.
      shadows.clear();
      field.update(SHOW_TILES, null, seconds);
      garden.update({ tiles: SHOW_TILES, thorns: [], finds: [], compost: 1, enemies: [] }, seconds);
      scenery.update(false, seconds);
      kitchen.begin(seconds);
      kitchen.update({ stoves: SHOW_STOVES, crate: NO_DISHES, chopping: null, vanIsThere: false, isQuick: false, lamps: 0, handsNear: () => null }, seconds);
      van.update(timeOfDay("morning", 0), seconds);
      gates.update(false, 0, seconds);
      for (const slot of PLAYER_SLOTS) wear(slot, looks[slot]);
      showFarmersAtWork(now, seconds, isChoosing);
      glow.update(null, seconds);
      // Lets whatever was still flying when a farm was left come down.
      effects.update({ seconds, actors: [], pests: [] });
      stage.renderOrbit(now, seconds);
    },
  };
}

export type GameScene = ReturnType<typeof createScene>;
