// The land around the farm: plain models from the packs, and things they lack put together like the kits in kits.mjs.
import { bowl, corners, disc, plank, post, tub } from "./kits.mjs";

/** Models used as they come. */
export const worldProps = [
  ...["Barn", "BigBarn", "WaterTower", "Fence2"],
  ...["CommonTree_4", "CommonTree_5", "PineTree_1", "PineTree_3", "BirchTree_1", "Willow_1"],
  ...["Rock_1", "Rock_3", "Rock_5", "Rock_Moss_1", "Rock_Moss_2", "TreeStump_Moss", "WoodLog_Moss", "Plant_1", "Plant_3", "Grass", "Lilypad"],
  ...["Mushroom_4", "Wheat_4", "Corn_4"],
];

/** A round bale lying on its side, along x, with its base at the origin. */
const bale = (size, length, at, turn = 0) => tub("Hay", "Wood", [size, length, size], [at[0] + length / 2, at[1] + size / 2, at[2]], [0, turn, 90]);
/** A wheel standing on its rim, facing along z. */
const wheel = (size, [x, y, z]) => [disc("DarkWood", size, 0.1, [x, y + size / 2, z - 0.05], [90, 0, 0]), disc("Wood", size * 0.3, 0.16, [x, y + size / 2, z - 0.08], [90, 0, 0])];
const stone = (size, at, lean) => ({ from: "Rock_1", colors: { Rock: "Rock" }, size, at, lean });
const reed = (size, at, lean) => ({ from: "Grass_Short", colors: { Green: "DarkGreen" }, size, at, lean });

