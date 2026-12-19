import { describe, expect, it } from "vitest";
import type { View } from "../../shared/snapshot";
import type { GameEvent } from "../../shared/state";
import { createNotes } from "./notes";

const slug = (id: number, x: number, act = "crawl") => ({ id, x, z: 0, act, full: false });
const night = (slugs: readonly ReturnType<typeof slug>[]) => ({ phase: "night", slugs, crows: [], beetles: [], spitters: [] }) as unknown as View;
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

  it("counts seconds with no enemy within 15 m", () => {
    const notes = createNotes(() => 0);
    notes.nightFalls(1, "swarm", 4);

    notes.look(night([slug(1, 30)]), [], ME, 0);
    notes.look(night([slug(1, 30)]), [], ME, 4);
    notes.look(night([slug(1, 5)]), [], ME, 6);

    expect(notes.nights()[0]?.quiet).toBe(4);
    expect(notes.nights()[0]?.seconds).toBe(6);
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
});
