// The weapons, the workbench and everything that can be built, put together like the kits in kits.mjs.
// Held things point along +z, with the grip of the right hand at the origin.
import { bowl, carrot, corners, disc, leaves, plank, post, pumpkin, tomato, tub } from "./kits.mjs";

/** A post lying along z, from `at` forward. */
const beam = (color, width, height, length, at) => post(color, [width, length, height], at, [90, 0, 0]);
/** A pipe lying along z, from `at` forward. */
const pipe = (color, hoops, width, length, at) => tub(color, hoops, [width, length, width], at, [90, 0, 0]);
/** A flat wheel with teeth. */
const cog = (color, width, height, at, lean) => ({ from: "Base", colors: { Light: color }, keep: [[-1, -0.1, -1], [1, 0.12, 1]], size: [width, height, width], at, lean });
export const straw = (size, at, lean) => ({ from: "Grass_Short", colors: { Green: "Yellow" }, size, at, lean });

const moved = (piece, [x, y, z]) => ({ ...piece, at: [(piece.at?.[0] ?? 0) + x, (piece.at?.[1] ?? 0) + y, (piece.at?.[2] ?? 0) + z] });
/** Pieces made larger or smaller about the origin. */
export const sized = (pieces, factor) => pieces.map((piece) => ({ ...piece, size: piece.size.map((each) => each * factor), at: (piece.at ?? [0, 0, 0]).map((each) => each * factor) }));
/** Pieces that point along +z, tipped up by some degrees about the origin. */
export function raised(pieces, degrees) {
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  return pieces.map(({ at: [x, y, z] = [0, 0, 0], lean: [tip, ...rest] = [0, 0, 0], ...piece }) => ({ ...piece, at: [x, y * cos + z * sin, z * cos - y * sin], lean: [tip - degrees, ...rest] }));
}
/** A tuft of crow feathers, standing on its quills. */
export const plume = (color, size, at, lean) => ({ from: "Grass_Short", colors: { Green: color }, size, at, lean });
/** A plank lying along z. */
const rail = (color, width, height, length, at) => plank(color, [length, height, width], at, [0, 90, 0]);

/** The crossbow without its two grips, for what stands on a post. */
const gripless = (pieces) => pieces.filter(({ colors }) => !Object.values(colors).includes("DarkWood"));

/** Everything of the crossbow but its string, which is drawn by itself so a shot can snap it flat. */
const crossbowFrame = [
  beam("Wood", 0.1, 0.12, 0.98, [0, -0.02, -0.24]),
  post("DarkWood", [0.08, 0.2, 0.09], [0, -0.16, 0.02], [14, 0, 0]),
  post("DarkWood", [0.08, 0.16, 0.09], [0, -0.14, 0.4], [-8, 0, 0]),
  carrot([0.23, 0.98, 0.23], [0, 0.1, 0.8], [-90, 0, 0]),
  // Two bent halves on each side, so the bow curves back toward its string.
  ...[-1, 1].flatMap((side) => [
    plank("LightWood", [0.4, 0.09, 0.1], [side * 0.2, 0.02, 0.6], [0, side * 12, 0]),
    plank("LightWood", [0.36, 0.08, 0.08], [side * 0.5, 0.025, 0.49], [0, side * 34, 0]),
    disc("Yellow", 0.11, 0.1, [side * 0.65, 0.01, 0.38]),
  ]),
  disc("Yellow", 0.15, 0.13, [0, -0.02, 0.6]),
];
const crossbow = [...crossbowFrame, ...[-1, 1].map((side) => plank("White", [0.72, 0.03, 0.03], [side * 0.34, 0.07, 0.24], [0, side * -25, 0]))];

