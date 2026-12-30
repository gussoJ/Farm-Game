// Phase 4: mushrooms, the new dishes, what enemies leave, the trap and the shell wall, blueprints, boots and belts, weeds.
// Put together like the kits in kits.mjs. Held fittings are measured like the weapons in defense.mjs: grip at the origin, pointing along +z.
import { bowl, carrot, corners, disc, leaves, plank, post, pumpkin, tomato, tub } from "./kits.mjs";

const CROPS_PACK = "Nature Crops Pack - Jan 2020/FBX/";
/** A brown field mushroom: a cream stem under a brown cap. */
const shroom = (from, size, at, lean) => ({ from: `${CROPS_PACK}${from}`, colors: { Mushroom1: "White", Red: "Wood" }, size, at, lean });
const pipe = (color, hoops, width, length, at) => tub(color, hoops, [width, length, width], at, [90, 0, 0]);
const BOARD_TOP = 0.055;
/** A small cutting board, as the chopped dishes in kits.mjs lie on. */
const board = [...[-1, 0, 1].map((row) => plank("White", [0.66, 0.06, 0.17], [0, 0, row * 0.16])), ...[-1, 1].map((side) => plank("LightWood", [0.51, 0.075, 0.09], [side * 0.3, 0, 0], [0, 90, 0]))];
/** A picked mushroom: in this model the cap is the other material. */
const picked = (size, at, lean) => ({ from: `${CROPS_PACK}Mushroom_Harvested`, colors: { Mushroom1: "Wood", Red: "White" }, size, at, lean });
const caps = (places) => places.map(([x, z, size]) => picked([size, size * 0.8, size], [x, BOARD_TOP, z]));

const dishes = {
  // A deep red-brown bowl, chunks of carrot and tomato showing.
  DishStew: [bowl("DarkWood", "Red", [0.66, 0.3, 0.66]), disc("Red", 0.56, 0.08, [0, 0.2, 0]), disc("Orange", 0.16, 0.08, [0.12, 0.24, 0.06]), disc("Orange", 0.14, 0.08, [-0.1, 0.24, -0.08]), tomato([0.16, 0.12, 0.16], [-0.06, 0.22, 0.12])],
  // A black pan with a long handle, full of brown caps.
  DishSkillet: [bowl("Grey", "Grey", [0.66, 0.16, 0.66]), plank("Grey", [0.42, 0.06, 0.08], [0.48, 0.1, 0]), ...caps([[0.1, 0.08, 0.22], [-0.12, 0.04, 0.2], [0.02, -0.14, 0.2]]).map((piece) => ({ ...piece, at: [piece.at[0], 0.1, piece.at[2]] }))],
  // A wide gold platter piled with one of everything.
  DishFeast: [
    bowl("Yellow", "White", [0.92, 0.12, 0.92]),
    pumpkin("Orange", "Green", [0.36, 0.3, 0.36], [0, 0.06, 0]),
    tomato([0.2, 0.18, 0.2], [0.24, 0.06, 0.12]),
    carrot([0.12, 0.42, 0.12], [-0.24, 0.1, 0.06], [0, 0, 80]),
    picked([0.22, 0.2, 0.22], [0.06, 0.06, -0.26]),
  ],
  ChoppedStew: [...board, carrot([0.14, 0.44, 0.14], [0.18, BOARD_TOP + 0.07, 0.08], [0, 0, 90]), tomato([0.22, 0.18, 0.22], [-0.16, BOARD_TOP, -0.04]), disc("Orange", 0.15, 0.08, [0.04, BOARD_TOP, -0.12])],
  ChoppedSkillet: [...board, ...caps([[0.16, 0.06, 0.22], [-0.12, 0.08, 0.2], [0.02, -0.12, 0.18]])],
  ChoppedFeast: [
    ...board,
    pumpkin("Orange", null, [0.24, 0.2, 0.24], [-0.18, BOARD_TOP, -0.04]),
    tomato([0.16, 0.14, 0.16], [0.08, BOARD_TOP, 0.1]),
    picked([0.16, 0.14, 0.16], [0.2, BOARD_TOP, -0.08]),
    disc("Orange", 0.13, 0.08, [0.02, BOARD_TOP, -0.12]),
  ],
};

