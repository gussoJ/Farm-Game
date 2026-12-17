// Models put together from pieces of other Quaternius models, for things his unpacked sets do not have.
// Each piece takes a model, says which of its materials to keep and what to call them (palette.ts colors them by that name),
// and gives its size and the place of its base, both in meters.

export const upright = [-90, 0, 0];
const STONES = [[-1, -0.1, -1], [1, 0.69, 1]];
const RIM = [[-1, 0.69, -1], [1, 1, 1]];
const POST = [[2.7, -0.1, -0.1], [3, 1.2, 0.1]];

/** Half a coconut, hollow side up. */
export const bowl = (outer, inner, size, at, lean) => ({ from: "Coconut_Half", colors: { DarkBrown: outer, White: inner }, turn: upright, size, at, lean });
/** A coconut pressed flat: the surface of something liquid, or a round slice. */
export const disc = (color, width, height, at, lean) => ({ from: "PalmTree_Crop", colors: { Coconuts: color }, size: [width, height, width], at, lean });
/** A fence post. Rough-hewn, so a row of them never looks stamped. */
export const post = (color, size, at, lean) => ({ from: "Fence", colors: { Brown: color }, keep: POST, size, at, lean });
/** The same post lying along x. */
export const plank = (color, size, at, lean) => ({ ...post(color, size, at, lean), turn: [0, 0, 90] });
/** A section of bamboo: a hollow tub with a hoop at each end. */
export const tub = (color, hoops, size, at, lean) => ({ from: "Bamboo_Crop", colors: { Green: color, DarkGreen2: hoops }, size, at, lean });
export const carrot = (size, at, lean) => ({ from: "Carrot_Crop", colors: { LightOrange: "LightOrange", Green: "Green", DarkGreen2: "Green" }, size, at, lean });
export const leaves = (size, at, lean) => ({ from: "Carrot_1", colors: { Green: "Green" }, size, at, lean });
export const pumpkin = (body, stem, size, at, lean) => ({ from: "Pumpkin_Crop", colors: { Orange: body, ...(stem && { Green: stem }) }, size, at, lean });
export const tomato = (size, at, lean) => ({ from: "Tomato_Crop", colors: { Red: "Red", DarkGreen: "Green" }, size, at, lean });

export const corners = (x, z) => [[-x, -z], [x, -z], [-x, z], [x, z]];
/** Three planks held by a darker strip at each end. */
const board = (width, depth) => [
  ...[-1, 0, 1].map((row) => plank("White", [width - 0.06, 0.06, depth / 3 + 0.01], [0, 0, (row * depth) / 3])),
  ...[-1, 1].map((side) => plank("LightWood", [depth + 0.03, 0.075, 0.09], [side * (width / 2 - 0.045), 0, 0], [0, 90, 0])),
];
const BOARD_TOP = 0.055;

