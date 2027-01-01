import { describe, expect, test } from "vitest";
import type { GameEvent } from "../../../shared/state";
import { KITCHEN, WELL } from "../../../shared/tuning";
import { cuesFor, type Ears, RELOADS } from "./cues";
import { SOUNDS } from "./sounds";
import { generate, RATE } from "./synth";

const ears: Ears = { slot: 0, self: { x: 0, z: 0 }, partner: { x: 9, z: 0 }, downed: [] };
const names = (event: GameEvent) => cuesFor(event, ears).map(({ name }) => name);
function first(event: GameEvent, from = ears) {
  const [cue] = cuesFor(event, from);
  if (!cue) throw new Error(`${event.type} made no sound`);
  return cue;
}

test("your own actions are at full volume wherever they land", () => {
  expect(first({ type: "shot", slot: 0, weapon: "shooter", x: 0, z: 0, angle: 0, distance: 9 })).toMatchObject({ name: "shot", gain: 1, pan: 0 });
  expect(first({ type: "killed", enemy: "slug", id: 1, slot: 0, damage: 5, poise: 2, weak: false, armored: false, angle: 0, x: 8, z: 0 }).gain).toBe(1);
  expect(first({ type: "empty", slot: 0 }).gain).toBe(1);
});

test("a hit that Last stand took the edge off is a hit, and then the shimmer of a perfect dodge", () => {
  const hurt = { type: "hurt", slot: 0, by: 4, damage: 55, angle: 0, x: 0, z: 0 } as const;

  expect(names(hurt)).toEqual(["hurt"]);
  expect(names({ ...hurt, stood: true })).toEqual(["hurt", "perfectDodge"]);
});

test("a shoulder in a slug's side is a soft thump and no hit", () => {
  const shove = { type: "hit", enemy: "slug", id: 1, slot: 0, damage: 0, poise: 6, weak: false, armored: false, angle: 0, x: 0, z: 0 } as const;

  expect(names(shove)).toEqual(["composted"]);
  expect(names({ ...shove, damage: 8 })).toEqual(["hit"]);
});

test("crossfire has a mark of its own on top of the hit, as loud for the partner's half as for one's own", () => {
  const hit = { type: "hit", enemy: "slug", id: 1, slot: 0, damage: 9, poise: 18, weak: false, armored: false, angle: 0, x: 0, z: 0, crossed: true } as const;
  const gainOf = (slot: 0 | 1) => cuesFor({ ...hit, slot }, ears).find(({ name }) => name === "crossed")?.gain;

  expect(names(hit)).toEqual(["hit", "crossed"]);
  expect(names({ ...hit, crossed: undefined })).toEqual(["hit"]);
  expect(gainOf(1)).toBe(gainOf(0));
});

test("the partner's actions come from where the partner is, and never match your own", () => {
  const far = first({ type: "empty", slot: 1 });
  const close = first({ type: "empty", slot: 1 }, { ...ears, partner: ears.self });

  expect(far.pan).toBeGreaterThan(0.3);
  expect(far.gain).toBeLessThan(0.5);
  expect(close.gain).toBeLessThan(1);
});

test("a slug's meal is heard from its tile, fainter from across the farm", () => {
  const near = first({ type: "eaten", tile: 0 }, { ...ears, self: { x: -3, z: 0 } });
  const far = first({ type: "eaten", tile: 0 }, { ...ears, self: { x: 11, z: -11 } });

  expect(near.gain).toBeGreaterThan(far.gain * 2);
  expect(far.pan).toBeLessThan(0);
});

test("a partner going down and a dish about to burn are never faint", () => {
  const corner = { ...ears, self: { x: -12, z: 12 }, partner: { x: 12, z: -12 } };

  for (const event of [{ type: "downed", slot: 1 }, { type: "done", stove: 1 }, { type: "burnt", stove: 0 }] as const) {
    expect(first(event, corner)).toMatchObject({ gain: 1 });
    expect(first(event, corner).pan).toBeGreaterThan(0);
  }
});

