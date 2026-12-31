// The defensive plants, the compost heap and the things that lie on the farm in the morning, put together like the kits in kits.mjs.
import { bowl, corners, disc, leaves, plank, post, pumpkin } from "./kits.mjs";

const CROPS_PACK = "Nature Crops Pack - Jan 2020/FBX/";
/** Orange petals and a gold heart. */
const flowers = (size, at, lean) => ({ from: "Flowers", colors: { Cyan: "Orange", Yellow: "Yellow" }, size, at, lean });
const sprout = (from, size, at, lean) => ({ from: `${CROPS_PACK}${from}`, colors: { DarkGreen2: "Green", Cyan: "Orange" }, size, at, lean });
const bramble = (from, size, at, lean) => ({ from: `${CROPS_PACK}${from}`, colors: { Green_Bush: "DarkGreen", DarkBrown: "DarkWood", Berry: "White" }, size, at, lean });
/** A pale mushroom, the puffball before it rounds out. */
const cap = (from, size, at, lean) => ({ from: `${CROPS_PACK}${from}`, colors: { Mushroom1: "LightWood", Red: "White" }, size, at, lean });
/** A real red mushroom, to eat. */
const toadstool = (size, at, lean) => ({ from: `${CROPS_PACK}Mushroom_Harvested`, colors: { Mushroom1: "Red", Red: "White" }, size, at, lean });
/** The tip of a carrot's root, below its second ring. */
const ROOT_TIP = [[-1, -1, -1], [1, -0.4, 1]];
/** A tapered spike, pale: only the tip of a carrot, because a farm may grow hundreds of bushes with five pricks each. */
const spike = (size, at, lean) => ({ from: "Carrot_Crop", colors: { LightOrange: "White" }, keep: ROOT_TIP, turn: [180, 0, 0], size, at, lean });
const ball = (size, at) => pumpkin("White", null, size, at);

const SLATS = [0.06, 0.26, 0.46];

export const garden = {
  Marigold_1: [sprout("Flower_1", [0.36, 0.3, 0.36])],
  Marigold_2: [sprout("Flower_3", [0.5, 0.5, 0.5])],
  Marigold_3: [flowers([1.2, 0.8, 1.2]), leaves([0.4, 0.26, 0.1], [0.24, 0, 0.12], [-30, 40, 0]), leaves([0.36, 0.24, 0.1], [-0.22, 0, -0.1], [-30, 220, 0])],

  Thornbush_1: [bramble("BushBerries_1", [0.45, 0.32, 0.45])],
  Thornbush_2: [bramble("BushBerries_2", [0.75, 0.55, 0.75])],
  Thornbush_3: [bramble("BushBerries_4", [1.05, 0.78, 1.05])],
  // One of the five pricks a grown bush has, drawn on its own so they can be lost one by one.
  ThornSpike: [spike([0.12, 0.42, 0.12])],

  Puffball_1: [cap("Mushroom_1", [0.26, 0.22, 0.26])],
  Puffball_2: [cap("Mushroom_3", [0.42, 0.4, 0.42])],
  Puffball_3: [
    ball([0.72, 0.6, 0.7], [0, 0.02, 0]),
    ...[[0.16, 0.42, 0.1], [-0.12, 0.46, -0.06], [0.02, 0.52, -0.16], [-0.2, 0.34, 0.16]].map((at) => disc("LightWood", 0.09, 0.04, at, [0, 0, 20])),
    leaves([0.3, 0.16, 0.08], [0.3, 0, 0.1], [-40, 70, 0]),
  ],

  // Slatted sides around a dark mound, with tops and vines on it.
  CompostHeap: [
    ...corners(0.62, 0.52).map(([x, z]) => post("Wood", [0.12, 0.78, 0.12], [x, 0, z])),
    ...SLATS.flatMap((y) => [
      ...[-0.54, 0.54].map((z) => plank("LightWood", [1.3, 0.14, 0.05], [0, y, z])),
      ...[-0.64, 0.64].map((x) => plank("LightWood", [1.06, 0.14, 0.05], [x, y, 0], [0, 90, 0])),
    ]),
    bowl("DarkWood", "DarkWood", [1.2, 0.7, 1], [0, 0.72, 0], [180, 0, 0]),
    leaves([0.44, 0.3, 0.1], [0.18, 0.62, 0.08], [-50, 30, 0]),
    leaves([0.38, 0.26, 0.1], [-0.24, 0.58, -0.12], [-40, 200, 0]),
    disc("Orange", 0.2, 0.08, [-0.1, 0.7, 0.16], [0, 0, 30]),
    disc("Yellow", 0.28, 0.05, [0.26, 0.66, -0.16], [10, 0, -20]),
  ],
  // One compost, ready to carry.
  CompostBasket: [bowl("Wood", "Wood", [0.52, 0.3, 0.52]), disc("DarkWood", 0.44, 0.12, [0, 0.2, 0]), leaves([0.2, 0.14, 0.06], [0.06, 0.26, 0], [-40, 30, 0])],

  Branch: [plank("Wood", [1.1, 0.13, 0.13], [0, 0.01, 0], [0, 0, 4]), plank("Wood", [0.5, 0.07, 0.07], [0.26, 0.04, 0.16], [0, -40, 8]), leaves([0.3, 0.22, 0.08], [0.46, 0.02, 0.3], [-70, 60, 0]), leaves([0.24, 0.18, 0.07], [-0.44, 0.04, -0.06], [-70, 200, 0])],
  Mushrooms: [toadstool([0.32, 0.32, 0.32], [0, 0, 0]), toadstool([0.24, 0.26, 0.24], [0.2, 0, 0.12], [0, 50, 10]), toadstool([0.2, 0.2, 0.2], [-0.14, 0, 0.16], [0, 120, -12])],
  LostCrate: [
    ...[-0.18, 0, 0.18].map((z) => plank("LightWood", [0.62, 0.05, 0.18], [0, 0.02, z])),
    ...corners(0.3, 0.24).map(([x, z]) => post("Wood", [0.08, 0.36, 0.08], [x, 0, z])),
    ...[0.06, 0.22].flatMap((y) => [
      ...[-0.26, 0.26].map((z) => plank("LightWood", [0.66, 0.12, 0.04], [0, y, z])),
      ...[-0.32, 0.32].map((x) => plank("LightWood", [0.54, 0.12, 0.04], [x, y, 0], [0, 90, 0])),
    ]),
    pumpkin("White", null, [0.3, 0.26, 0.26], [0.06, 0.3, 0]),
    disc("Red", 0.14, 0.06, [0.06, 0.52, 0]),
  ],
};
