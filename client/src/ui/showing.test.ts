import { describe, expect, test } from "vitest";
import { KITCHEN, PLAYER_MAX_HP, WORKBENCH } from "../../../shared/tuning";
import { isOrderOpen, partnerVoice, showsCrops } from "./showing";

const field = { x: 1, z: 6 };

describe("the order", () => {
  test("is one slim line out on the farm", () => {
    expect(isOrderOpen(field, false)).toBe(false);
  });

  test("opens into the whole card at the kitchen or the crate, or on Tab", () => {
    expect(isOrderOpen(KITCHEN.board, false)).toBe(true);
    expect(isOrderOpen(KITCHEN.crate, false)).toBe(true);
    expect(isOrderOpen(field, true)).toBe(true);
  });
});

describe("the crops in store", () => {
  test("stay hidden out on the farm", () => {
    expect(showsCrops({ phase: "day", at: field, sinceChange: Infinity })).toBe(false);
  });

  test("show where they are spent: the kitchen, the crate, the workbench and the shop", () => {
    expect(showsCrops({ phase: "day", at: KITCHEN.stoves[0], sinceChange: Infinity })).toBe(true);
    expect(showsCrops({ phase: "dusk", at: WORKBENCH, sinceChange: Infinity })).toBe(true);
    expect(showsCrops({ phase: "morning", at: field, sinceChange: Infinity })).toBe(true);
  });

  test("show for three seconds after they change", () => {
    expect(showsCrops({ phase: "day", at: field, sinceChange: 2.9 })).toBe(true);
    expect(showsCrops({ phase: "day", at: field, sinceChange: 3.1 })).toBe(false);
  });
});

describe("the partner", () => {
  test("is quiet while well, louder when hurt, loudest when down", () => {
    expect(partnerVoice({ hp: PLAYER_MAX_HP })).toBe("calm");
    expect(partnerVoice({ hp: PLAYER_MAX_HP * 0.3 })).toBe("hurt");
    expect(partnerVoice({ hp: 0 })).toBe("down");
  });
});
