import { describe, expect, test } from "vitest";
import { tileCenter } from "../../../shared/field";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, newFarm, NO_CROPS, NO_SEEDS, type Player, type World } from "../../../shared/state";
import { zoneOfTile } from "../../../shared/world";
import { aSlug, playerIn, QUIET_NIGHT, testWorld } from "../../../shared/testWorld";
import { COMPOST_HEAP, COOK_SECONDS, KITCHEN, WELL } from "../../../shared/tuning";
import { decide } from "./decide";

/** The bot is player two; its partner, player one, stands near plot A. */
const partnerAt = { x: -5.6, z: -3.5 };
const botAt = { x: -3, z: -3.5 };
const thinkIn = (world: World, dice = 0.9, partnerSowed = false) => decide(viewOf(world, 0), playerIn(world, 1), playerIn(world, 0), dice, partnerSowed);
const world = (farm: Partial<Farm> = {}, bot: Partial<Player> = {}, partner: Partial<Player> = {}) =>
  testWorld({ farm, one: { ...partnerAt, ...partner }, two: { ...botAt, ...bot } });
const distanceTo = ({ x, z }: { x: number; z: number }) => Math.hypot(x - partnerAt.x, z - partnerAt.z);
const planted = (index: number, grown = 0, watered = false) =>
  testWorld().farm.tiles.map((tile, at) => (at === index ? { ...tile, crop: "carrot" as const, grown, watered } : tile));

