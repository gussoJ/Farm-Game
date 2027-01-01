// What the four knacks of aim do on the farm (docs/SKILLS.md, section 3), for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { NEW_BOOK } from "./book";
import { stepCombat } from "./combat";
import { count } from "./counting";
import { EMPTY_TREE, type KnackId } from "./skills";
import { type Farm, type GameEvent, NO_OUTFIT, type Player, type Slot, type Slug, type World } from "./state";
import { aBeetle, aSlug, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { BLUEPRINT_EFFECTS, BLUNDERBUSS, CROSSBOW, KNOCKBACK, MORTAR, PERFECT, ROLL, SHOOTER, SKILLS, TICK_HZ, WEAK_DAMAGE } from "./tuning";

const SEATS: readonly Slot[] = [0, 1];
const AMMO = { carrot: 50, tomato: 50, pumpkin: 50, mushroom: 0 } as const;
const HERE = { x: 0, z: -5, angle: 0 } as const;
const FAR = { x: 11, z: 11 } as const;

/** The farm's trees with this knack in one seat, and nothing in the other. */
const knowing = (slot: Slot, knack: KnackId): Pick<Farm, "skills"> => {
  const tree = { ...EMPTY_TREE, knacks: [knack] };
  return { skills: slot === 0 ? [tree, EMPTY_TREE] : [EMPTY_TREE, tree] };
};
/** A quiet night with every weapon at `level`: one seat's player as told, and the partner out of the way. */
const nightFor = (slot: Slot, player: Partial<Player>, farm: Partial<Farm>, level = 1): World => {
  const armed = { ...QUIET_NIGHT, weapons: { crossbow: level, mortar: level, blunderbuss: level }, byproducts: AMMO, ...farm };
  const own = { ...HERE, ...player };
  return testWorld({ farm: armed, ...(slot === 0 ? { one: own, two: FAR } : { one: FAR, two: own }) });
};
const ofType = <T extends GameEvent["type"]>(world: World, type: T) => world.events.filter((event): event is GameEvent & { readonly type: T } => event.type === type);
const tap = (world: World, slot: Slot) => applyAction(applyAction(world, slot, { type: "shoot", down: true }), slot, { type: "shoot", down: false });

/** Only the fight goes on: shots fly and marks run out, while pests stand where they are. */
function fight(start: World, seconds: number): World {
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) {
    const fought = stepCombat(now, 1 / TICK_HZ);
    now = { ...fought, farm: { ...fought.farm, secondsLeft: fought.farm.secondsLeft - 1 / TICK_HZ } };
  }
  return now;
}

