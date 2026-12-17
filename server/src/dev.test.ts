import { describe, expect, it } from "vitest";
import { newFarm } from "../../shared/state";
import { gearedFor } from "./dev";

describe("a farm started on a later day", () => {
  it("is left alone on day 1", () => {
    const farm = newFarm(1);

    expect(gearedFor(farm, 1)).toBe(farm);
  });

  it("has the day, the weapons and the walls an average pair would have by day 8", () => {
    const farm = gearedFor(newFarm(1), 8);

    expect(farm.day).toBe(8);
    expect(farm.weapons).toEqual({ crossbow: 3, mortar: 2, blunderbuss: 1 });
    expect(farm.walls).toBe(10);
    expect(farm.tech.turret).toBe(2);
  });
});