/** What enemies leave: small and shiny enough to want. */
const drops = {
  DropSlime: [{ ...tomato([0.3, 0.24, 0.3]), colors: { Red: "Cyan", DarkGreen: "White" } }, disc("White", 0.08, 0.04, [0.06, 0.18, 0.05])],
  DropFeathers: [{ ...leaves([0.12, 0.42, 0.06], [0, 0.02, 0], [-80, 20, 0]), colors: { Green: "Grey" } }, { ...leaves([0.11, 0.38, 0.06], [0.06, 0.06, 0.04], [-70, 70, 0]), colors: { Green: "Grey" } }, { ...leaves([0.1, 0.34, 0.06], [-0.05, 0.04, 0.03], [-75, -30, 0]), colors: { Green: "White" } }],
  DropShell: [bowl("Grey", "Black", [0.38, 0.2, 0.34], [0, 0.2, 0], [180, 0, 0]), disc("Yellow", 0.4, 0.04, [0, 0.01, 0]), disc("Cyan", 0.1, 0.03, [0.06, 0.2, 0.04])],
};

/** A beetle's shell, dome up, as wide as `width`, with a gold rim at its foot. */
const dome = (x, y, width, height, tilt = 0) => [
  bowl("Grey", "Black", [width, height, width * 1.1], [x, y + height, 0], [180, 0, tilt]),
  disc("Yellow", width * 1.02, 0.05, [x, y + 0.02, 0], [0, 0, tilt]),
];
const SHELL_STAKES = [-0.7, 0.7].map((x) => tub("Wood", "DarkWood", [0.15, 1.0, 0.15], [x, -0.04, 0]));

/** Built from what enemies leave. */
const built = {
  // A wooden tray of amber glue. The glue itself is drawn apart, so it can shrink as the trap wears out.
  GlueTray: [...[-0.5, 0.5].map((z) => plank("Wood", [1.16, 0.09, 0.1], [0, 0, z])), ...[-0.55, 0.55].map((x) => plank("Wood", [1.0, 0.09, 0.1], [x, 0, 0], [0, 90, 0]))],
  GlueGoo: [disc("Yellow", 1.0, 0.07, [0, 0.03, 0]), disc("Orange", 0.3, 0.05, [0.2, 0.08, -0.16]), disc("Orange", 0.22, 0.05, [-0.24, 0.08, 0.18]), disc("White", 0.12, 0.04, [0.1, 0.1, 0.2])],
  // Beetle shells piled into a wall: two domes and one on top, slate with a gold rim, held by stakes. Then two, then one.
  ShellWall: [...SHELL_STAKES, ...[-0.36, 0.36].flatMap((x) => dome(x, 0, 0.8, 0.78)), ...dome(0, 0.62, 0.66, 0.5)],
  ShellWallCracked: [...SHELL_STAKES, ...dome(-0.36, 0, 0.8, 0.78), ...dome(0.36, 0, 0.62, 0.5, 14), disc("DarkWood", 0.3, 0.05, [-0.3, 0.7, 0.1], [0, 0, 20])],
  ShellWallBroken: [SHELL_STAKES[0], ...dome(-0.2, 0, 0.66, 0.42, -12), bowl("Grey", "Black", [0.3, 0.16, 0.3], [0.42, 0.16, 0.36], [180, 40, 0]), bowl("Grey", "Black", [0.24, 0.12, 0.24], [0.5, 0.12, -0.3], [180, 70, 0])],
};