export const kitchen = {
  Stove: [
    { from: "Well", colors: { Grey: "LightRed" }, keep: STONES, size: [1.16, 0.72, 0.92] },
    { from: "Well", colors: { Grey: "Grey" }, keep: RIM, size: [1.2, 0.2, 0.96], at: [0, 0.68, 0] },
    disc("LightOrange", 0.7, 0.12, [0, 0.78, 0]),
    ...[-0.14, 0.14].map((z) => plank("Grey", [0.86, 0.05, 0.07], [0, 0.86, z])),
    { from: "Coconut_Half", colors: { DarkBrown: "Grey", White: "LightOrange" }, size: [0.56, 0.44, 0.22], at: [0, 0.12, 0.46] },
    tub("Grey", "Grey", [0.22, 1.5, 0.22], [0.42, 0.2, -0.36]),
  ],
  Pot: [bowl("Grey", "Grey", [0.78, 0.46, 0.78]), disc("DarkWood", 0.64, 0.06, [0, 0.36, 0]), ...[-0.4, 0.4].map((x) => disc("Grey", 0.2, 0.08, [x, 0.36, 0]))],
  Counter: [
    ...[-1, 1].flatMap((side) => [
      ...[-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((place) => post("LightRed", [0.24, 0.84, 0.06], [place * 0.25, 0, side * 0.33])),
      ...[-1, 0, 1].map((place) => post("LightRed", [0.23, 0.84, 0.06], [side * 0.75, 0, place * 0.21], [0, 90, 0])),
      // A solid sheet behind the boards, so the grass does not show between them. The post is notched, so it takes two, one upside down.
      ...[[0, 0], [0.82, 180]].flatMap(([y, flip]) => [
        plank("DarkRed", [1.5, 0.82, 0.05], [0, y, side * 0.28], [flip, 0, 0]),
        plank("DarkRed", [0.6, 0.82, 0.05], [side * 0.7, y, 0], [flip, 90, 0]),
      ]),
      plank("White", [1.62, 0.1, 0.06], [0, 0, side * 0.37]),
    ]),
    ...corners(0.77, 0.35).map(([x, z]) => post("White", [0.11, 0.84, 0.11], [x, 0, z])),
    ...[-0.28, 0, 0.28].map((z) => plank("LightWood", [1.76, 0.1, 0.3], [0, 0.82, z])),
  ],
  CuttingBoard: [...board(0.74, 0.5), plank("Grey", [0.34, 0.03, 0.1], [-0.06, BOARD_TOP, 0.08], [0, 24, 0]), plank("Red", [0.2, 0.05, 0.07], [0.17, BOARD_TOP, -0.02], [0, 24, 0])],
  Crate: [
    ...[-0.28, 0, 0.28].map((z) => plank("LightWood", [0.98, 0.06, 0.29], [0, 0.02, z])),
    ...corners(0.5, 0.4).map(([x, z]) => post("Wood", [0.11, 0.5, 0.11], [x, 0, z])),
    ...[0.04, 0.25].flatMap((y) => [
      ...[-0.42, 0.42].map((z) => plank("LightWood", [1.04, 0.18, 0.05], [0, y, z])),
      ...[-0.52, 0.52].map((x) => plank("LightWood", [0.84, 0.18, 0.05], [x, y, 0], [0, 90, 0])),
    ]),
  ],
  DishSoup: [bowl("Wood", "LightOrange", [0.62, 0.28, 0.62]), disc("LightOrange", 0.54, 0.08, [0, 0.19, 0]), leaves([0.3, 0.2, 0.06], [0.04, 0.25, 0.04], [-60, 30, 0])],
  DishSauce: [bowl("White", "Red", [0.68, 0.2, 0.68]), disc("Red", 0.58, 0.08, [0, 0.12, 0]), tomato([0.24, 0.18, 0.24], [0.06, 0.15, -0.02])],
  DishPie: [
    bowl("White", "White", [0.78, 0.09, 0.78]),
    pumpkin("Yellow", null, [0.68, 0.2, 0.68], [0, 0.05, 0]),
    disc("LightOrange", 0.52, 0.08, [0, 0.18, 0]),
    ...[-0.12, 0.12].flatMap((off) => [plank("Yellow", [0.5, 0.04, 0.07], [0, 0.235, off]), plank("Yellow", [0.5, 0.04, 0.07], [off, 0.24, 0], [0, 90, 0])]),
  ],
  ChoppedSoup: [
    ...board(0.72, 0.48),
    carrot([0.16, 0.5, 0.16], [0.2, BOARD_TOP + 0.08, 0.09], [0, 0, 90]),
    ...[[0.2, -0.12], [0.02, -0.1], [-0.16, -0.12]].map(([x, z], index) => disc("LightOrange", 0.17, 0.09, [x, BOARD_TOP, z], [0, index * 40, 12])),
  ],
  ChoppedSauce: [
    ...board(0.72, 0.48),
    tomato([0.26, 0.22, 0.26], [-0.2, BOARD_TOP, -0.04]),
    ...[[0.06, 0.08], [0.22, -0.08]].flatMap(([x, z]) => [bowl("Red", "Red", [0.24, 0.12, 0.24], [x, BOARD_TOP, z]), disc("Yellow", 0.11, 0.05, [x, BOARD_TOP + 0.05, z])]),
  ],
  ChoppedPie: [
    ...board(0.72, 0.48),
    bowl("LightOrange", "Yellow", [0.4, 0.2, 0.4], [-0.12, BOARD_TOP, 0]),
    ...[[0.2, 0.11], [0.22, -0.1]].map(([x, z]) => disc("LightOrange", 0.17, 0.09, [x, BOARD_TOP, z], [0, 0, 12])),
  ],
};

export const tools = {
  // Points along +z, with the hand at the origin.
  Knife: [post("Red", [0.05, 0.18, 0.06], [0, -0.01, -0.1], [90, 0, 0]), post("White", [0.026, 0.36, 0.12], [0, -0.02, 0.07], [90, 0, 0])],
  Torch: [
    post("Wood", [0.14, 1.5, 0.14]),
    tub("DarkWood", "Grey", [0.3, 0.26, 0.3], [0, 1.4, 0]),
    { from: "Corn_Crop", colors: { Yellow: "Yellow", DarkGreen2: "LightOrange" }, turn: [0, 0, 90], size: [0.28, 0.62, 0.28], at: [0, 1.5, 0] },
  ],
  WateringCan: [
    tub("Cyan", "Grey", [0.4, 0.36, 0.4]),
    tub("Cyan", "Grey", [0.1, 0.44, 0.1], [0, 0.1, 0.14], [50, 0, 0]),
    { from: "Pumpkin_2", colors: { Green: "Grey" }, size: [0.44, 0.3, 0.12], at: [0, 0.32, 0], lean: [0, 90, 0] },
  ],
  SeedBag: [
    pumpkin("White", null, [0.52, 0.42, 0.44]),
    disc("Red", 0.25, 0.09, [0, 0.37, 0]),
    bowl("White", "White", [0.36, 0.15, 0.34], [0, 0.42, 0]),
    disc("Yellow", 0.27, 0.07, [0, 0.49, 0]),
    leaves([0.34, 0.26, 0.07], [0, 0.1, 0.23], [-14, 0, 0]),
  ],
};

/** An ambulance, repainted. The camera mostly sees the roof, so that is where the sign goes. */
export const van = {
  Van: [
    {
      from: "Ambulance",
      colors: { White: "Red", Red: "Red", Material: "Grey", Windows: "Grey", Bumper: "Grey", Lights: "Yellow", Grey: "Grey" },
      size: [2.18, 2.24, 4.4],
    },
    carrot([0.72, 2.5, 0.72], [0, 2.5, 0.75], [-90, 0, 0]),
  ],
};
