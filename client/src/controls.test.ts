import { afterEach, describe, expect, test, vi } from "vitest";
import { squareAt, squareCenter, tileCenter } from "../../shared/field";
import { EMPTY_TREE } from "../../shared/skills";
import { viewOf } from "../../shared/snapshot";
import { type Farm, NO_OUTFIT, type Player } from "../../shared/state";
import { bareFarm, playerIn, testWorld } from "../../shared/testWorld";
import { CROPS, MAX_MESSAGES_PER_SECOND, MORTAR, TICK_HZ, WELL, WORKBENCH } from "../../shared/tuning";
import { createControls } from "./controls";
import { fakeWindow } from "./testWindow";

afterEach(() => vi.unstubAllGlobals());

function setUp() {
  const keys = fakeWindow();
  const send = vi.fn();
  const game = new AbortController();
  const canvas = new EventTarget() as HTMLCanvasElement;
  const roll = vi.fn();
  /** The pointer, in meters on the farm, seen from straight above. */
  let mouse: { x: number; z: number } | null = null;
  const controls = createControls({ canvas, send, groundAt: () => mouse, roll, signal: game.signal });
  const point = (spot: { x: number; z: number }) => {
    mouse = spot;
    canvas.dispatchEvent(Object.assign(new Event("pointermove"), { clientX: 0, clientY: 0 }));
  };
  const click = () => {
    canvas.dispatchEvent(Object.assign(new Event("pointerdown"), { button: 0, clientX: 0, clientY: 0 }));
    keys.release("mouse");
    window.dispatchEvent(new Event("pointerup"));
  };
  return { keys, send, roll, game, controls, point, click, canvas };
}

test("after a reload the player still holds what they held", () => {
  const { send, controls } = setUp();

  controls.takeUp("mortar");
  controls.resend();

  expect(send).toHaveBeenCalledWith({ type: "tool", tool: "mortar" });
});

test("when the server is heard again it is told the interact key is up, unless it is held, since it may have missed the release", () => {
  const { keys, send, controls } = setUp();
  const release = { type: "interact", down: false, tile: null, dish: null };

  controls.resend();
  expect(send).toHaveBeenCalledWith(release);

  keys.press("KeyE");
  send.mockClear();
  controls.resend();
  expect(send).not.toHaveBeenCalledWith(release);
});

test("pausing lets go of the interact key", () => {
  const { keys, send, controls } = setUp();
  keys.press("KeyE");

  controls.setPaused(true);

  expect(send).toHaveBeenCalledExactlyOnceWith({ type: "interact", down: false, tile: null, dish: null });
});

test("tool keys work, but not while paused or after the game is left", () => {
  const { keys, send, game, controls } = setUp();
  controls.setPaused(true);
  keys.press("Digit2");
  expect(send).not.toHaveBeenCalled();

  controls.setPaused(false);
  keys.press("Digit2");
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: "tool", tool: "can" });

  game.abort();
  keys.press("Digit3");
  expect(send).toHaveBeenCalledTimes(1);
});