describe.each(SEATS)("in seat %i", (slot) => {
  const partner: Slot = slot === 0 ? 1 : 0;

  describe("Tumble load bends: the wait between shots runs on through a dodge", () => {
    /** Ticks from the first shot of a held trigger to the second, when a dodge begins with that first shot. `perfect`: something missed the player as the dodge began, as past.ts then says. */
    function ticksBetween(tool: "crossbow" | "mortar" | "blunderbuss", skills: Pick<Farm, "skills">, { perfect = true, thrown = false } = {}): number {
      let world = applyAction(nightFor(slot, { tool }, skills), slot, { type: "shoot", down: true });
      world = run(world, 1 / TICK_HZ);
      world = thrown
        ? { ...world, players: world.players.map((each) => (each.slot === slot ? { ...each, roll: 1, thrown: true, input: { x: -1, z: 0 } } : each)) }
        : applyAction(world, slot, { type: "roll", x: 0, z: 1, seq: 1 });
      for (let tick = 1; tick < 100; tick += 1) {
        world = run(world, 1 / TICK_HZ);
        if (tick === 2 && perfect) world = { ...world, players: world.players.map((each) => (each.slot === slot ? { ...each, empowered: PERFECT.seconds } : each)) };
        if (ofType(world, "shot").length === 2) return tick;
      }
      return Infinity;
    }

    test.each(["mortar", "blunderbuss", "crossbow"] as const)("a %s still being loaded is ready on the tick a perfect dodge ends", (tool) => {
      expect(ticksBetween(tool, knowing(slot, "tumbleLoad"))).toBe(ROLL.ticks);
    });

    test("a dodge that nothing was dodged with loads nothing, or shoot, dodge, shoot would fire a mortar half again as often", () => {
      expect(ticksBetween("mortar", knowing(slot, "tumbleLoad"), { perfect: false })).toBe(28);
    });

    test("without it, or with only the partner knowing it, the wait goes on after the dodge", () => {
      expect(ticksBetween("mortar", {} as Pick<Farm, "skills">)).toBe(28);
      expect(ticksBetween("mortar", knowing(partner, "tumbleLoad"))).toBe(28);
    });

    test("a spring stock's throw is no dodge and loads nothing", () => {
      expect(ticksBetween("mortar", knowing(slot, "tumbleLoad"), { thrown: true })).toBe(28);
    });
  });

  describe("Spotter bends: only the marker blueprint marks a pest for the partner", () => {
    const marker = { outfit: { ...NO_OUTFIT, blueprints: ["marker"], fitted: { ...NO_OUTFIT.fitted, shooter: "marker" } } } as const;
    /** A tough slug three meters off, flat after its lunge, and both players beside each other with the Seed Shooter. */
    const flat = (farm: Partial<Farm>, act: Slug["act"] = "recover") => {
      const world = nightFor(slot, { tool: "shooter" }, { slugs: [aSlug({ x: 3, z: HERE.z, hp: 500, maxHp: 500, act })], ...farm });
      return { ...world, players: world.players.map((each) => (each.slot === slot ? each : { ...each, ...HERE, z: HERE.z + 0.01, tool: "shooter" as const })) };
    };
    const shotBy = (world: World, who: Slot) => fight(tap({ ...world, events: [] }, who), 0.4);
    const damageBy = (world: World, who: Slot) => ofType(shotBy(world, who), "hit")[0]?.damage;
    const WEAK_SEED = SHOOTER.damage * WEAK_DAMAGE;

    test("a hit on a weak point marks it for 4 s, says so once, and only the partner's shots do a fifth more", () => {
      const marked = shotBy(flat(knowing(slot, "spotter")), slot);

      expect(ofType(marked, "tagged")).toEqual([expect.objectContaining({ enemy: "slug", id: 1, by: slot, seconds: 4 })]);
      expect(ofType(shotBy(marked, slot), "tagged")).toEqual([]);
      expect(damageBy(marked, partner)).toBeCloseTo(WEAK_SEED * 1.2, 9);
      expect(damageBy(marked, slot)).toBe(WEAK_SEED);
      expect(damageBy(fight(marked, 4), partner)).toBe(WEAK_SEED);
    });

    test("a hit anywhere else marks nothing, and neither does the partner's on a weak point", () => {
      expect(ofType(shotBy(flat(knowing(slot, "spotter"), "crawl"), slot), "tagged")).toEqual([]);
      expect(ofType(shotBy(flat(knowing(slot, "spotter")), partner), "tagged")).toEqual([]);
    });

    test("with the marker blueprint too it is one mark: a second hit starts it again and never adds a share", () => {
      const both = flat({ ...knowing(slot, "spotter"), ...(slot === 0 ? marker : {}), ...(slot === 1 ? { second: { ...testWorld().farm.second, ...marker } } : {}) });
      const once = shotBy(both, slot);
      const twice = shotBy(fight(once, 2), slot);

      expect(damageBy(twice, partner)).toBeCloseTo(WEAK_SEED * 1.2, 9);
      // Four seconds from the first hit its mark is over, and the second's is not.
      expect(damageBy(fight(twice, 2), partner)).toBeCloseTo(WEAK_SEED * 1.2, 9);
    });
  });

  describe("Sharp shot bends: armor lets a tenth of a seed and three tenths of a bolt through", () => {
    const slugShot = { ...NO_OUTFIT, blueprints: ["slugShot"], fitted: { ...NO_OUTFIT.fitted, blunderbuss: "slugShot" } } as const;
    /** One shot into the front of a beetle three meters off, by a player whose next shot is doubled or not. */
    function intoArmor(tool: "shooter" | "crossbow" | "blunderbuss", skills: Partial<Farm>, empowered: number, outfit: Partial<Farm> = {}) {
      const beetles = [aBeetle({ x: 3, z: HERE.z, angle: Math.PI, hp: 500, maxHp: 500 })];
      return ofType(fight(tap(nightFor(slot, { tool, empowered }, { beetles, ...outfit, ...skills }), slot), 0.4), "hit")[0];
    }

    test.each([["shooter", SHOOTER], ["crossbow", { ...CROSSBOW.levels[0], poise: CROSSBOW.poise }]] as const)("the doubled shot of a %s goes through armor whole, poise too, and says so", (tool, { damage, poise }) => {
      expect(intoArmor(tool, knowing(slot, "sharpShot"), 1)).toMatchObject({ damage: damage * PERFECT.power, poise: poise * PERFECT.power, armored: false, weak: false, through: true });
    });

    test("without the dodge, without the knack or with only the partner knowing it, armor stops as much as ever", () => {
      const { damage } = CROSSBOW.levels[0];

      expect(intoArmor("crossbow", knowing(slot, "sharpShot"), 0)).toMatchObject({ damage: damage * CROSSBOW.armored, armored: true });
      expect(intoArmor("crossbow", {}, 1)?.damage).toBeCloseTo(damage * CROSSBOW.armored * PERFECT.power, 9);
      expect(intoArmor("crossbow", knowing(partner, "sharpShot"), 1)?.damage).toBeCloseTo(damage * CROSSBOW.armored * PERFECT.power, 9);
    });

    test("with the slug shot, which goes through armor already, it changes nothing", () => {
      const ball = intoArmor("blunderbuss", {}, 1, { outfit: slugShot });

      expect(ball).toMatchObject({ damage: 7 * 4 * BLUEPRINT_EFFECTS.slugShotShare * PERFECT.power, armored: false });
      expect(intoArmor("blunderbuss", knowing(slot, "sharpShot"), 1, { outfit: slugShot })).toEqual(ball);
    });
  });

  describe("Follow through bends: a shot ends in what it kills", () => {
    /** A slug this far right of the shooter and this far to the side, weak enough for any shot to kill, or not. */
    const slugAt = (id: number, x: number, aside: number, hp = 1) => aSlug({ id, x, z: HERE.z + aside, hp, maxHp: 500 });
    const shoot = (tool: Player["tool"], slugs: readonly Slug[], farm: Partial<Farm> = knowing(slot, "followThrough"), level = 1, aimDistance = 3) => fight(tap(nightFor(slot, { tool, aimDistance }, { slugs, ...farm }, level), slot), 1.5);
    const blows = (world: World) => world.events.flatMap((event) => (event.type === "hit" || event.type === "killed" ? [[event.type, event.id, event.damage]] : []));

    test("a seed that kills flies on to the nearest pest within 3 m, at half its damage", () => {
      const after = shoot("shooter", [slugAt(1, 3, 0), slugAt(2, 3, 2.8, 100), slugAt(3, 3, -2.5, 100)]);

      expect(blows(after)).toEqual([["killed", 1, 1], ["hit", 3, SHOOTER.damage / 2]]);
      expect(ofType(after, "ricochet")).toEqual([expect.objectContaining({ from: { x: 3, z: HERE.z }, to: { x: 3, z: HERE.z - 2.5 }, seed: true })]);
    });

    test("it does so once: what it kills there ends it, and nothing further than 3 m off is reached", () => {
      expect(blows(shoot("shooter", [slugAt(1, 3, 0), slugAt(2, 3, 2.5), slugAt(3, 3, 5, 100)]))).toEqual([["killed", 1, 1], ["killed", 2, 1]]);
      expect(blows(shoot("shooter", [slugAt(1, 3, 0), slugAt(2, 3, 3.2, 100)]))).toEqual([["killed", 1, 1]]);
    });

    test("a shot that kills nobody ends where it hits, and so does every shot without the knack or with only the partner knowing it", () => {
      const pair = [slugAt(1, 3, 0), slugAt(2, 3, 2.5, 100)];

      expect(blows(shoot("shooter", [slugAt(1, 3, 0, 100), slugAt(2, 3, 2.5, 100)]))).toEqual([["hit", 1, SHOOTER.damage]]);
      expect(blows(shoot("shooter", pair, {}))).toEqual([["killed", 1, 1]]);
      expect(blows(shoot("shooter", pair, knowing(partner, "followThrough")))).toEqual([["killed", 1, 1]]);
    });

    test("a bolt that goes through two and kills both flies on once, and still goes on ahead", () => {
      const { damage } = CROSSBOW.levels[0];

      // One beside each of the two it kills, and one further along its way.
      const after = shoot("crossbow", [slugAt(1, 3, 0), slugAt(2, 6, 0), slugAt(3, 3, 2, 100), slugAt(5, 6, -2, 100), slugAt(4, 9, 0, 100)]);

      expect(ofType(after, "ricochet")).toHaveLength(1);
      expect(blows(after)).toEqual(expect.arrayContaining([["killed", 1, 1], ["hit", 3, damage / 2], ["killed", 2, 1], ["hit", 4, damage]]));
      expect(blows(after)).toHaveLength(4);
    });

    test("a mortar's burst that kills two sends one plain hit on: no second burst, and nobody inside the burst twice", () => {
      const after = shoot("mortar", [slugAt(1, 3, 0), slugAt(2, 3.5, 0), slugAt(3, 3, 1.5, 100), slugAt(4, 3, 2.7, 100)]);

      expect(ofType(after, "burst")).toHaveLength(1);
      expect(blows(after).slice(-1)).toEqual([["hit", 4, MORTAR.levels[0].damage / 2]]);
      expect(blows(after)).toHaveLength(4);
    });

    test("a sticky shell's burst sends its hit on too", () => {
      const sticky = { outfit: { ...NO_OUTFIT, blueprints: ["sticky"], fitted: { ...NO_OUTFIT.fitted, mortar: "sticky" } } } as const;

      const after = fight(shoot("mortar", [slugAt(1, 3, 0), slugAt(2, 3, 2.7, 100)], { ...knowing(slot, "followThrough"), ...sticky }), 1);

      expect(blows(after)).toEqual([["killed", 1, 1], ["hit", 2, MORTAR.levels[0].damage / 2]]);
    });

    test("a blunderbuss's seed flies on without the throw it has close to the muzzle", () => {
      const after = shoot("blunderbuss", [slugAt(1, 2, 0), slugAt(2, 2, 2.6, 100)], knowing(slot, "followThrough"), 3);
      const [, z = 0] = after.farm.slugs.map((each) => [each.x, each.z])[0] ?? [];

      expect(blows(after)).toEqual([["killed", 1, 1], ["hit", 2, BLUNDERBUSS.levels[2].damage / 2]]);
      expect(z - (HERE.z + 2.6)).toBeCloseTo(KNOCKBACK.seed, 9);
      expect(ofType(after, "staggered")).toEqual([]);
    });

    test("a level 3 bolt still flies on whole from its first kill, as ever, and at half from the next", () => {
      const { damage } = CROSSBOW.levels[2];

      const after = shoot("crossbow", [slugAt(1, 3, 0), slugAt(2, 3, 4), slugAt(3, 3, 6.5, 100)], knowing(slot, "followThrough"), 3);

      expect(blows(after)).toEqual([["killed", 1, 1], ["killed", 2, 1], ["hit", 3, damage / 2]]);
      expect(ofType(after, "ricochet").map(({ seed }) => seed)).toEqual([undefined, undefined]);
    });

    test("both kills are the same player's, in every count the book keeps", () => {
      const before = nightFor(slot, { tool: "shooter" }, { slugs: [slugAt(1, 3, 0), aSlug({ id: 2, x: 3, z: HERE.z + 2.5, hp: 1, act: "recover" })], ...knowing(slot, "followThrough") });

      const after = fight(tap(before, slot), 1);
      const book = count(NEW_BOOK, after.events, before.farm, after.farm);

      expect(ofType(after, "killed").map((event) => event.slot)).toEqual([slot, slot]);
      expect(book).toMatchObject({ beaten: { slug: 2 }, weakHits: { slug: 1 }, night: { byPlayers: 2, skilled: 1 } });
    });
  });
});

test("Spotter's mark and the marker's are the same mark, so their numbers are the same", () => {
  expect([SKILLS.knacks.spotter.seconds, SKILLS.knacks.spotter.share]).toEqual([BLUEPRINT_EFFECTS.markerSeconds, BLUEPRINT_EFFECTS.markerShare]);
});
