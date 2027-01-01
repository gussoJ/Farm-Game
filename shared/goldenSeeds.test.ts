import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { cleared, tileCenter } from "./field";
import { applySnapshot, diff, viewOf } from "./snapshot";
import { dawnTiles } from "./soil";
import { EMPTY_TILE, NO_CROPS, NO_SEEDS, type World } from "./state";
import { testWorld } from "./testWorld";
import { CROPS } from "./tuning";

const TILE = 0;
const plant = (world: World, crop: "carrot" | "pumpkin", tile = TILE): World => applyAction(world, 0, { type: "use", tool: "seeds", tile, crop });
const sowing = (plain: number, golden: number): World => testWorld({ farm: { seeds: { ...NO_SEEDS, carrot: plain }, goldenSeeds: { ...NO_CROPS, carrot: golden } }, one: { ...tileCenter(TILE), tool: "seeds" } });

describe("a golden seed", () => {
  test("is planted like its crop, before a plain one, and also when there is no plain one left", () => {
    const first = plant(sowing(3, 1), "carrot");
    const second = plant(first, "carrot", TILE + 1);
    const last = plant(sowing(0, 1), "carrot");

    expect(first.farm).toMatchObject({ seeds: { carrot: 3 }, goldenSeeds: { carrot: 0 } });
    expect(first.farm.tiles[TILE]).toMatchObject({ crop: "carrot", golden: true });
    expect(second.farm).toMatchObject({ seeds: { carrot: 2 }, goldenSeeds: { carrot: 0 } });
    expect(second.farm.tiles[TILE + 1]?.golden).toBeUndefined();
    expect(last.farm.tiles[TILE]).toMatchObject({ crop: "carrot", golden: true });
    expect(plant(sowing(0, 0), "carrot").farm.tiles[TILE]?.crop).toBeNull();
  });

  test("of one crop does nothing for another", () => {
    expect(plant(sowing(3, 1), "pumpkin").farm).toMatchObject({ goldenSeeds: { carrot: 1 }, seeds: { carrot: 3 } });
  });

  test("ripens golden on the poorest soil, dry and alone, every time", () => {
    const poor = { ...EMPTY_TILE, soil: 0, crop: "carrot" as const, grown: CROPS.carrot.days - 1, watered: true, dry: true };
    for (let random = 1; random < 60; random += 1) {
      const [golden, plain] = [true, undefined].map((mark) => dawnTiles({ tiles: [{ ...poor, ...(mark && { golden: mark }) }], random }).tiles[0]);
      expect(golden).toMatchObject({ quality: "golden", surprise: "golden" });
      if (plain?.surprise !== "golden") expect(plain?.quality).not.toBe("golden");
    }
  });

  test("leaves nothing golden behind once its crop is gone from the tile", () => {
    const [tile] = plant(sowing(0, 1), "carrot").farm.tiles;
    expect(tile && cleared(tile).golden).toBeUndefined();
  });

  test("is told to both players the moment it is found or planted", () => {
    const before = sowing(0, 1);
    const after = plant(before, "carrot");
    const news = diff(before, after, 2);

    expect(news?.header?.goldenSeeds.carrot).toBe(0);
    expect(news && applySnapshot(viewOf(before, 1), news)).toMatchObject({ goldenSeeds: { carrot: 0 } });
  });
});