/** What each blueprint adds to the thing that holds it, in that thing's own frame. */
const fittings = {
  FitTwinBolts: [carrot([0.18, 0.78, 0.18], [0.16, 0.12, 0.72], [-90, 0, 0])],
  FitBarbed: [...[-1, 1].map((side) => post("Red", [0.04, 0.16, 0.04], [side * 0.06, 0.12, 1.12], [-40, 0, side * 50])), disc("Red", 0.1, 0.04, [0, 0.12, 1.04], [90, 0, 0])],
  FitSticky: [disc("Yellow", 0.52, 0.08, [0, 0.04, 0.6], [90, 0, 0]), disc("Orange", 0.16, 0.06, [0.12, -0.12, 0.62], [70, 0, 0])],
  FitTriple: [...[-0.16, 0, 0.16].map((x) => tomato([0.18, 0.16, 0.18], [x, 0.26, 0.1]))],
  FitSlugShot: [{ from: "Rock_2", colors: { Rock: "Grey" }, size: [0.3, 0.3, 0.3], at: [0, -0.12, 0.6] }],
  FitSpringStock: [...[0, 1, 2, 3].map((step) => disc(step % 2 ? "Yellow" : "Grey", 0.18, 0.05, [0, -0.07, -0.56 - step * 0.06], [90, 0, 0]))],
  FitRapid: [pipe("Yellow", "Grey", 0.1, 0.3, [0.1, 0.08, 0.2]), disc("Yellow", 0.18, 0.12, [0, 0.12, 0], [0, 0, 90])],
  FitMarker: [tub("Red", "White", [0.12, 0.16, 0.12], [0, 0.1, 0.1]), post("Red", [0.03, 0.3, 0.03], [0, 0.2, 0.1]), plank("Red", [0.14, 0.1, 0.02], [0.07, 0.42, 0.1])],
  // On the turret's head: a spyglass, or a scowl and a spiked collar.
  FitWatchman: [pipe("Yellow", "Grey", 0.12, 0.46, [0.22, 0.48, -0.06]), disc("Cyan", 0.1, 0.04, [0.22, 0.48, 0.4], [90, 0, 0])],
  FitGrumpy: [...[-1, 1].map((side) => plank("DarkWood", [0.2, 0.06, 0.05], [side * 0.12, 0.44, 0.3], [0, 0, side * -24])), ...[0, 1, 2, 3, 4, 5].map((step) => post("Grey", [0.06, 0.18, 0.06], [Math.cos(step) * 0.34, -0.06, Math.sin(step) * 0.34], [Math.sin(step) * 60, 0, -Math.cos(step) * 60]))],
  // In the kitchen: a slow cooker's lid with a dial. The big pot is the usual one, larger.
  FitSlowCooker: [disc("Grey", 0.72, 0.08, [0, 0.46, 0]), tub("Red", "Grey", [0.12, 0.1, 0.12], [0, 0.5, 0]), disc("White", 0.18, 0.04, [0.2, 0.5, 0.2])],
  // In the field: a barrel of rainwater, or two hives.
  RainBarrel: [tub("Wood", "Grey", [0.7, 0.9, 0.7]), disc("Cyan", 0.6, 0.04, [0, 0.82, 0]), plank("Grey", [0.5, 0.06, 0.06], [0.3, 0.95, 0], [0, 0, -20])],
  Beehives: [
    ...[-0.32, 0.32].flatMap((x) => [
      post("Wood", [0.08, 0.3, 0.08], [x, 0, 0]),
      tub("Yellow", "White", [0.5, 0.52, 0.5], [x, 0.26, 0]),
      disc("DarkWood", 0.12, 0.05, [x, 0.38, 0.24], [90, 0, 0]),
      bowl("White", "White", [0.56, 0.16, 0.56], [x, 0.78, 0], [180, 0, 0]),
    ]),
  ],
};

/** Worn: boots over each foot and a belt round the middle, in the bone's own frame and size. */
const gear = {
  BootLight: [bowl("Cyan", "White", [0.16, 0.12, 0.26], [0, -0.02, 0.03]), tub("Cyan", "White", [0.13, 0.12, 0.13], [0, 0.02, -0.03]), leaves([0.04, 0.12, 0.03], [0.07, 0.04, -0.06], [-20, 90, 30])],
  BootGrippy: [bowl("DarkWood", "Grey", [0.17, 0.12, 0.27], [0, -0.02, 0.03]), tub("DarkWood", "Red", [0.14, 0.14, 0.14], [0, 0.02, -0.03]), ...[-0.06, 0.06].map((z) => plank("Grey", [0.18, 0.03, 0.03], [0, -0.03, z + 0.03]))],
  BootMuddy: [tub("DarkWood", "Wood", [0.16, 0.2, 0.2], [0, -0.04, 0.02]), disc("LightWood", 0.12, 0.03, [0.03, 0.12, 0.08], [70, 0, 0])],
  BeltMedic: [tub("Wood", "Wood", [0.42, 0.06, 0.36]), tub("White", "Red", [0.14, 0.12, 0.08], [0, -0.04, 0.22], [90, 0, 0]), plank("Red", [0.08, 0.025, 0.02], [0, 0.0, 0.26]), plank("Red", [0.025, 0.08, 0.02], [0, -0.03, 0.26])],
  BeltAmmo: [tub("Wood", "Yellow", [0.42, 0.06, 0.36]), ...[-0.1, 0, 0.1].map((x) => carrot([0.05, 0.16, 0.05], [x, -0.06, 0.22]))],
  BeltChef: [tub("White", "White", [0.42, 0.06, 0.36]), plank("White", [0.32, 0.3, 0.02], [0, -0.17, 0.22]), plank("Red", [0.32, 0.04, 0.025], [0, -0.06, 0.23])],
  BeltBuilder: [tub("Wood", "DarkWood", [0.42, 0.06, 0.36]), post("Grey", [0.04, 0.18, 0.04], [0.16, -0.08, 0.2]), plank("Grey", [0.12, 0.05, 0.05], [0.16, 0.02, 0.2]), tub("Yellow", "Wood", [0.1, 0.1, 0.08], [-0.14, -0.04, 0.2], [90, 0, 0])],
};

