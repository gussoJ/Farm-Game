import { readFileSync } from "node:fs";
import { Box3, Matrix4, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { DEFAULT_LOOKS, type Look, LOOKS } from "../../../shared/looks";
import { EMPTY_TREE, type Tree } from "../../../shared/skills";
import type { Tool } from "../../../shared/state";
import { treeWith } from "../../../shared/testWorld";
import { type FarmerBody, farmerOf, readBody, readRare } from "../art/farmerParts";
import type { RareShapes } from "../art/rareParts";
import { createFarmer } from "./farmer";
import type { Items } from "./items";

const open = (name: string) => new GLTFLoader().parseAsync(new Uint8Array(readFileSync(new URL(`../../public/assets/models/${name}`, import.meta.url))).buffer, "");
let bodies: readonly FarmerBody[] = [];
let shapes: RareShapes = () => [];
beforeAll(async () => {
  bodies = await Promise.all(["farmer.glb", "farmwoman.glb"].map(async (file) => readBody(await open(file))));
  shapes = readRare(await open("rare.glb"));
});
beforeEach(() => vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) }));
afterEach(() => vi.unstubAllGlobals());

/** Full agility and strength: 1.15 times as tall, 1.3 times as wide. */
const BIG = treeWith({ agility: 20, strength: 20 });
const place = (rows: readonly { readonly id: string }[], id: string): number => rows.findIndex((row) => row.id === id);
/** A chicken suit with a unicorn's horn on this body. */
function silly(body: 0 | 1): Look {
  const { heads, tops, trousers } = LOOKS.bodies[body];
  const [, , , , ...colors] = DEFAULT_LOOKS[0];
  return [body, place(heads, "chickenSuit"), place(tops, "chickenSuit"), place(trousers, "chickenSuit"), ...colors.slice(0, 4), place(LOOKS.extras, "unicornHorn")] as unknown as Look;
}

/** A farmer that has stood here for a second, looking along +x, with this in hand. */
function standing(look: Look, tree: Tree, tool: Tool) {
  const farmer = createFarmer(farmerOf({ bodies, shapes }, look), () => undefined);
  const state = { x: 0, z: 0, angle: 0, tool, emptyHanded: true, rolling: false, downed: false, carrying: null, chopping: null, helping: null, bigCan: false, weapons: { crossbow: 0, mortar: 0, blunderbuss: 0, wobbler: 1 } } as const;
  for (let frame = 0; frame < 20; frame += 1) farmer.update({ ...state, skills: [tree, EMPTY_TREE] }, () => new Vector3(), 0.05);
  return farmer;
}

describe.each([0, 1] as const)("the body %i, big from its skills", (body) => {
  test("stretches all it wears, a rare suit and the horn on top too", () => {
    const [usual, big] = [EMPTY_TREE, BIG].map((tree) => {
      const { root } = standing(silly(body), tree, "wall");
      root.updateMatrixWorld(true);
      return new Box3().setFromObject(root, true).getSize(new Vector3());
    });

    expect((big?.y ?? 0) / (usual?.y ?? 1)).toBeCloseTo(1.15, 2);
    expect((big?.z ?? 0) / (usual?.z ?? 1)).toBeCloseTo(1.3, 2);
  });

  test("stretches the Pink Wobbler in its hand, and what comes off its end starts where that is drawn", () => {
    const [usual, big] = [EMPTY_TREE, BIG].map((tree) => {
      const farmer = standing(silly(body), tree, "wobbler");
      const drawn: Matrix4[] = [];
      farmer.hands.draw({ draw: (_kind: string, matrix: Matrix4) => { drawn.push(matrix.clone()); } } as unknown as Items);
      const tip = new Vector3();
      farmer.muzzle(tip);
      return { foot: new Vector3().setFromMatrixPosition(drawn[0] ?? new Matrix4()), tip };
    });

    for (const end of ["foot", "tip"] as const) {
      expect((big?.[end].y ?? 0) / (usual?.[end].y ?? 1)).toBeCloseTo(1.15, 2);
      expect((big?.[end].x ?? 0) / (usual?.[end].x ?? 1)).toBeCloseTo(1.3, 2);
    }
  });
});
