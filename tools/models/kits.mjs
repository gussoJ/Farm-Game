// Models put together from pieces of other Quaternius models, for things his unpacked sets do not have.
// Each piece takes a model, says which of its materials to keep and what to call them (palette.ts colors them by that name),
// and gives its size and the place of its base, both in meters.

const upright = [-90, 0, 0];
const STONES = [[-1, -0.1, -1], [1, 1, 1]];
const RAMP = [[-0.3, -0.1, 0.6], [0.3, 0.7, 1.3]];
const POST = [[2.7, -0.1, -0.1], [3, 1.2, 0.1]];
const RAIL = [[-3, 0.1, -0.06], [3, 0.5, 0.06]];

/** Half a coconut, hollow side up. */
const bowl = (outer, inner, size, at) => ({ from: "Coconut_Half", colors: { DarkBrown: outer, White: inner }, turn: upright, size, at });
/** A coconut pressed flat: the surface of something liquid or a round slice. */
const disc = (color, width, height, at, lean) => ({ from: "PalmTree_Crop", colors: { Coconuts: color }, size: [width, height, width], at, lean });
/** One ramp of the chicken coop, laid flat: a plank with cleats. */
const plank = (color, size, at, lean) => ({ from: "ChickenCoop", colors: { Brown: color }, keep: RAMP, turn: [48, 0, 0], size, at, lean });
const post = (color, size, at, lean) => ({ from: "Fence", colors: { Brown: color }, keep: POST, size, at, lean });
const rail = (color, size, at, lean) => ({ from: "Fence", colors: { Brown: color }, keep: RAIL, size, at, lean });
/** A section of bamboo: a hollow tub with a hoop at each end. */
const tub = (color, hoops, size, at, lean) => ({ from: "Bamboo_Crop", colors: { Green: color, DarkGreen2: hoops }, size, at, lean });
const carrot = (size, at, lean) => ({ from: "Carrot_Crop", colors: { LightOrange: "LightOrange", Green: "Green", DarkGreen2: "Green" }, size, at, lean });
const leaves = (size, at, lean) => ({ from: "Carrot_1", colors: { Green: "Green" }, size, at, lean });
const pumpkin = (body, stem, size, at, lean) => ({ from: "Pumpkin_Crop", colors: { Orange: body, ...(stem && { Green: stem }) }, size, at, lean });
const tomato = (size, at, lean) => ({ from: "Tomato_Crop", colors: { Red: "Red", DarkGreen: "Green" }, size, at, lean });

const corners = (x, z) => [[-x, -z], [x, -z], [-x, z], [x, z]];

export const kitchen = {
  Stove: [
    { from: "Well", colors: { Grey: "Grey" }, keep: STONES, size: [1.3, 0.8, 1.3] },
    disc("LightOrange", 0.86, 0.14, [0, 0.66, 0]),
    ...corners(0.2, 0.2).map(([x, z]) => post("DarkWood", [0.1, 0.62, 0.1], [x * 1.7, 0.74, z * 1.7], [z * 340, 0, -x * 340])),
  ],
  Pot: [bowl("Grey", "Grey", [0.86, 0.46, 0.86]), disc("DarkWood", 0.7, 0.06, [0, 0.36, 0])],
  Counter: [
    ...corners(0.78, 0.3).map(([x, z]) => post("Wood", [0.16, 0.86, 0.16], [x, 0, z])),
    ...[-0.3, 0.3].map((z) => rail("Wood", [1.6, 0.14, 0.07], [0, 0.3, z])),
    ...[-0.3, 0, 0.3].map((z) => rail("LightWood", [1.9, 0.1, 0.29], [0, 0.84, z])),
  ],
  CuttingBoard: [plank("White", [0.78, 0.07, 0.5])],
  Crate: [
    plank("LightWood", [0.9, 0.06, 0.66], [0, 0.02, 0]),
    ...corners(0.48, 0.36).map(([x, z]) => post("Wood", [0.1, 0.52, 0.1], [x, 0, z])),
    ...[0.04, 0.27].flatMap((y) => [
      ...[-0.36, 0.36].map((z) => rail("LightWood", [0.98, 0.19, 0.05], [0, y, z])),
      ...[-0.48, 0.48].map((x) => rail("LightWood", [0.74, 0.19, 0.05], [x, y, 0], [0, 90, 0])),
    ]),
  ],
  DishSoup: [bowl("Wood", "LightOrange", [0.62, 0.28, 0.62]), disc("LightOrange", 0.54, 0.08, [0, 0.19, 0]), leaves([0.26, 0.16, 0.06], [0.04, 0.24, 0.02], [-50, 30, 0])],
  DishSauce: [bowl("White", "Red", [0.68, 0.2, 0.68]), disc("Red", 0.58, 0.08, [0, 0.12, 0]), tomato([0.22, 0.17, 0.22], [0.06, 0.16, -0.02])],
  DishPie: [bowl("White", "White", [0.74, 0.09, 0.74]), pumpkin("Yellow", null, [0.66, 0.2, 0.66], [0, 0.05, 0]), disc("LightOrange", 0.48, 0.08, [0, 0.19, 0]), leaves([0.2, 0.12, 0.05], [0, 0.25, 0], [-60, 0, 0])],
  ChoppedSoup: [plank("White", [0.72, 0.06, 0.48]), ...[[-0.2, 0.08], [-0.06, -0.08], [0.1, 0.07], [0.22, -0.07]].map(([x, z], i) => disc("LightOrange", 0.2, 0.09, [x, 0.05, z], [0, i * 40, 14]))],
  ChoppedSauce: [plank("White", [0.72, 0.06, 0.48]), ...[[-0.2, 0.06], [0.03, -0.07], [0.22, 0.08]].map(([x, z]) => bowl("Red", "LightOrange", [0.24, 0.13, 0.24], [x, 0.05, z]))],
  ChoppedPie: [plank("White", [0.72, 0.06, 0.48]), bowl("LightOrange", "Yellow", [0.36, 0.2, 0.36], [-0.14, 0.05, 0]), ...[[0.15, 0.1], [0.22, -0.08]].map(([x, z]) => disc("LightOrange", 0.18, 0.09, [x, 0.05, z], [0, 0, 14]))],
};

export const tools = {
  Torch: [
    post("Wood", [0.14, 1.5, 0.14]),
    tub("DarkWood", "Grey", [0.3, 0.26, 0.3], [0, 1.4, 0]),
    { from: "Corn_Crop", colors: { Yellow: "Yellow", DarkGreen2: "LightOrange" }, turn: [0, 0, 90], size: [0.28, 0.62, 0.28], at: [0, 1.5, 0] },
  ],
  WateringCan: [
    tub("Cyan", "Grey", [0.38, 0.36, 0.38]),
    tub("Cyan", "Grey", [0.09, 0.42, 0.09], [0, 0.12, 0.14], [50, 0, 0]),
    { from: "Pumpkin_2", colors: { Green: "Grey" }, size: [0.4, 0.26, 0.12], at: [0, 0.32, 0], lean: [0, 90, 0] },
  ],
  SeedBag: [pumpkin("White", "Red", [0.44, 0.56, 0.4]), leaves([0.22, 0.16, 0.05], [0, 0.18, 0.2], [0, 0, 0])],
};