describe("the bot", () => {
  test("presses Ready in the morning once its partner has", () => {
    expect(thinkIn(world({ phase: "morning" }))).toEqual({ kind: "wait" });
    expect(thinkIn(world({ phase: "morning" }, {}, { ready: true }))).toEqual({ kind: "ready" });
  });

  test("harvests what is ripe near its partner before anything else on the farm", () => {
    const intent = thinkIn(world({ tiles: planted(5, 2) }));
    expect(intent).toMatchObject({ kind: "go", then: { type: "interact", tile: 5 } });
  });

  test("waters a thirsty crop near its partner, and fetches water first when the can is empty", () => {
    expect(thinkIn(world({ tiles: planted(5) }))).toMatchObject({ kind: "go", tool: "can", then: { type: "use", tool: "can", tile: 5 } });
    expect(thinkIn(world({ tiles: planted(5) }, { water: 0 }))).toMatchObject({ kind: "go", to: { x: WELL.x + 1.6, z: WELL.z } });
  });

  test("leaves the last six seeds of a kind for its partner to learn with, until the partner has planted today", () => {
    const few = world({ seeds: { ...NO_SEEDS, carrot: 6 } });
    expect(thinkIn(few)).not.toMatchObject({ tool: "seeds" });
    expect(thinkIn(few, 0.9, true)).toMatchObject({ kind: "go", tool: "seeds" });
    expect(thinkIn(world({ seeds: { ...NO_SEEDS, carrot: 7 } }))).toMatchObject({ kind: "go", tool: "seeds" });
  });

  test("leaves the tile its partner points at or stands next to", () => {
    const pointing = { angle: Math.atan2(tileCenter(5).z - partnerAt.z, tileCenter(5).x - partnerAt.x), aimDistance: distanceTo(tileCenter(5)) };
    expect(thinkIn(world({ tiles: planted(5, 2) }, {}, pointing))).not.toMatchObject({ then: { tile: 5 } });
    expect(thinkIn(world({ tiles: planted(5) }, {}, { ...tileCenter(5), x: tileCenter(5).x + 1 }))).not.toMatchObject({ then: { tile: 5 } });
  });

  test("sows bare soil near its partner, but not plots far away", () => {
    const intent = thinkIn(world({ seeds: { ...NO_SEEDS, carrot: 3 } }, {}, {}), 0.9, true);
    expect(intent).toMatchObject({ kind: "go", tool: "seeds", then: { type: "use", tool: "seeds", crop: "carrot" } });
    const tile = intent.kind === "go" && intent.then?.type === "use" ? intent.then.tile : -1;
    expect(Math.hypot(tileCenter(tile).x - partnerAt.x, tileCenter(tile).z - partnerAt.z)).toBeLessThanOrEqual(8);
  });

  test("does not sow what grew on a tile last, if it has seeds of something else", () => {
    const tiles = testWorld().farm.tiles.map((tile) => ({ ...tile, last: "pumpkin" as const }));
    const intent = thinkIn(world({ tiles, seeds: { ...NO_SEEDS, pumpkin: 3, carrot: 3 } }), 0.9, true);
    expect(intent).toMatchObject({ then: { type: "use", tool: "seeds", crop: "carrot" } });
  });

  test("puts compost on a crop in tired soil", () => {
    const tiles = planted(5, 0, true).map((tile, at) => (at === 5 ? { ...tile, soil: 1 } : tile));
    expect(thinkIn(world({ tiles, compost: 1, seeds: NO_SEEDS }))).toMatchObject({ then: { type: "use", tool: "seeds", tile: 5, crop: "compost" } });
  });

  test("picks up a find nearby, and makes compost of spare byproducts when the rest is done", () => {
    const find = { id: 1, kind: "branch" as const, crop: "carrot" as const, x: partnerAt.x + 2, z: partnerAt.z };
    expect(thinkIn(world({ seeds: NO_SEEDS, finds: [find] }))).toMatchObject({ kind: "go", to: { x: find.x, z: find.z } });
    const plenty = { carrot: 40, tomato: 0, pumpkin: 0, mushroom: 0 };
    expect(thinkIn(world({ seeds: NO_SEEDS, byproducts: plenty, compost: 0 }))).toMatchObject({ kind: "go", to: COMPOST_HEAP });
  });

  test("leaves mushrooms it has no room for, and eats one it carries once hurt enough", () => {
    const mushrooms = { id: 1, kind: "mushrooms" as const, crop: "carrot" as const, x: partnerAt.x + 2, z: partnerAt.z };
    expect(thinkIn(world({ seeds: NO_SEEDS, finds: [mushrooms] }))).toMatchObject({ kind: "go", to: { x: mushrooms.x } });
    expect(thinkIn(world({ seeds: NO_SEEDS, finds: [mushrooms], pocket: 2 }))).not.toMatchObject({ to: { x: mushrooms.x } });
    const hurt = world({ ...QUIET_NIGHT, pocket: 1 }, { hp: 50 });
    expect(thinkIn(hurt)).toMatchObject({ kind: "go", to: botAt, then: { type: "interact", down: true } });
  });

  test("keeps 40 of each byproduct a crafted weapon shoots, and none for the Seed Shooter", () => {
    const withCrossbow = (carrot: number) => world({ seeds: NO_SEEDS, byproducts: { carrot, tomato: 0, pumpkin: 0, mushroom: 0 }, weapons: { crossbow: 1, mortar: 0, blunderbuss: 0 } });
    expect(thinkIn(withCrossbow(42))).toEqual({ kind: "wait" });
    expect(thinkIn(withCrossbow(44))).toMatchObject({ kind: "go", to: COMPOST_HEAP });
  });

  test("takes a finished dish off the stove when its partner is busy in the field, and delivers what it carries", () => {
    const done = { stoves: [{ dish: "soup" as const, seconds: COOK_SECONDS + 1 }, null] };
    expect(thinkIn(world(done))).toMatchObject({ kind: "go", to: { x: KITCHEN.stoves[0].x } });
    const busyCook = world(done, {}, { ...KITCHEN.board, z: KITCHEN.board.z + 1 });
    expect(thinkIn(busyCook)).not.toMatchObject({ to: { x: KITCHEN.stoves[0].x } });
    expect(thinkIn(world({}, { carrying: { dish: "soup", cooked: true } }))).toMatchObject({ kind: "go", to: { x: KITCHEN.crate.x } });
  });

  test("shoots a slug that comes close, and leaves one that has eaten", () => {
    const night = (full: boolean) => world({ ...QUIET_NIGHT, slugs: [aSlug({ x: botAt.x + 4, z: botAt.z, full })] });
    expect(thinkIn(night(false))).toMatchObject({ kind: "shoot", at: { x: botAt.x + 4 } });
    expect(thinkIn(night(true)).kind).not.toBe("shoot");
  });

  test("steps away from a bloated slug that swells beside it, whichever way that faces", () => {
    const swelling = world({ ...QUIET_NIGHT, slugs: [aSlug({ x: botAt.x - 1.5, z: botAt.z, act: "windup", angle: Math.PI, bloated: true })] });

    expect(JSON.stringify(thinkIn(swelling))).toContain('"x":1,"z":0');
  });

  test("steps sideways out of a slug's lunge lane, and now and then rolls", () => {
    const rearing = world({ ...QUIET_NIGHT, slugs: [aSlug({ x: botAt.x - 2, z: botAt.z, act: "windup", angle: 0 })] });
    expect(thinkIn(rearing, 0.9)).toMatchObject({ kind: "dodge", roll: false, way: { x: 0 } });
    expect(thinkIn(rearing, 0.1)).toMatchObject({ kind: "dodge", roll: true });
  });

  test("revives its partner before anything else but a lunge", () => {
    const down = world({ tiles: planted(5, 2) }, {}, { hp: 0 });
    expect(thinkIn(down)).toMatchObject({ kind: "revive", partner: partnerAt });
  });

  test("farms anywhere while its partner cooks, and otherwise keeps out of the kitchen", () => {
    const cook = { x: KITCHEN.board.x, z: KITCHEN.board.z + 0.9 };
    const nearCook = { x: KITCHEN.board.x, z: KITCHEN.board.z + 3 };

    expect(thinkIn(world({ tiles: planted(5, 2) }, nearCook, cook))).toMatchObject({ kind: "go", then: { type: "interact", tile: 5 } });
    expect(thinkIn(world({ seeds: NO_SEEDS, byproducts: NO_CROPS }, nearCook, cook))).toEqual({ kind: "wait" });
  });

  test("follows its partner when there is nothing to do", () => {
    const noSeeds = { seeds: { ...NO_SEEDS, carrot: 0 }, byproducts: { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 } };
    expect(thinkIn(world(noSeeds, { x: 10, z: 5 }))).toMatchObject({ kind: "go", to: partnerAt });
    expect(thinkIn(world(noSeeds))).toEqual({ kind: "wait" });
  });

  test("clears the east field's weeds once it is bought, holding E until a tile is clear, and never sows the woodland's beds", () => {
    const east = { land: { south: false, east: true, west: true, north: false }, tiles: newFarm(1).tiles, seeds: NO_SEEDS, byproducts: NO_CROPS };
    const there = world(east, { x: 20, z: -4 }, { x: 20, z: -6 });
    expect(thinkIn(there)).toMatchObject({ kind: "go", then: { type: "interact", down: true } });
    expect(thinkIn(world({ ...east, clearing: [{ slot: 1, tile: 72, seconds: 0.5 }] }, { x: 20, z: -4 }, { x: 20, z: -6 }))).toEqual({ kind: "keep" });
    const woods = world({ ...east, tiles: testWorld().farm.tiles, seeds: { ...NO_SEEDS, carrot: 20 } }, { x: -21, z: 0 }, { x: -21, z: 2 });
    const intent = thinkIn(woods, 0.9, true);
    expect(intent.kind === "go" && intent.then?.type === "use" ? zoneOfTile(intent.then.tile) : "none").not.toBe("west");
  });
});