test("wells, boards, stoves and the crate sound from where they stand", () => {
  const at = (x: number) => ({ ...ears, slot: 1, self: { x, z: 0 } }) as const;

  expect(first({ type: "refilled", slot: 0 }, at(WELL.x)).pan).toBeCloseTo(0);
  expect(first({ type: "chopped", slot: 0, dish: "soup" }, at(KITCHEN.board.x)).pan).toBeCloseTo(0);
  expect(first({ type: "taken", slot: 0, stove: 1, dish: "soup" }, at(KITCHEN.stoves[1].x)).pan).toBeCloseTo(0);
  expect(first({ type: "delivered", slot: 0, dish: "soup", paid: 0, worth: 20 }, at(KITCHEN.crate.x)).pan).toBeCloseTo(0);
});

test("coins are heard only when money comes in", () => {
  expect(names({ type: "delivered", slot: 1, dish: "soup", paid: 0, worth: 20 })).toEqual(["delivered"]);
  expect(names({ type: "delivered", slot: 1, dish: "soup", paid: 14, worth: 14 })).toEqual(["delivered", "coins"]);
  expect(names({ type: "vanArrived", paid: 0, tip: 0 })).toEqual(["vanArrived"]);
  expect(names({ type: "vanArrived", paid: 60, tip: 0 })).toEqual(["vanArrived", "coins"]);
});

test("a tip and a raise are celebrated, after what caused them", () => {
  const tipped = cuesFor({ type: "vanArrived", paid: 60, tip: 12 }, ears);

  expect(tipped.map(({ name }) => name)).toEqual(["vanArrived", "coins", "celebration"]);
  expect(tipped.map(({ wait }) => wait)).toEqual(tipped.map(({ wait }) => wait).sort((a, b) => a - b));
  expect(names({ type: "vanLeft", orderMet: true, raised: false })).toEqual(["vanLeft"]);
  expect(names({ type: "vanLeft", orderMet: true, raised: true })).toEqual(["vanLeft", "celebration"]);
});

test("every weapon, and every kind of enemy, sounds like itself", () => {
  const shot = { type: "shot", slot: 0, x: 0, z: 0, angle: 0, distance: 9 } as const;
  const hit = { type: "hit", id: 1, slot: 0, damage: 5, poise: 2, weak: false, armored: false, angle: 0, x: 0, z: 0 } as const;

  expect((["shooter", "crossbow", "mortar"] as const).map((weapon) => first({ ...shot, weapon }).name)).toEqual(["shot", "shotCrossbow", "shotMortar"]);
  expect((["slug", "crow"] as const).map((enemy) => first({ ...hit, enemy }).name)).toEqual(["hit", "crowHit"]);
  expect(first({ ...hit, type: "killed", enemy: "crow" }).name).toBe("crowKilled");
  expect([first({ ...hit, enemy: "slug", weak: true }).name, first({ ...hit, enemy: "slug", armored: true }).name]).toEqual(["weakHit", "clink"]);
});

describe("the Pink Wobbler", () => {
  const swung = { type: "swung", slot: 0, x: 0, z: 0, angle: 0 } as const;
  const hit = { type: "hit", id: 1, enemy: "slug", slot: 0, damage: 10, poise: 6, weak: false, armored: false, angle: 0, x: 0, z: 0 } as const;

  test("whooshes when it is swung, and nothing is loaded after", () => {
    expect(cuesFor(swung, ears, 0.45).map(({ name }) => name)).toEqual(["swung"]);
  });

  test("squeaks on top of every hit and kill by whoever holds it, and of nobody else's", () => {
    const holding = { ...ears, toys: [0] as const };

    expect(cuesFor(hit, holding).map(({ name }) => name)).toEqual(["hit", "squeak"]);
    expect(cuesFor({ ...hit, type: "killed" }, holding).map(({ name }) => name)).toEqual(["killed", "squeak"]);
    expect(cuesFor({ ...hit, slot: 1 }, holding).map(({ name }) => name)).toEqual(["hit"]);
    expect(cuesFor({ ...hit, slot: null }, holding).map(({ name }) => name)).toEqual(["hit"]);
    expect(names(hit)).toEqual(["hit"]);
  });

  test("is heard falling from anywhere on the farm, by both players", () => {
    const far = { ...ears, self: { x: -12, z: 12 } };

    expect(first({ type: "rareDropped", drop: "wobbler", x: 12, z: -12 }, far)).toMatchObject({ name: "rareDropped", gain: 1 });
    expect(first({ type: "rareFound", slot: 1, drop: "wobbler", level: 1, left: false, x: 12, z: -12 }, far)).toMatchObject({ name: "rareFound", gain: 1 });
  });

  test("a crate squawks as it falls, so nobody takes it for the weapon, and is heard as far", () => {
    const far = { ...ears, self: { x: -12, z: 12 } };

    expect(first({ type: "rareDropped", drop: "ribbonCrate", x: 12, z: -12 }, far)).toMatchObject({ name: "crateDropped", gain: 1 });
  });
});