const place = {
  // Weeds standing on an overgrown tile.
  Weeds: [
    { from: `${CROPS_PACK}Grass_2`, colors: { Green_Grass: "DarkGreen" }, size: [0.9, 0.5, 0.9] },
    { from: "Lettuce_2", colors: { DarkGreen: "Green" }, size: [0.5, 0.4, 0.5], at: [0.3, 0, -0.25], lean: [0, 40, 0] },
    { from: "Plant_2", colors: { Wood: "Wood" }, size: [0.5, 0.36, 0.5], at: [-0.3, 0, 0.2] },
  ],
  // The windmill's own compost bin, under its chute.
  MillBin: [...corners(0.5, 0.4).map(([x, z]) => post("Wood", [0.1, 0.6, 0.1], [x, 0, z])), ...[0.08, 0.3].flatMap((y) => [...[-0.42, 0.42].map((z) => plank("LightWood", [1.06, 0.12, 0.05], [0, y, z])), ...[-0.52, 0.52].map((x) => plank("LightWood", [0.86, 0.12, 0.05], [x, y, 0], [0, 90, 0]))]), pipe("Wood", "Grey", 0.26, 0.9, [0, 1.3, -0.6])],
};

/** One loop of a bow, standing up and out to its side. */
const loop = (side) => tub("ToyPink", "ToyDark", [0.2, 0.09, 0.17], [side * 0.035, 0.45, -0.045], [90, 0, side * -32]);
/** What a pest leaves with something silly to wear in it: a shut box, so that nobody takes it for a crate of seeds, under a fat pink bow. */
const ribboned = {
  RibbonCrate: [
    ...[0, 0.12, 0.24].flatMap((y) => [
      ...[-0.2, 0.2].map((z) => plank("White", [0.46, 0.115, 0.05], [0, y, z])),
      ...[-0.2, 0.2].map((x) => plank("White", [0.4, 0.115, 0.05], [x, y, 0], [0, 90, 0])),
    ]),
    ...corners(0.215, 0.215).map(([x, z]) => post("LightWood", [0.06, 0.37, 0.06], [x, 0, z])),
    ...[-0.155, 0, 0.155].map((z) => plank("White", [0.48, 0.05, 0.15], [0, 0.35, z])),
    // Round the box both ways, a little proud of it.
    ...[-0.235, 0.235].flatMap((off) => [post("ToyPink", [0.11, 0.4, 0.02], [0, 0, off]), post("ToyPink", [0.02, 0.4, 0.11], [off, 0, 0])]),
    ...[0, 90].map((turn) => plank("ToyPink", [0.49, 0.02, 0.11], [0, 0.395, 0], [0, turn, 0])),
    ...[-1, 1].map(loop),
    ...[-1, 1].map((side) => plank("ToyPink", [0.24, 0.02, 0.07], [side * 0.13, 0.4, 0.12], [0, side * 48, side * -14])),
    disc("ToyDark", 0.12, 0.09, [0, 0.41, 0]),
  ],
};

export const extras = {
  Mushroom_1: [shroom("Mushroom_1", [0.26, 0.24, 0.26])],
  Mushroom_2: [shroom("Mushroom_2", [0.36, 0.36, 0.36])],
  Mushroom_3: [shroom("Mushroom_3", [0.5, 0.5, 0.5])],
  Mushroom_4: [shroom("Mushroom_4", [0.6, 0.6, 0.6]), shroom("Mushroom_3", [0.34, 0.34, 0.34], [0.22, 0, 0.14], [0, 60, 0])],
  MushroomPicked: [picked([0.34, 0.3, 0.34])],
  ...dishes,
  ...drops,
  ...built,
  ...fittings,
  ...gear,
  ...place,
  ...ribboned,
};
