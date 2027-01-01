import { describe, expect, it } from "vitest";
import { ownedBy } from "../../shared/heldFarm";
import { stepWorld } from "../../shared/simulation";
import { distance, seatFarm, type World } from "../../shared/state";
import { aSlug, PLANNED, playerIn, QUIET_NIGHT, testWorld, treeWith } from "../../shared/testWorld";
import { PLAYER_MAX_HP, PLAYER_SLOTS, SLUG, TICK_HZ } from "../../shared/tuning";
import { owedChoices } from "../../shared/workshop";
import { act, newAgent, nightWorld, playNight } from "./headless";
import { type SkillLevel, SKILLS } from "./options";

describe("the play script's pair without a browser", () => {
  it("comes to a night of round 8 with a full field and the free special of every weapon it made to level 2", () => {
    const { farm } = nightWorld(8, 1);

    expect(farm.tiles.filter(({ crop }) => crop).length).toBe(30);
    expect(farm.weapons.crossbow).toBeGreaterThanOrEqual(2);
    for (const slot of PLAYER_SLOTS) expect(owedChoices(seatFarm(farm, slot))).toEqual([]);
    expect(farm.outfit.fitted.crossbow).not.toBeNull();
  });

  it("plays a night to its end and says what it cost, the same every time", async () => {
    const night = await playNight(2, 1, "average");

    expect(night).toMatchObject({ day: 2, kind: "pincer", elite: false, planted: 14 });
    expect(night.seconds).toBeGreaterThan(30);
    expect(night.crops).toBeLessThanOrEqual(night.planted);
    expect(await playNight(2, 1, "average")).toEqual(night);
  });

  it("carries each seat's skill tree through the night, with the body and the walls it makes", async () => {
    const skills = [treeWith(PLANNED.tank), treeWith(PLANNED.dancer)] as const;

    const { farm, players } = nightWorld(20, 1, { skills });

    expect(farm.skills).toEqual(skills);
    expect(farm.tonight).toEqual(nightWorld(20, 1).farm.tonight);
    expect(players.map(({ hp, stamina }) => [hp, stamina])).toEqual([[110, 100], [100, 120]]);
    expect(await playNight(18, 1, "average", { skills })).not.toEqual(await playNight(18, 1, "average"));
  });

  it("carries the Pink Wobbler in the hands that were given one, and fights with it", async () => {
    const toys = [1, 0] as const;

    const { weapons, second } = nightWorld(10, 1, { toys }).farm;

    expect([weapons.wobbler, second.weapons.wobbler]).toEqual([1, 0]);
    // A swarm, of which some always come close.
    expect(await playNight(9, 3, "average", { toys })).not.toEqual(await playNight(9, 3, "average"));
  });

  it("has the farm's turrets standing at tonight's ways in, with its walls still to put up, and is helped by them", async () => {
    const turrets = ownedBy(20);

    const { farm } = nightWorld(19, 1, { turrets });

    // Two of its three rattles reach every crop of a field at home, and the third stays in stock.
    expect(farm.structures.filter(({ kind }) => kind === "turret")).toHaveLength(11);
    expect(farm.walls).toBe(nightWorld(19, 1).farm.walls);
    expect(farm.tonight).toEqual(nightWorld(19, 1).farm.tonight);
    expect(await playNight(19, 1, "average", { turrets })).not.toEqual(await playNight(19, 1, "average"));
  });

  it("counts the night's stars, of which a night with somebody down cannot have all", async () => {
    const nights = [await playNight(2, 1, "average"), await playNight(18, 1, "clumsy"), await playNight(18, 3, "clumsy")];

    expect(nights.some(({ stars }) => stars > 0)).toBe(true);
    for (const { stars, downs } of nights) expect(stars).toBeLessThanOrEqual(downs > 0 ? 2 : 3);
  });

  it("puts up walls at dusk where the first wave comes in, once it has any", async () => {
    expect((await playNight(2, 1, "average")).walls).toBe(0);
    expect((await playNight(8, 1, "average")).walls).toBeGreaterThanOrEqual(3);
  });

  it("counts the crops trampled when both are down, apart and in the sum", async () => {
    // Late rounds, which put a clumsy pair on the ground together more often than not.
    const nights = [await playNight(17, 3, "clumsy"), await playNight(18, 1, "clumsy"), await playNight(18, 3, "clumsy")];

    expect(nights.some(({ trampled }) => trampled > 0)).toBe(true);
    for (const { crops, trampled } of nights) expect(crops).toBeGreaterThanOrEqual(trampled);
  });

  /** A slug rearing up at the first player from two meters, in a night that brings nothing else. */
  const rearing = (): World => testWorld({ farm: { ...QUIET_NIGHT, slugs: [aSlug({ x: 2, z: 0, act: "windup", angle: Math.PI, lunges: true })] }, one: { x: 0, z: 0 }, two: { x: 20, z: 20 } });

  /** The first player's health once the lunge is over, with hands that stay busy all the while. */
  async function healthAfter(notices: number): Promise<number> {
    const agent = { ...newAgent(0, { ...SKILLS.average, notices }, () => 0.5), free: 1000 };
    let world = rearing();
    for (let tick = 0; tick < (SLUG.windupSeconds + SLUG.lungeSeconds) * TICK_HZ; tick += 1) world = stepWorld(await act(world, agent, tick), 1 / TICK_HZ);
    return playerIn(world, 0).hp;
  }

  it("keeps looking while its hands are busy, and steps out of a lunge it notices", async () => {
    expect(await healthAfter(1)).toBe(PLAYER_MAX_HP);
  });

  it("is hit by a lunge it does not notice", async () => {
    expect(await healthAfter(0)).toBe(PLAYER_MAX_HP - SLUG.lungeDamage);
  });

  /** How far the first player walks in two seconds of shooting at a slug that stays where it is. */
  async function walkedShooting(level: SkillLevel): Promise<number> {
    const agent = newAgent(0, SKILLS[level], () => 0.5);
    let world: World = testWorld({ farm: { ...QUIET_NIGHT, slugs: [aSlug({ x: 6, z: 0, hp: 10_000, act: "eat" })] }, one: { x: 0, z: 0, tool: "shooter" }, two: { x: 20, z: 20 } });
    let meters = 0;
    let shots = 0;
    for (let tick = 0; tick < 2 * TICK_HZ; tick += 1) {
      const before = playerIn(world, 0);
      world = stepWorld({ ...(await act(world, agent, tick)), events: [] }, 1 / TICK_HZ);
      meters += distance(before, playerIn(world, 0));
      shots += world.events.filter(({ type }) => type === "shot").length;
    }
    expect(shots).toBeGreaterThan(2);
    return meters;
  }

  it("keeps an average player walking while it shoots, and a clumsy one standing", async () => {
    expect(await walkedShooting("average")).toBeGreaterThan(5);
    expect(await walkedShooting("clumsy")).toBeLessThan(0.5);
  });
});