test("a whoopee cushion is heard on top of its wearer's dodge, and a partner's from where they are", () => {
  const dodge = { type: "rolled", slot: 1 } as const;
  const [roll, cushion] = cuesFor(dodge, { ...ears, cushion: true });

  expect([roll?.name, cushion?.name]).toEqual(["rolled", "whoopee"]);
  expect(cushion?.gain).toBeLessThan(0.5);
  expect(cushion?.pan).toBeGreaterThan(0.3);
  expect(names(dodge)).toEqual(["rolled"]);
});

test("a ping is never faint, and one about danger sounds different", () => {
  const ping = { type: "pinged", slot: 1, id: null, x: 12, z: -12 } as const;

  expect(first({ ...ping, kind: "stove" })).toMatchObject({ name: "pinged", gain: 1 });
  expect(first({ ...ping, kind: "enemy" })).toMatchObject({ name: "pingedDanger", gain: 1 });
  expect(first({ ...ping, kind: "place" }).pan).toBeGreaterThan(0);
});

test("whatever a downed player points at is a call for help, and sounds like one", () => {
  const ping = { type: "pinged", slot: 1, id: null, x: 12, z: -12, kind: "place" } as const;

  expect(first(ping, { ...ears, downed: [1] }).name).toBe("pingedDanger");
  expect(first(ping, { ...ears, downed: [0] }).name).toBe("pinged");
});

test("a turret is heard from where it stands, and a wall that breaks from anywhere", () => {
  const far = { ...ears, self: { x: -12, z: 12 } };

  expect(first({ type: "turretShot", turret: 1, x: 12, z: -12, angle: 0, distance: 7 }, far).gain).toBeLessThan(0.3);
  expect(first({ type: "broken", square: 0 }, far).gain).toBe(1);
});

test("each make of turret is heard as what it is: the scarecrow's pop, a mortar's thump, a bolt's twang, and a rattle's clap from where it stands", () => {
  const fired = { type: "turretShot", turret: 3, x: 4, z: 0, angle: 0, distance: 7 } as const;

  expect([first(fired), first({ ...fired, make: "mortar" }), first({ ...fired, make: "bolt" })].map(({ name }) => name)).toEqual(["turretShot", "turretMortar", "turretBolt"]);
  expect(first({ type: "rattled", turret: 3, crow: 9, x: 4, z: 0 })).toMatchObject({ name: "rattled", wait: 0 });
  expect(first({ type: "rattled", turret: 3, crow: 9, x: 4, z: 0 }).pan).toBeGreaterThan(0);
});