describe("on the farm", () => {
  const armed = { weapons: { crossbow: 1, mortar: 0, blunderbuss: 0 }, walls: 1, crops: { carrot: 9, tomato: 0, pumpkin: 0, mushroom: 0 } } as const;
  function play(one: Partial<Player> = {}, farm: Partial<Farm> = armed) {
    const world = testWorld({ farm, one });
    const all = setUp();
    const self = playerIn(world, 0);
    const frame = (now = 1000, changes: Partial<Farm> = {}, body: Partial<Player> = {}) =>
      all.controls.update({ ...viewOf(world, 0), ...changes }, { ...self, ...body }, self, now);
    frame();
    all.send.mockClear();
    return { ...all, frame, self };
  }

  test("E held through a lost connection is pressed again once the server is heard again, since the server starts from scratch", () => {
    const { keys, send, frame, controls } = play({ x: WELL.x, z: WELL.z + 1, water: 0 });
    keys.press("KeyE");
    frame();
    send.mockClear();

    controls.resend();
    frame();

    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: "interact", down: true }));
  });

  test("the ripe crop pointed at comes before a nearer one as far off as Long arm reaches: 3 m, not 2.4", () => {
    const [near, far] = [4, 5];
    const tiles = bareFarm().tiles.map((tile, index) => (index === near || index === far ? { ...tile, crop: "carrot" as const, grown: CROPS.carrot.days } : tile));
    const longArm = { ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, longArm: 4 } };
    const { frame, point } = play({ x: tileCenter(far).x - 2.9, z: tileCenter(far).z }, { tiles });
    point(tileCenter(far));

    expect(frame().target).toEqual({ kind: "harvest", tile: near });
    expect(frame(1000, { skills: [longArm, EMPTY_TREE] }).target).toEqual({ kind: "harvest", tile: far });
  });

  test("pressing 3 again moves on to the next weapon, and 4 takes out something to build", () => {
    const { keys, send } = play();

    for (const key of ["Digit3", "Digit3", "Digit4"]) keys.press(key);

    expect(send.mock.calls).toEqual([[{ type: "tool", tool: "shooter" }], [{ type: "tool", tool: "crossbow" }], [{ type: "tool", tool: "wall" }]]);
  });

  test("Space rolls the way the player faces, but not while they are down", () => {
    const { keys, roll, frame, self } = play();
    keys.press("Space");
    frame();
    frame();
    expect(roll).toHaveBeenCalledExactlyOnceWith(self.angle);

    const down = play({ hp: 0 });
    down.keys.press("Space");
    down.frame();
    expect(down.roll).not.toHaveBeenCalled();
  });

  test("F points at where the player stands when the mouse is nowhere, even while down", () => {
    const { keys, send, frame, self } = play({ hp: 0 });

    keys.press("KeyF");
    frame();
    frame();

    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "ping", x: self.x, z: self.z });
  });

  test("G throws a mushroom the way the player points, once a press, and does nothing with none", () => {
    const { keys, send, frame, point, self } = play({}, { pocket: 1 });
    point({ x: self.x, z: self.z + 5 });
    frame();
    send.mockClear();
    keys.press("KeyG");
    frame();
    frame();
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "toss", angle: Math.PI / 2, distance: 5 });

    const none = play();
    none.keys.press("KeyG");
    none.frame();
    expect(none.send).not.toHaveBeenCalled();
  });

  test("at the workbench E makes what is on offer, and Q looks at the next thing", () => {
    const { keys, send, frame } = play({ x: WORKBENCH.x, z: WORKBENCH.z + 1 }, { ...armed, crops: { carrot: 9, tomato: 9, pumpkin: 9, mushroom: 0 }, weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 } });
    expect(frame()).toMatchObject({ craft: "crossbow", target: { kind: "craft" }, prompt: { text: "Make a Carrot Crossbow for 4 carrots" } });

    keys.press("KeyQ");
    expect(frame().craft).toBe("mortar");
    keys.press("KeyE");
    keys.release("KeyE");
    frame();

    expect(send).toHaveBeenCalledWith({ type: "craft", recipe: "mortar" });
    // Pressing once more must not spend crops on something nobody asked for, not even once it cannot get any better.
    expect(frame().craft).toBe("mortar");
    expect(frame(1000, { weapons: { crossbow: 0, mortar: MORTAR.levels.length, blunderbuss: 0 }, outfit: { ...NO_OUTFIT, blueprints: ["sticky"] } }).craft).toBe("mortar");
  });

  describe("with a special still to pick for a level-2 crossbow", () => {
    const owed = { ...armed, crops: { carrot: 99, tomato: 0, pumpkin: 0, mushroom: 0 }, weapons: { crossbow: 2, mortar: 0, blunderbuss: 0 } } as const;
    const atBench = () => play({ x: WORKBENCH.x, z: WORKBENCH.z + 1 }, owed);
    const choose = { type: "choose", blueprint: "twinBolts" };
    /** What was sent that spends or takes something; letting go of E always says so, and that is neither. */
    const taken = (send: ReturnType<typeof vi.fn>) => send.mock.calls.map(([action]) => action as { type: string }).filter(({ type }) => type === "choose" || type === "craft");

    test("the workbench offers the two, with neither picked, and makes nothing until one is taken", () => {
      const { keys, send, frame } = atBench();

      // No sign over the bench either: E means the sign's own button now.
      expect(frame()).toMatchObject({ choice: { weapon: "crossbow", options: ["twinBolts", "barbed"], picked: null }, craft: null, target: null, prompt: null });
      keys.press("KeyE");
      keys.release("KeyE");
      frame();

      expect(taken(send)).toEqual([]);
    });

    test("Q looks at one and then the other, and a fresh E takes the one looked at", () => {
      const { keys, send, frame } = atBench();

      keys.press("KeyQ");
      expect(frame().choice?.picked).toBe("twinBolts");
      keys.press("KeyQ");
      expect(frame().choice?.picked).toBe("barbed");
      keys.press("KeyQ");
      keys.press("KeyE");
      frame();

      expect(taken(send)).toEqual([choose]);
    });

    test("an E held since before one was looked at takes nothing, however long it is held", () => {
      const { keys, send, frame } = atBench();
      keys.press("KeyE");
      frame();

      keys.press("KeyQ");
      frame();
      frame(2000);

      expect(taken(send)).toEqual([]);
      keys.release("KeyE");
      keys.press("KeyE");
      frame(2100);
      expect(taken(send)).toEqual([choose]);
    });

    test("a card picked with the mouse is only looked at; the button under them takes it", () => {
      const { controls, send, frame } = atBench();

      controls.pickSpecial("barbed");
      expect(frame().choice?.picked).toBe("barbed");
      expect(taken(send)).toEqual([]);
      controls.takeSpecial();

      expect(taken(send)).toEqual([{ type: "choose", blueprint: "barbed" }]);
    });

    test("walking away closes it with nothing taken, and it is there again on coming back, with neither picked", () => {
      const { keys, send, frame } = atBench();
      keys.press("KeyQ");
      frame();

      expect(frame(1000, {}, { x: WORKBENCH.x + 8, z: WORKBENCH.z + 8 }).choice).toBeNull();
      keys.press("KeyE");
      keys.release("KeyE");

      expect(frame().choice).toMatchObject({ weapon: "crossbow", picked: null });
      expect(taken(send)).toEqual([]);
    });

    test("at night the bench only crafts, so nothing gets between a fight and its ammunition", () => {
      const { frame } = atBench();

      expect(frame(1000, { phase: "night" })).toMatchObject({ choice: null, craft: "crossbow" });
    });

    test("a second weapon with a pick owed waits a beat, so it looks like the next choice and not the first one refused", () => {
      const { keys, send, frame } = atBench();
      const both = { crossbow: 2, mortar: 2, blunderbuss: 0 };
      keys.press("KeyQ");
      keys.press("KeyE");
      expect(frame(1000, { weapons: both }).choice?.weapon).toBe("crossbow");
      const next = { weapons: both, outfit: { ...NO_OUTFIT, blueprints: ["twinBolts"] } } as const;
      send.mockClear();

      // E and Q in the beat are still about the first: they spend no crops, and pick nothing unseen.
      expect(frame(1100, next)).toMatchObject({ choice: null, craft: null, prompt: null });
      keys.press("KeyQ");
      keys.release("KeyE");
      keys.press("KeyE");
      expect(frame(1500, next)).toMatchObject({ choice: null, craft: null, prompt: null });

      expect(frame(2100, next).choice).toMatchObject({ weapon: "mortar", picked: null });
      expect(taken(send)).toEqual([]);
    });

    test("once one is owned the workbench is the workbench again", () => {
      const { frame } = atBench();

      expect(frame(1000, { outfit: { ...NO_OUTFIT, blueprints: ["barbed"] } })).toMatchObject({ choice: null, craft: "crossbow" });
    });
  });

  test("a double-click builds once, and a later click picks up", () => {
    const { controls, send, frame, point, click, self } = play({ x: 2, z: -6.5 });
    const square = squareAt({ x: 3.5, z: -6.5 }) ?? -1;
    controls.pick("wall");
    point(squareCenter(square));
    send.mockClear();
    const built = { walls: 0, structures: [{ id: 1, kind: "wall", square, hp: 100, cooldown: 0 }] } as const;

    click();
    frame(1000);
    click();
    frame(1200, built);
    expect(send.mock.calls.filter(([{ type }]) => type !== "aim")).toEqual([[{ type: "place", item: "wall", square }]]);

    click();
    frame(2000, built);
    expect(send).toHaveBeenLastCalledWith({ type: "pickUp", square });
    expect(self.hp).toBeGreaterThan(0);
  });

  test("picking up another make of turret puts that one in the hand, ready to set down", () => {
    const { controls, send, frame, point, click } = play({ x: 2, z: -6.5 });
    const square = squareAt({ x: 3.5, z: -6.5 }) ?? -1;
    controls.pick("crowRattle");
    point(squareCenter(square));
    const built = { structures: [{ id: 1, kind: "turret", make: "bolt", square, hp: 0, cooldown: 0 }] } as const;

    click();
    frame(1000, built);

    expect(send).toHaveBeenCalledWith({ type: "pickUp", square });
    expect(send).toHaveBeenLastCalledWith({ type: "tool", tool: "boltThrower" });
    expect(frame(1100, built).tool).toBe("boltThrower");
  });

  test("a click sends where it aims once, and not again while neither the mouse nor the player has moved", () => {
    const { controls, send, frame, point, click, self } = play();
    controls.pick("shooter");
    point({ x: self.x + 3, z: self.z });

    for (const now of [2000, 2200]) {
      click();
      frame(now);
      frame(now + 60);
    }

    expect(send.mock.calls.filter(([{ type }]) => type === "aim")).toHaveLength(1);
  });

  test("letting go just after a shot reaches the server a tick later, since the server fires up to a tick after the player sees the shot", () => {
    const { controls, send, frame, click } = play();
    controls.pick("shooter");
    const letGo = { type: "shoot", down: false };
    click();
    expect(frame(1000).fired).toBe(true);

    frame(1020);
    expect(send).not.toHaveBeenCalledWith(letGo);

    frame(1000 + 1000 / TICK_HZ);
    expect(send).toHaveBeenCalledWith(letGo);
  });

  test("changing weapon just after a shot reaches the server a tick later, so it still fires the shot the player saw", () => {
    const { controls, send, frame, click } = play();
    controls.pick("shooter");
    click();
    expect(frame(1000).fired).toBe(true);
    const crossbow = { type: "tool", tool: "crossbow" };

    vi.stubGlobal("performance", { now: () => 1020 });
    controls.pick("crossbow");
    frame(1020);
    expect(send).not.toHaveBeenCalledWith(crossbow);

    frame(1000 + 1000 / TICK_HZ);
    expect(send).toHaveBeenCalledWith(crossbow);
  });

  test("a trigger held through that change is told to the server only after the new weapon, or the server would let go of it", () => {
    const { controls, send, frame, canvas } = play();
    controls.pick("shooter");
    canvas.dispatchEvent(Object.assign(new Event("pointerdown"), { button: 0, clientX: 0, clientY: 0 }));
    expect(frame(1000).fired).toBe(true);
    send.mockClear();

    vi.stubGlobal("performance", { now: () => 1020 });
    controls.pick("crossbow");
    frame(1020);
    frame(1000 + 1000 / TICK_HZ);

    expect(send.mock.calls).toEqual([[{ type: "tool", tool: "crossbow" }], [{ type: "shoot", down: true }]]);
  });

  test("a second of the fastest clicking while turning takes at most half of what the server allows, so walking, dodging and a bunched-up connection fit too", () => {
    const { controls, send, frame, point, click, self } = play();
    controls.pick("shooter");
    send.mockClear();

    for (let ms = 0; ms < 1000; ms += 20) {
      point({ x: self.x + 3 * Math.cos(ms / 100), z: self.z + 3 * Math.sin(ms / 100) });
      if (ms % 100 === 0) click();
      frame(5000 + ms);
    }

    expect(send.mock.calls.length).toBeLessThanOrEqual(MAX_MESSAGES_PER_SECOND / 2);
  });

  test("a click made while down is forgotten, as the server forgets it, and does not go off when the player is helped up", () => {
    const { controls, frame, click } = play({ hp: 0 });
    controls.pick("shooter");
    click();
    expect(frame(1000).fired).toBe(false);

    expect(frame(1020, {}, { hp: 1 }).fired).toBe(false);
  });

  test("a click made in a dodge goes off when the dodge ends", () => {
    const { controls, frame, click } = play();
    controls.pick("shooter");
    click();
    expect(frame(1000, {}, { roll: 3 }).fired).toBe(false);

    expect(frame(1020).fired).toBe(true);
  });

  const loaded = { ...armed, byproducts: { carrot: 9, tomato: 0, pumpkin: 0, mushroom: 0 } };

  test("with Tumble load a weapon still being loaded is ready when a perfect dodge ends, and says once that the dodge loaded it", () => {
    const { controls, frame, click } = play({}, loaded);
    const skills = [{ ...EMPTY_TREE, knacks: ["tumbleLoad"] as const }, EMPTY_TREE] as const;
    controls.pick("crossbow");
    click();
    expect(frame(1000, { skills }).fired).toBe(true);

    expect([1100, 1120].map((now) => frame(now, { skills }, { roll: 3, empowered: 1 }).loaded)).toEqual([true, false]);
    vi.stubGlobal("performance", { now: () => 1130 });
    click();
    expect(frame(1140, { skills })).toMatchObject({ fired: true, loaded: false });
  });

  test("without it, in a dodge that nothing was dodged with, or thrown back by a spring stock, the weapon goes on waiting after a dodge", () => {
    const { controls, frame, click } = play({}, loaded);
    controls.pick("crossbow");
    click();
    expect(frame(1000).fired).toBe(true);
    expect(frame(1100, {}, { roll: 3, empowered: 1 }).loaded).toBe(false);
    const skills = [{ ...EMPTY_TREE, knacks: ["tumbleLoad"] as const }, EMPTY_TREE] as const;
    expect(frame(1100, { skills }, { roll: 3 }).loaded).toBe(false);
    expect(frame(1100, { skills }, { roll: 3, empowered: 1, thrown: true }).loaded).toBe(false);

    vi.stubGlobal("performance", { now: () => 1130 });
    click();
    expect(frame(1140).fired).toBe(false);
  });

  test("a click waiting for a dodge to end is dropped by switching weapons, as the server drops it", () => {
    const { controls, frame, click } = play();
    controls.pick("crossbow");
    click();
    frame(1000, {}, { roll: 3 });

    controls.pick("shooter");

    expect(frame(1020).fired).toBe(false);
  });

  test("an empty weapon is put away for the Seed Shooter at once, as the server does, and the click goes off with it", () => {
    const { controls, frame, click, send } = play();
    controls.pick("crossbow");
    send.mockClear();
    const dry = { byproducts: { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 } };
    click();

    const shown = frame(1000, dry);

    expect(shown).toMatchObject({ tool: "shooter", fired: true });
    expect(send).not.toHaveBeenCalledWith({ type: "tool", tool: "shooter" });
  });

  test("a player who is down pings themselves, whatever the mouse is over", () => {
    const { keys, send, frame, point, self } = play({ hp: 0 });
    point({ x: self.x + 3, z: self.z });

    keys.press("KeyF");
    frame();

    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "ping", x: self.x, z: self.z });
  });
});