export const world = {
  // Two round bales with a third on top: cover in the middle of the farm, 2 by 1 meters.
  HayBales: [
    bale(0.98, 0.98, [0.5, 0, 0], 4),
    bale(0.98, 0.98, [-0.5, 0, 0.02], -3),
    bale(0.8, 0.9, [0.05, 0.86, 0], 8),
    reed([0.5, 0.3, 0.3], [0.3, 0, 0.5], [0, 20, 0]),
  ],
  // The well's bell: a post with an arm, and a brass bell under a little roof.
  Bell: [
    post("Wood", [0.16, 2.3, 0.16]),
    plank("Wood", [0.75, 0.1, 0.12], [0.3, 2.1, 0]),
    plank("DarkWood", [0.9, 0.06, 0.5], [0.33, 2.28, 0], [0, 0, -8]),
    bowl("Gold", "DarkWood", [0.42, 0.42, 0.42], [0.52, 2.07, 0], [180, 0, 0]),
    disc("Gold", 0.1, 0.12, [0.52, 1.58, 0]),
    post("Cream", [0.02, 0.9, 0.02], [0.52, 0.9, 0.04], [8, 0, 0]),
  ],
  // A lantern on a post with an arm. The glass is its own model, so it can glow.
  Lantern: [
    post("DarkWood", [0.16, 2.1, 0.16]),
    plank("DarkWood", [0.6, 0.08, 0.08], [0.24, 1.98, 0]),
    tub("DarkWood", "DarkWood", [0.24, 0.06, 0.24], [0.44, 1.48, 0]),
    tub("DarkWood", "DarkWood", [0.28, 0.08, 0.28], [0.44, 1.82, 0]),
    ...corners(0.09, 0.09).map(([x, z]) => post("DarkWood", [0.03, 0.32, 0.03], [0.44 + x, 1.52, z])),
  ],
  LanternGlass: [tub("Gold", "Gold", [0.18, 0.3, 0.18], [0.44, 1.52, 0])],
  // An old horse plough left in the east field: two handles, a beam, a share and a little wheel.
  Plough: [
    plank("Wood", [1.9, 0.1, 0.12], [0.1, 0.35, 0], [0, 0, 8]),
    ...[-0.22, 0.22].map((z) => plank("Wood", [1.1, 0.07, 0.07], [-0.95, 0.55, z], [0, z > 0 ? -8 : 8, -32])),
    plank("Wood", [0.08, 0.05, 0.5], [-1.35, 0.85, 0]),
    plank("Grey", [0.55, 0.05, 0.34], [-0.35, 0.08, 0], [0, 0, -20]),
    post("Grey", [0.06, 0.5, 0.06], [-0.3, 0, 0], [0, 0, -15]),
    ...wheel(0.42, [1.05, 0, 0]),
  ],
  // A farm cart that lost a wheel and sits on its axle in the grass.
  Cart: [
    ...[-0.4, 0, 0.4].map((z) => plank("LightWood", [2.1, 0.07, 0.42], [0, 0.48, z], [0, 0, -9])),
    ...[-0.62, 0.62].map((z) => plank("Wood", [2.1, 0.32, 0.07], [0, 0.55, z], [0, 0, -9])),
    plank("Wood", [1.24, 0.3, 0.07], [1.02, 0.66, 0], [0, 90, -9]),
    ...[-0.4, 0.4].map((z) => plank("Wood", [1.5, 0.07, 0.07], [1.85, 0.05, z], [0, 0, 6])),
    ...wheel(1, [0.2, 0, 0.72]),
    disc("DarkWood", 1, 0.1, [-0.4, 0, -1.25], [0, 25, 0]),
    disc("Wood", 0.3, 0.16, [-0.4, 0.04, -1.25], [0, 25, 0]),
    plank("Wood", [0.1, 0.1, 1.5], [0.2, 0.42, 0], [0, 0, 0]),
  ],
  // Steps over the fence on each side, by its posts.
  Stile: [
    ...[-0.45, 0.45].map((x) => post("Wood", [0.2, 1.3, 0.2], [x, 0, 0])),
    ...[0.32, 0.62].flatMap((y, step) => [-1, 1].map((side) => plank("LightWood", [0.9, 0.08, 0.3], [0, y, side * (0.55 - step * 0.22)]))),
    ...[-1, 1].flatMap((side) => [-0.38, 0.38].map((x) => post("Wood", [0.08, 0.66, 0.08], [x, 0, side * 0.6]))),
  ],
  // The arch over the cart track to the barn: two tall posts, a beam, and a board under it. 4 meters across.
  Arch: [
    ...[-1.95, 1.95].map((x) => post("Wood", [0.26, 2.9, 0.26], [x, 0, 0])),
    plank("DarkWood", [4.5, 0.22, 0.26], [0, 2.72, 0]),
    ...[-1, 1].map((side) => plank("Wood", [0.9, 0.12, 0.12], [side * 1.6, 2.32, 0], [0, 0, side * 40])),
    plank("Cream", [1.7, 0.42, 0.06], [0, 2.18, 0.14]),
    ...[-0.5, 0.5].map((x) => post("DarkWood", [0.03, 0.3, 0.03], [x, 2.5, 0.14])),
  ],
  // A post snapped off at the knee, and a rail fallen from it.
  BrokenPost: [post("Wood", [0.2, 0.55, 0.2]), plank("LightWood", [0.12, 0.1, 0.18], [0.02, 0.55, 0], [0, 0, 25])],
  Rail: [plank("Wood", [2.6, 0.12, 0.08])],
  // A small pond: water inside a ring of stones and reeds, 3.2 by 2.4 meters.
  Pond: [
    disc("Water", 3.1, 0.06, [0, 0.01, 0]),
    disc("DeepWater", 2.2, 0.06, [0.15, 0.025, 0.05]),
    ...Array.from({ length: 14 }, (_, index) => {
      const angle = (index / 14) * Math.PI * 2;
      const size = 0.34 + ((index * 7) % 5) * 0.06;
      return stone([size, size * 0.6, size * 0.8], [Math.cos(angle) * 1.6, 0, Math.sin(angle) * 1.18], [0, index * 47, 0]);
    }),
    ...[[-1.35, 0.5], [-1.2, 0.8], [1.25, -0.6], [1.45, -0.25], [0.6, -1.05]].map(([x, z], index) => reed([0.55, 0.9 + index * 0.08, 0.55], [x, 0, z], [0, index * 70, 0])),
  ],
  // A heap of straw by the barn.
  Haystack: [
    { from: "Pumpkin_Crop", colors: { Orange: "Hay" }, size: [2.2, 1.6, 2], at: [0, 0, 0] },
    { from: "Pumpkin_Crop", colors: { Orange: "Hay" }, size: [1.4, 1, 1.3], at: [0.1, 1.2, 0.05] },
    ...[[0.9, 0.7], [-1, -0.5], [0.2, -0.95]].map(([x, z], index) => reed([0.5, 0.35, 0.4], [x, 0, z], [0, index * 60, 0])).map((piece) => ({ ...piece, colors: { Green: "Hay" } })),
  ],
};