describe("beetles, spitters and the queen", () => {
  test("each have their own sound", () => {
    expect(first({ type: "scraped", id: 1, angle: 0, x: 0, z: 0 }, ears).name).toBe("scrape");
    expect(first({ type: "swelled", id: 2, x: 0, z: 0 }, ears).name).toBe("swell");
    expect(first({ type: "splashed", id: 3, kind: "clod", x: 0, z: 0 }, ears).name).toBe("clods");
    expect(first({ type: "called", id: 4, x: 0, z: 0 }, ears).name).toBe("queenCall");
    expect(first({ type: "killed", enemy: "spitter", id: 2, slot: 0, damage: 9, angle: 0, poise: 0, weak: false, armored: false, x: 0, z: 0 }, ears).name).toBe("spitterKilled");
  });

  test("a bloated slug is heard swelling and bursting, from where it is", () => {
    for (const event of [{ type: "bloating", id: 5, seconds: 1.2 }, { type: "popped", id: 5 }] as const) {
      const [cue] = cuesFor({ ...event, x: 6, z: 0 }, ears);

      expect(cue?.name).toBe(event.type);
      expect(cue?.pan).toBeGreaterThan(0);
    }
  });

  test("a warning books no charge or spit, since a stagger, a heavy shot or a kill can still call it off", () => {
    expect(names({ type: "scraped", id: 1, angle: 0, x: 0, z: 0 })).toEqual(["scrape"]);
    expect(names({ type: "swelled", id: 2, x: 0, z: 0 })).toEqual(["swell"]);
  });

  test("a beetle on its back and a belly that opens are heard a moment after the crash and the slam", () => {
    expect(names({ type: "crashed", id: 1, flipped: true, x: 0, z: 0 })).toEqual(["crashed", "flipped"]);
    expect(names({ type: "crashed", id: 1, flipped: false, x: 0, z: 0 })).toEqual(["crashed"]);
    expect(names({ type: "slammed", id: 1, x: 0, z: 0 })).toEqual(["slammed", "opened"]);
  });
});

const picked = (note: number, more: Partial<Extract<GameEvent, { type: "harvested" }>> = {}): GameEvent => ({
  type: "harvested",
  slot: 0,
  tile: 0,
  crop: "carrot",
  quality: "normal",
  count: 1,
  extra: 0,
  note,
  surprise: null,
  ...more,
});

test("picks in a streak climb a scale, and never fall back down until it ends", () => {
  const pitches = [0, 1, 2, 3, 4, 5, 6, 7, 12, 30].map((note) => first(picked(note)).pitch ?? 1);

  for (const [index, pitch] of pitches.entries()) if (index > 0) expect(pitch).toBeGreaterThanOrEqual(pitches[index - 1] ?? 0);
  expect(pitches[0]).toBe(1);
  expect(pitches[4]).toBeGreaterThan(1.3);
});

test("fine crops sparkle, and each surprise has its own sound", () => {
  expect(names(picked(0, { quality: "good" }))).toEqual(["harvested", "pickFine"]);
  expect(names(picked(0, { surprise: "twin" }))).toEqual(["harvested", "pickTwin"]);
  expect(names(picked(0, { surprise: "giant" }))).toEqual(["harvested", "pickGiant"]);
  expect(names(picked(0, { surprise: "golden", quality: "golden" }))).toEqual(["harvested", "pickGolden"]);
});

test("a tile that Green thumb makes grow sparkles over the pour, and no other watered tile does", () => {
  expect(names({ type: "watered", slot: 0, tile: 4, grew: true })).toEqual(["watered", "pickFine"]);
  expect(names({ type: "watered", slot: 0, tile: 5 })).toEqual(["watered"]);
});

test("each find sounds like what it is", () => {
  expect(names({ type: "found", slot: 0, kind: "branch", x: 0, z: 0 })).toEqual(["foundBranch"]);
  expect(names({ type: "found", slot: 0, kind: "mushrooms", x: 0, z: 0 })).toEqual(["foundMushrooms"]);
  expect(names({ type: "found", slot: 0, kind: "crate", x: 0, z: 0 })).toEqual(["foundCrate"]);
});

test("what an enemy leaves sounds like what it is, and is heard from anywhere", () => {
  const far = { ...ears, self: { x: 20, z: 20 } };
  for (const [material, name] of [["slime", "gainedSlime"], ["feathers", "gainedFeathers"], ["shell", "gainedShell"]] as const) {
    expect(first({ type: "gained", material, slot: null, x: -20, z: -20 }, far)).toMatchObject({ name, gain: 1 });
  }
});

