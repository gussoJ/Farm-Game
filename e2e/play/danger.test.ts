import { describe, expect, it } from "vitest";
import type { View } from "../../shared/snapshot";
import { escape } from "./danger";

const view = (more: Partial<View>) => ({ slugs: [], crows: [], beetles: [], lobs: [], ...more }) as unknown as View;

describe("play dangers", () => {
  it("steps away from where a glob will land", () => {
    const lobs = [{ id: 1, kind: "glob", from: { x: 9, z: 0 }, to: { x: 0.5, z: 0 }, since: 0, seconds: 1, by: 2 }];

    expect(escape(view({ lobs } as Partial<View>), { x: 0, z: 0 })).toEqual({ x: -1, z: 0 });
  });

  it("steps sideways out of a scraping beetle's charge lane, and ignores one aimed elsewhere", () => {
    const aimed = { id: 1, x: 0, z: 0, act: "scrape", angle: 0 };
    const away = { ...aimed, angle: Math.PI / 2 };

    expect(escape(view({ beetles: [aimed] } as unknown as Partial<View>), { x: 4, z: 0.3 })).toEqual({ x: 0, z: 1 });
    expect(escape(view({ beetles: [away] } as unknown as Partial<View>), { x: 4, z: 0.3 })).toBeNull();
  });

  it("backs off a beetle raising its shell", () => {
    const beetles = [{ id: 1, x: 0, z: 0, act: "raise", angle: 0 }];

    expect(escape(view({ beetles } as unknown as Partial<View>), { x: 0, z: 1.5 })).toEqual({ x: 0, z: 1 });
  });
});