/** The mortar's barrel, from its tomato to its mouth, without the grips. */
const mortarBarrel = [
  tomato([0.46, 0.42, 0.46], [0, 0.04, -0.3], [90, 0, 0]),
  pipe("Red", "Grey", 0.33, 0.46, [0, 0.04, 0]),
  pipe("Grey", "Yellow", 0.39, 0.16, [0, 0.04, 0.4]),
  bowl("Grey", "DarkWood", [0.54, 0.2, 0.54], [0, 0.04, 0.5], [90, 0, 0]),
  leaves([0.42, 0.3, 0.1], [0, 0.14, -0.28], [-40, 0, 0]),
];
const mortar = [
  ...mortarBarrel.slice(0, 4),
  post("DarkWood", [0.09, 0.24, 0.1], [0, -0.3, 0.02], [12, 0, 0]),
  post("DarkWood", [0.09, 0.22, 0.1], [0, -0.28, 0.34], [-8, 0, 0]),
  mortarBarrel[4],
];

/** A wooden stock and a stout barrel that opens into half a pumpkin. The two are also drawn apart, so the gun can break open. */
const blunderbussStock = [beam("Wood", 0.13, 0.16, 0.62, [0, -0.07, -0.42]), post("DarkWood", [0.09, 0.22, 0.1], [0, -0.2, -0.04], [16, 0, 0])];
const blunderbussBarrel = [
  post("DarkWood", [0.09, 0.2, 0.1], [0, -0.17, 0.3], [-10, 0, 0]),
  pipe("DarkWood", "Yellow", 0.22, 0.56, [0, 0.02, 0.02]),
  bowl("Orange", "Yellow", [0.7, 0.34, 0.7], [0, 0.02, 0.62], [90, 0, 0]),
  leaves([0.3, 0.26, 0.1], [0, 0.16, 0.08], [-50, 0, 0]),
];
/** Whole, with its seeds packed in the mouth, as it lies on the workbench. */
const blunderbuss = [...blunderbussStock, ...blunderbussBarrel, disc("White", 0.42, 0.05, [0, 0.02, 0.66], [90, 0, 0])];

/** A short log, driven into the ground to hold a pumpkin in place. */
const stake = (x, z, height, lean) => tub("Wood", "DarkWood", [0.17, height, 0.17], [x, -0.04, z], lean);
const rind = (holes, stem = "Green") => ({ ...pumpkin("Orange", stem, [1.44, 1.16, 1.36], [0, -0.03, 0]), holes });
const flesh = (holes) => ({ ...pumpkin("Yellow", null, [1.32, 0.76, 1.24], [0, -0.02, 0]), holes });
const chunk = (size, at, turn) => bowl("Orange", "Yellow", size, at, [0, turn, 0]);

/** What a better weapon has on top of the one before it. */
const fittings = {
  // Brass along the bow.
  CrossbowII: [
    ...[-1, 1].flatMap((side) => [
      plank("Yellow", [0.34, 0.12, 0.12], [side * 0.2, 0.02, 0.6], [0, side * 12, 0]),
      disc("Yellow", 0.17, 0.15, [side * 0.65, -0.01, 0.38]),
    ]),
    pipe("Yellow", "Yellow", 0.27, 0.1, [0, 0.1, 0.12]),
  ],
  // A second bow behind the first.
  CrossbowIII: [
    ...[-1, 1].flatMap((side) => [
      plank("Grey", [0.36, 0.1, 0.11], [side * 0.18, 0.0, 0.26], [0, side * 12, 0]),
      plank("Grey", [0.3, 0.09, 0.09], [side * 0.44, 0.005, 0.16], [0, side * 34, 0]),
      disc("Red", 0.16, 0.14, [side * 0.57, -0.01, 0.08]),
      plank("White", [0.62, 0.03, 0.03], [side * 0.29, 0.05, -0.04], [0, side * -25, 0]),
    ]),
    pipe("Red", "Yellow", 0.28, 0.12, [0, 0.1, -0.06]),
  ],
  // A brass mouth and bands.
  MortarII: [
    bowl("Yellow", "DarkWood", [0.66, 0.22, 0.66], [0, 0.04, 0.5], [90, 0, 0]),
    pipe("Yellow", "Yellow", 0.4, 0.08, [0, 0.04, 0.1]),
    pipe("Yellow", "Yellow", 0.4, 0.08, [0, 0.04, 0.26]),
  ],
  // Brass bands and a hopper of seeds on top: two seeds more a shot.
  BlunderbussII: [
    pipe("Yellow", "Yellow", 0.27, 0.07, [0, 0.02, 0.12]),
    pipe("Yellow", "Yellow", 0.27, 0.07, [0, 0.02, 0.4]),
    bowl("Yellow", "Orange", [0.26, 0.16, 0.26], [0, 0.17, -0.08]),
  ],
  // An iron lip around the pumpkin and a second, smaller mouth inside it.
  BlunderbussIII: [
    bowl("Grey", "DarkWood", [0.86, 0.2, 0.86], [0, 0.02, 0.7], [90, 0, 0]),
    bowl("Orange", "Red", [0.4, 0.2, 0.4], [0, 0.02, 0.6], [90, 0, 0]),
    ...[-1, 1].map((side) => post("Grey", [0.05, 0.05, 0.5], [side * 0.14, 0.02, 0.2])),
  ],
  // A spare barrel on either side.
  MortarIII: [-1, 1].flatMap((side) => [
    pipe("Red", "Yellow", 0.2, 0.46, [side * 0.28, 0.02, -0.06]),
    bowl("Grey", "DarkWood", [0.28, 0.12, 0.28], [side * 0.28, 0.02, 0.4], [90, 0, 0]),
    tomato([0.24, 0.22, 0.24], [side * 0.28, 0.02, -0.18], [90, 0, 0]),
  ]),
};