test("a cleared tile chimes only when seeds turn up", () => {
  expect(names({ type: "clearedTile", slot: 0, tile: 80, seeds: null })).toEqual(["clearedTile"]);
  expect(names({ type: "clearedTile", slot: 0, tile: 80, seeds: "tomato" })).toEqual(["clearedSeeds"]);
});

test("a barb, a mark, a sticky shell and a spring stock's throw each have their own sound", () => {
  expect(names({ type: "bleeding", enemy: "slug", id: 1, seconds: 3, x: 0, z: 0 })).toEqual(["bleeding"]);
  expect(names({ type: "tagged", enemy: "crow", id: 2, by: 0, seconds: 4, x: 0, z: 0 })).toEqual(["tagged"]);
  expect(names({ type: "stuck", slot: 0, enemy: "beetle", id: 3, seconds: 1, x: 0, z: 0 })).toEqual(["stuck"]);
  expect(names({ type: "thrown", slot: 0, angle: 0, meters: 2.5, x: 0, z: 0 })).toEqual(["thrown"]);
});

test("a thief knocked off its crop pops, from where the crop stands", () => {
  const near = first({ type: "thrownOff", enemy: "slug", id: 1, tile: 0 }, { ...ears, self: { x: -3, z: 0 } });
  const far = first({ type: "thrownOff", enemy: "crow", id: 2, tile: 0 }, { ...ears, self: { x: 11, z: -11 } });

  expect(near.name).toBe("thrownOff");
  expect(near.gain).toBeGreaterThan(far.gain);
});

describe("the sound of a reload", () => {
  const shot = { type: "shot", slot: 0, x: 0, z: 0, angle: 0, distance: 9 } as const;
  const weapons = ["shooter", "crossbow", "mortar", "blunderbuss"] as const;

  test("follows every weapon's shot, each with its own", () => {
    const heard = weapons.map((weapon) => cuesFor({ ...shot, weapon }, ears, 1).map(({ name }) => name));

    expect(heard).toEqual([["shot", "reloadShooter"], ["shotCrossbow", "reloadCrossbow"], ["shotMortar", "reloadMortar"], ["blunderbuss", "reloadBlunderbuss"]]);
  });

  test("lasts exactly as long as the weapon waits, so a quicker weapon is heard to be quicker", () => {
    for (const weapon of weapons) {
      for (const wait of [0.15, 0.45, 1, 1.4]) {
        const reload = cuesFor({ ...shot, weapon }, ears, wait)[1];

        expect(RELOADS[weapon].seconds / (reload?.pitch ?? 0)).toBeCloseTo(wait);
        expect(reload?.wait).toBe(0);
      }
    }
  });

  test("comes from where the shot came from, as loud as it for whoever hears it", () => {
    const [fired, reload] = cuesFor({ ...shot, weapon: "mortar", slot: 1, x: 9 }, ears, 1.4);

    expect(reload).toMatchObject({ gain: fired?.gain, pan: fired?.pan });
    expect(fired?.gain).toBeLessThan(0.5);
  });

  test("is left out when nobody knows how long the weapon waits", () => {
    expect(names({ ...shot, weapon: "crossbow" })).toEqual(["shotCrossbow"]);
    expect(cuesFor({ ...shot, weapon: "crossbow" }, ears, 0).map(({ name }) => name)).toEqual(["shotCrossbow"]);
  });

  test("is made to fit the wait it is played over, and stays far under its shot", () => {
    for (const weapon of weapons) {
      const { name, seconds } = RELOADS[weapon];
      const { source, level } = SOUNDS[name];
      const fired = cuesFor({ ...shot, weapon }, ears)[0];
      if (typeof source === "string" || !fired) throw new Error("A reload is generated");

      expect(generate(source).length / RATE).toBeLessThanOrEqual(seconds);
      expect(level).toBeLessThanOrEqual(SOUNDS[fired.name].level - 6);
    }
  });
});
