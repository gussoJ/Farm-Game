import { describe, expect, it } from "vitest";
import type { View } from "../../shared/snapshot";
import type { GameEvent } from "../../shared/state";
import { createNotes } from "./notes";

const slug = (id: number, x: number, act = "crawl") => ({ id, x, z: 0, act, full: false });
const night = (slugs: readonly ReturnType<typeof slug>[]) => ({ phase: "night", slugs, crows: [], beetles: [], spitters: [], moles: [], harvesters: [] }) as unknown as View;
const ME = { x: 0, z: 0 };

describe("play notes", () => {
  it("counts an enemy that stays put for over 5 s as stuck, once", () => {
    const notes = createNotes(() => 0);
    notes.nightFalls(1, "swarm", 4);

    for (let at = 0; at <= 8; at += 1) notes.look(night([slug(7, 3)]), [], ME, at);

    expect(notes.nights()[0]?.stuck).toBe(1);
    expect(notes.summary()).toContain("night 1, 6 s in: slug 7 did not move for 5 s");
  });

  it("does not call an eating slug stuck", () => {
    const notes = createNotes(() => 0);
    notes.nightFalls(1, "swarm", 4);

    for (let at = 0; at <= 8; at += 1) notes.look(night([slug(7, 3, "eat")]), [], ME, at);

    expect(notes.nights()[0]?.stuck).toBe(0);
  });

  it("notes a hit with no warning, but not one after a windup", () => {
    const notes = createNotes(() => 0);
    notes.nightFalls(1, "swarm", 4);
    const hurt = (by: number): GameEvent => ({ type: "hurt", slot: 0, by, damage: 10, angle: 0, x: 0, z: 0 });

    notes.look(night([slug(1, 3, "windup")]), [], ME, 1);
    notes.look(night([]), [hurt(1), hurt(2)], ME, 2);

    expect(notes.nights()[0]?.hpLost).toBe(20);
    expect(notes.summary()).toContain("by enemy 2 with no warning");
    expect(notes.summary()).not.toContain("by enemy 1 ");
  });

  it("takes the crops lost from the morning's report, so those trampled when both went down are counted too, and apart", () => {
    const notes = createNotes(() => 0);
    const morning = { ...night([]), phase: "morning", day: 2, book: { lastNight: null }, report: { eaten: 2, trampled: 3 } } as unknown as View;
    notes.nightFalls(1, "swarm", 4);

    notes.look(night([]), [{ type: "eaten", tile: 4 }], ME, 1);
    expect(notes.nights()[0]?.cropsLost).toBe(1);
    notes.look(morning, [], ME, 2);

    expect(notes.nights()[0]).toMatchObject({ cropsLost: 5, trampled: 3 });
    expect(notes.summary()).toContain("5 crops (3 trampled)");
  });

  it("counts seconds with no enemy within 15 m", () => {
    const notes = createNotes(() => 0);
    notes.nightFalls(1, "swarm", 4);

    notes.look(night([slug(1, 30)]), [], ME, 0);
    notes.look(night([slug(1, 30)]), [], ME, 4);
    notes.look(night([slug(1, 5)]), [], ME, 6);

    expect(notes.nights()[0]?.quiet).toBe(4);
    expect(notes.nights()[0]?.seconds).toBe(6);
  });

  it("writes down each night's stars when its morning comes, and on how many nights all three were earned", () => {
    const notes = createNotes(() => 0);
    const tally = { crops: 10, lost: 0, downs: 0, beaten: { slug: 6 }, byPlayers: 6, skilled: 2 };
    const morning = (day: number, lastNight: typeof tally) => ({ phase: "morning", day, slugs: [], crows: [], beetles: [], spitters: [], moles: [], harvesters: [], tiles: [], book: { lastNight }, report: { eaten: 0, trampled: 0 } }) as unknown as View;

    notes.nightFalls(4, "raid", 3);
    notes.look(morning(5, tally), [], ME, 1);
    notes.nightFalls(5, "hunt", 3);
    notes.look(morning(6, { ...tally, downs: 1 }), [], ME, 2);
    notes.nightFalls(6, "siege", 3);

    const summary = notes.summary();
    expect(summary).toContain("Night 4, raid, 3 waves: stars Field, Standing, Craft;");
    expect(summary).toContain("Night 5, hunt, 3 waves: stars Field, Craft;");
    expect(summary).toContain("Night 6, siege, 3 waves: stars not counted;");
    // The plan's check before going live: about one night in four, and the Craft share goes up above a half.
    expect(summary).toContain("Three stars on 1 of 2 nights counted.");
  });

  it("notes a sign that stays over 20 s, but not one that comes and goes", () => {
    const notes = createNotes(() => 0);

    notes.signs(["Stays"], 0);
    notes.signs(["Stays", "Goes"], 10);
    notes.signs(["Stays"], 15);
    notes.signs(["Stays", "Goes"], 25);

    expect(notes.summary()).toContain('"Stays" has been up');
    expect(notes.summary()).not.toContain('"Goes"');
  });

  it("writes down each day's farm work: compost made and spread, guard plants, rows picked and good crops", () => {
    const notes = createNotes(() => 0);
    const guarded = { crop: null, guard: { kind: "marigold", uses: 1 } };
    const report = { orderMet: true, earned: 50, tips: 10, harvested: 4 };
    const day = { phase: "day", day: 5, slugs: [], crows: [], beetles: [], spitters: [], moles: [], harvesters: [], tiles: [guarded, { crop: null }], report } as unknown as View;
    const picked = (slot: 0 | 1, quality: "normal" | "good"): GameEvent => ({ type: "harvested", slot, tile: 1, crop: "carrot", quality, count: 1, extra: 0, note: 0, surprise: null });

    notes.look(day, [{ type: "composted", slot: 0 }, { type: "fed", slot: 0, tile: 1 }, { type: "planted", slot: 0, tile: 0 }, { type: "planted", slot: 0, tile: 1 }], ME, 1);
    notes.look(day, [picked(0, "good"), picked(0, "normal"), picked(0, "normal"), picked(1, "good")], ME, 2);
    notes.look(day, [picked(0, "normal")], ME, 3);
    notes.dayEnds(day, null);

    expect(notes.summary()).toContain("compost made 1, spread 1; guard plants 1; rows 1; good crops 1.");
  });
});