export const defense = {
  ...fittings,
  Crossbow: crossbow,
  CrossbowFrame: crossbowFrame,
  // One half of the string, a meter long around its middle: it is stretched from a bow tip to wherever the nock is.
  CrossbowString: [plank("White", [1, 0.04, 0.04], [0, -0.02, 0])],
  CarrotBolt: [carrot([0.15, 0.62, 0.15], [0, 0, 0.36], [-90, 0, 0])],
  Mortar: mortar,
  Blunderbuss: blunderbuss,
  BlunderbussStock: blunderbussStock,
  BlunderbussBarrel: blunderbussBarrel,
  // A handful of seeds pressed into the mouth, ready to go.
  SeedLoad: [disc("White", 0.34, 0.06, [0, 0, 0], [90, 0, 0]), disc("Yellow", 0.2, 0.08, [0, 0, 0.02], [90, 0, 0])],
  TomatoShot: [tomato([0.4, 0.34, 0.4], [0, -0.17, 0])],

  // A pumpkin on its own is 0.59 wide and 0.39 high, and the holes are measured in that.
  WallWhole: [rind([]), stake(0, 0.67, 0.98, [-4, 0, 2]), stake(0, -0.67, 0.98, [4, 0, -2])],
  WallCracked: [
    rind([[[0.04, 0.12, 0.08], [0.3, 0.32, 0.3]], [[-0.3, 0.26, -0.12], [-0.12, 0.4, 0.2]], [[0.1, 0.3, -0.3], [0.3, 0.4, -0.1]]]),
    flesh([[[0.06, 0.1, 0.1], [0.22, 0.4, 0.3]], [[-0.24, 0.26, -0.06], [-0.08, 0.4, 0.14]]]),
    // Dark gashes, where the bites went all the way through.
    pumpkin("DarkWood", null, [1.22, 0.7, 1.14], [0, -0.02, 0]),
    stake(0.04, 0.68, 0.8, [-9, 0, 12]),
    stake(0, -0.67, 0.98, [4, 0, -2]),
    chunk([0.24, 0.12, 0.2], [0.46, 0, 0.66], 30),
  ],
  WallBroken: [
    bowl("Orange", "Yellow", [1.4, 0.56, 1.32], [0, -0.04, 0], [4, 0, -3]),
    disc("DarkWood", 1.02, 0.12, [0, 0.3, 0]),
    stake(0.24, 0.68, 0.5, [-18, 0, 26]),
    stake(-0.1, -0.66, 0.66, [14, 0, 12]),
    chunk([0.34, 0.16, 0.28], [0.5, 0, 0.62], 20),
    chunk([0.24, 0.12, 0.2], [-0.5, 0, 0.64], 100),
    chunk([0.2, 0.1, 0.18], [-0.66, 0, -0.1], 210),
  ],
  // Goes between two walls side by side, half a square along +x.
  WallJoin: [
    ...[-1, 1].flatMap((side) => [0.3, 0.66].map((y) => plank("LightWood", [1.5, 0.14, 0.07], [0, y, side * 0.76], [0, 0, side * (y - 0.48) * 9]))),
    pumpkin("Orange", "Green", [0.62, 0.66, 0.6], [0, 0.4, 0], [0, 40, 0]),
  ],

  TurretBase: [
    cog("Yellow", 1.12, 0.14),
    disc("Grey", 0.86, 0.24, [0, 0.08, 0]),
    tub("Grey", "Yellow", [0.3, 0.46, 0.3], [0, 0.22, 0]),
    cog("LightOrange", 0.56, 0.1, [0, 0.62, 0]),
  ],
  // The farmer's own shirt on a cross of sticks.
  TurretBody: [
    // Without his gloves, which have as many triangles as all the rest.
    { from: "Farmer/Farmer_Body", colors: { LightBlue: "Cyan", Brown: "Red", Beige: "White", Skin: "Wood" }, size: [1.72, 0.74, 0.42], holes: [[[0.58, 1, -1], [1, 2, 1]], [[-1, 1, -1], [-0.58, 2, 1]]] },
    post("Wood", [0.1, 0.4, 0.1], [0, 0.55, -0.02]),
    ...[-1, 1].flatMap((side) => [
      straw([0.3, 0.36, 0.3], [side * 0.56, 0.55, 0], [0, 0, side * -90]),
      disc("Yellow", 0.16, 0.09, [side * 0.4, 0.04, 0.02]),
    ]),
  ],
  TurretGun: [
    { from: "Gun_2", colors: { Light: "Yellow", Dark: "Grey" }, keep: [[-1, 1.1, -1], [1, 2, 2]], size: [0.46, 0.46, 1.36], at: [0, -0.2, 0.32] },
  ],
  TurretHead: [
    pumpkin("White", null, [0.66, 0.58, 0.6]),
    ...[-1, 1].map((side) => straw([0.34, 0.26, 0.34], [side * 0.1, 0.16, 0.04], [150, 0, side * 24])),
    { from: "Farmer/Farmer_Head", colors: { Beige: "Yellow", Red: "Red" }, size: [0.94, 0.44, 0.88], at: [0, 0.4, -0.05], lean: [-16, 0, 0] },
  ],
  // Drawn in a light of their own.
  TurretEyes: [
    ...[-1, 1].map((side) => disc("Yellow", 0.15, 0.06, [side * 0.14, 0.34, 0.27], [78, side * 22, 0])),
    ...[-1, 1].map((side) => plank("Yellow", [0.17, 0.045, 0.04], [side * 0.075, 0.17, 0.28], [0, side * 12, side * 16])),
  ],

  // The three other makes stand on TurretBase where TurretBody does, 0.74 m up, and point along +z as the gun does.
  // The players' mortar, half again as big, tipped up between two cheeks.
  TurretMortar: [
    ...raised(sized(mortarBarrel, 1.45), 52).map((each) => moved(each, [0, 0.46, -0.06])),
    ...raised([tomato([0.52, 0.44, 0.52], [0, 0.06, 0.84], [90, 0, 0])], 52).map((each) => moved(each, [0, 0.46, -0.06])),
    ...[-1, 1].flatMap((side) => [
      post("DarkWood", [0.13, 0.62, 0.3], [side * 0.36, 0, -0.04], [0, 0, side * -5]),
      disc("Yellow", 0.24, 0.1, [side * 0.44, 0.48, -0.04], [0, 0, side * -90]),
    ]),
  ],
  // The players' crossbow, half again as big, loaded, on a short post.
  TurretBolt: [
    ...sized(gripless(crossbow), 1.5).map((each) => moved(each, [0, 0.5, -0.5])),
    tub("Wood", "DarkWood", [0.2, 0.5, 0.2], [0, 0, 0]),
    disc("Yellow", 0.3, 0.1, [0, 0.4, 0]),
  ],
  // A ratchet rattle on a post: a frame reaches out from the cog, and its tongue clacks over the teeth. Crow feathers at both ends.
  TurretRattle: [
    tub("Wood", "DarkWood", [0.2, 0.96, 0.2], [0, 0, 0]),
    cog("Yellow", 0.74, 0.16, [0, 0.78, 0]),
    ...[-1, 1].map((side) => rail("DarkWood", 0.1, 0.12, 1.2, [side * 0.26, 0.8, 0.5])),
    plank("DarkWood", [0.64, 0.2, 0.14], [0, 0.76, 1.1]),
    rail("White", 0.26, 0.06, 0.74, [0, 0.9, 0.7]),
    disc("Red", 0.3, 0.12, [0, 0.94, 0]),
    plume("Grey", [0.5, 0.62, 0.5], [0, 1.02, 0]),
    plume("White", [0.3, 0.4, 0.3], [0.03, 1.04, 0.02], [0, 40, 0]),
    plume("Grey", [0.4, 0.5, 0.4], [0, 0.72, 1.12], [150, 0, 0]),
  ],

  Sprinkler: [
    disc("Grey", 0.42, 0.1, [0, -0.02, 0]),
    tub("Cyan", "Yellow", [0.12, 0.86, 0.12], [0, 0.04, 0]),
    cog("Red", 0.26, 0.05, [0.1, 0.4, 0], [0, 0, -90]),
    disc("Yellow", 0.19, 0.08, [0, 0.86, 0]),
  ],
  SprinklerHead: [
    pipe("Yellow", "Grey", 0.075, 0.62, [0, 0, -0.31]),
    disc("Cyan", 0.18, 0.13, [0, -0.04, 0]),
    ...[-1, 1].map((side) => tub("Grey", "Yellow", [0.1, 0.14, 0.1], [0, 0, side * 0.28], [side * 52, 0, 0])),
  ],

  Workbench: [
    ...corners(0.96, 0.36).map(([x, z]) => post("DarkWood", [0.15, 0.82, 0.15], [x, 0, z])),
    ...[-0.32, 0, 0.32].map((z, index) => plank("LightWood", [2.2, 0.11, 0.335], [0, 0.8, z], [0, 0, (index - 1) * 0.3])),
    plank("Wood", [1.9, 0.08, 0.6], [0, 0.2, 0]),
    // What is kept on the shelf.
    pumpkin("Orange", "Green", [0.46, 0.42, 0.44], [-0.5, 0.27, 0.08]),
    { from: "WoodLog", colors: { Wood: "Wood", LightWood: "LightWood" }, size: [0.3, 0.2, 0.62], at: [0.46, 0.27, 0.02], lean: [0, 84, 0] },
    // The wall of tools.
    ...[-1, 1].map((side) => post("DarkWood", [0.13, 1.86, 0.13], [side * 1, 0, -0.45])),
    ...[1.04, 1.32, 1.6].map((y, index) => plank("Wood", [2.12, 0.27, 0.07], [0, y, -0.44], [0, 0, index - 1])),
    plank("DarkWood", [2.3, 0.09, 0.34], [0, 1.86, -0.38], [10, 0, 0]),
    { from: "Axe_Small", colors: { DarkWood: "LightWood", Grey: "Grey", LightGrey: "White" }, size: [0.28, 0.7, 0.07], at: [-0.72, 1.04, -0.36], lean: [0, 0, 8] },
    { from: "Shovel", colors: { DarkWood: "LightWood", Grey: "Grey", Red: "Red" }, size: [0.22, 0.86, 0.07], at: [-0.34, 1.82, -0.36], lean: [0, 0, 176] },
    cog("Yellow", 0.5, 0.07, [0.16, 1.4, -0.4], [90, 0, 0]),
    cog("Grey", 0.3, 0.08, [0.5, 1.2, -0.4], [90, 20, 0]),
    cog("LightRed", 0.24, 0.08, [0.54, 1.58, -0.4], [90, 0, 0]),
    // Work in progress: a crossbow, a vise and some vines.
    ...crossbow.map((each) => moved(each, [-0.42, 0.98, 0.06])),
    plank("Grey", [0.3, 0.14, 0.2], [0.78, 0.91, 0.22]),
    ...[-0.1, 0.1].map((x) => plank("Grey", [0.06, 0.2, 0.26], [0.78 + x, 1, 0.24])),
    pipe("Yellow", "Grey", 0.06, 0.3, [0.78, 1.05, 0.3]),
    tomato([0.24, 0.2, 0.24], [0.36, 0.9, -0.12]),
    tomato([0.2, 0.17, 0.2], [0.5, 0.9, 0.06]),
    leaves([0.3, 0.26, 0.07], [0.3, 0.9, 0.16], [-70, 40, 0]),
  ],

  BigWateringCan: [
    tub("Cyan", "Yellow", [0.56, 0.46, 0.56]),
    disc("Yellow", 0.6, 0.07, [0, 0.43, 0]),
    tub("Yellow", "Grey", [0.13, 0.56, 0.13], [0, 0.12, 0.2], [50, 0, 0]),
    bowl("Yellow", "Grey", [0.3, 0.14, 0.3], [0, 0.44, 0.58], [50, 0, 0]),
    { from: "Pumpkin_2", colors: { Green: "Yellow" }, size: [0.58, 0.36, 0.15], at: [0, 0.42, 0], lean: [0, 90, 0] },
    disc("Red", 0.2, 0.05, [0.27, 0.23, 0], [0, 0, -90]),
  ],
  // Added around the old stove.
  QuickStove: [
    ...[0.14, 0.56].map((y) => ({ from: "Well", colors: { Grey: "Yellow" }, keep: [[-1, 0.69, -1], [1, 1, 1]], size: [1.24, 0.08, 1], at: [0, y, 0] })),
    ...[-1, 1].map((side) => tub("Yellow", "Grey", [0.16, 0.74, 0.16], [side * 0.56, 0.02, 0.3])),
    tub("Yellow", "Grey", [0.28, 0.34, 0.28], [0.42, 1.36, -0.36]),
    bowl("Grey", "Grey", [0.46, 0.16, 0.46], [0.42, 1.94, -0.36], [180, 0, 0]),
    disc("White", 0.24, 0.07, [-0.3, 0.56, 0.5], [90, 0, 0]),
    plank("Red", [0.1, 0.02, 0.025], [-0.28, 0.58, 0.57], [0, 0, 40]),
  ],

  // Half of a gateway, from its post at the origin along +x.
  Gate: [
    ...[0.1, 1.22, 2.34].map((x) => post("White", [0.12, 1.0, 0.09], [x, 0.02, 0])),
    ...[0.2, 0.52, 0.84].map((y) => plank("White", [2.4, 0.12, 0.06], [1.22, y, 0])),
    ...[0, 1].map((half) => plank("White", [1.26, 0.1, 0.05], [0.66 + half * 1.12, 0.53, 0.03], [0, 0, half ? -30 : 30])),
    disc("Yellow", 0.14, 0.06, [2.34, 0.6, 0.05], [90, 0, 0]),
  ],
  // Covers a pest that a mortar hit.
  TomatoCap: [
    bowl("Red", "Red", [1, 0.4, 1], [0, 0.4, 0], [180, 0, 0]),
    ...[[0.42, 0.1, 0.24], [-0.36, 0.3, 0.2], [0.1, -0.45, 0.26], [-0.2, 0.46, 0.22], [-0.46, -0.16, 0.24]].map(([x, z, width]) => disc("Red", width, 0.34, [x, -0.14, z])),
  ],
};
