// The land around the farm: plain models from the packs, and things they lack put together like the kits in kits.mjs.
import { bowl, carrot, corners, disc, leaves, plank, post, pumpkin, tomato, tub } from "./kits.mjs";

/** Models used as they come. */
export const worldProps = [
  ...["Barn", "BigBarn", "WaterTower", "Fence2"],
  ...["CommonTree_4", "CommonTree_5", "PineTree_1", "PineTree_3", "BirchTree_1", "Willow_1"],
  ...["Plant_2", "Flower_3", "Flower_4"],
  ...["Rock_1", "Rock_3", "Rock_5", "Rock_Moss_1", "Rock_Moss_2", "TreeStump_Moss", "WoodLog_Moss", "Plant_1", "Plant_3", "Grass", "Lilypad"],
  ...["Mushroom_4", "Wheat_4", "Corn_4"],
];

/** A round bale lying on its side, along x, with its base at the origin. */
const bale = (size, length, at, turn = 0) => tub("Hay", "Wood", [size, length, size], [at[0] + length / 2, at[1] + size / 2, at[2]], [0, turn, 90]);
/** A wheel standing on its rim, facing along z. */
const wheel = (size, [x, y, z]) => [disc("DarkWood", size, 0.1, [x, y + size / 2, z - 0.05], [90, 0, 0]), disc("Wood", size * 0.3, 0.16, [x, y + size / 2, z - 0.08], [90, 0, 0])];
/** A flat sheet standing up, facing along z, rolled by some degrees. The post is notched, so it takes two, one upside down. */
function sheet(color, size, [x, y, z], roll = 0) {
  const angle = (roll * Math.PI) / 180;
  return [plank(color, size, [x, y, z], [0, 0, roll]), plank(color, size, [x - Math.sin(angle) * size[1], y + Math.cos(angle) * size[1], z], [180, 0, -roll])];
}
const stone = (size, at, lean) => ({ from: "Rock_1", colors: { Rock: "Rock" }, size, at, lean });
const reed = (size, at, lean) => ({ from: "Grass_Short", colors: { Green: "DarkGreen" }, size, at, lean });

/**
 * A round mirror in a sun of carrots, facing along z. `tilt` is how far its glass leans up to whoever looks down on the farm: 90
 * would stand upright.
 */
function mirror([x, y, z], tilt) {
  const [up, out] = [Math.cos((tilt * Math.PI) / 180), Math.sin((tilt * Math.PI) / 180)];
  /** A place on its face: some meters aside and up along the glass, and before it. */
  const on = (aside, along, before) => [x + aside, y + along * out + before * up, z - along * up + before * out];
  const rays = Array.from({ length: 11 }, (_, index) => (index / 11) * Math.PI * 2 + 0.2);
  return [
    ...rays.map((turn) => carrot([0.15, 0.3, 0.15], on(Math.cos(turn) * 0.24, Math.sin(turn) * 0.24, 0), [tilt, (turn * 180) / Math.PI, -90])),
    disc("Wood", 0.6, 0.07, on(0, 0, 0.02), [tilt, 0, 0]),
    disc("Glass", 0.48, 0.04, on(0, 0, 0.07), [tilt, 0, 0]),
    // Two streaks of light, which say that it is a glass.
    ...[[-0.05, 0.3, 0.06], [0.06, 0.2, 0.025]].map(([aside, length, wide]) => plank("White", [length, 0.012, wide], on(aside, 0.02, 0.11), [tilt, 52, 0])),
  ];
}

export const world = {
  // The farm's small scenes, all low or thin, so they never look like cover.
  // A chopping block with the axe in it, as people leave it.
  ChoppingBlock: [
    { from: "TreeStump", colors: { Wood: "Wood", LightWood: "LightWood" }, size: [0.62, 0.42, 0.62] },
    plank("DarkWood", [0.62, 0.05, 0.05], [0.2, 0.62, 0], [0, 0, -38]),
    plank("Grey", [0.08, 0.16, 0.2], [-0.04, 0.4, 0], [0, 0, -38]),
  ],
  Barrel: [tub("Wood", "DarkWood", [0.62, 0.82, 0.62]), disc("DarkWood", 0.56, 0.04, [0, 0.8, 0])],
  WaterBarrel: [tub("Wood", "DarkWood", [0.64, 0.86, 0.64]), disc("DeepWater", 0.54, 0.04, [0, 0.8, 0])],
  // Sawn planks stacked crosswise on two bearers.
  Planks: [
    ...[-0.5, 0.5].map((x) => plank("DarkWood", [0.12, 0.1, 0.9], [x, 0, 0])),
    ...[0, 1, 2, 3].map((row) => plank("LightWood", [1.7, 0.07, 0.2], [row % 2 ? 0.05 : -0.05, 0.1 + row * 0.07, -0.3 + (row % 3) * 0.22], [0, row * 3 - 4, 0])),
  ],
  Bucket: [tub("Grey", "DarkWood", [0.32, 0.3, 0.32]), disc("DeepWater", 0.26, 0.03, [0, 0.26, 0])],
  // A long trough by the well, open and low.
  Trough: [
    ...[-1, 1].map((side) => plank("Wood", [1.6, 0.34, 0.06], [0, 0, side * 0.24])),
    ...[-1, 1].map((side) => plank("Wood", [0.06, 0.34, 0.54], [side * 0.8, 0, 0])),
    plank("DarkWood", [1.6, 0.06, 0.5], [0, 0, 0]),
    plank("DeepWater", [1.5, 0.04, 0.44], [0, 0.26, 0]),
  ],
  // Crates of what the farm grew, waiting by the kitchen.
  VegCrate: [
    ...[-1, 1].map((side) => plank("LightWood", [0.7, 0.3, 0.05], [0, 0, side * 0.24])),
    ...[-1, 1].map((side) => plank("LightWood", [0.05, 0.3, 0.5], [side * 0.34, 0, 0])),
    ...[[-0.18, -0.1], [0.12, -0.08], [-0.05, 0.12], [0.2, 0.12]].map(([x, z], index) => carrot([0.2, 0.36, 0.2], [x, 0.16, z], [70, index * 80, 0])),
  ],
  TomatoCrate: [
    ...[-1, 1].map((side) => plank("LightWood", [0.7, 0.3, 0.05], [0, 0, side * 0.24])),
    ...[-1, 1].map((side) => plank("LightWood", [0.05, 0.3, 0.5], [side * 0.34, 0, 0])),
    ...[[-0.18, -0.1], [0.12, -0.08], [-0.05, 0.12], [0.2, 0.12], [0, 0]].map(([x, z]) => tomato([0.2, 0.18, 0.2], [x, 0.18, z])),
  ],
  // A plain outdoor table, and a herb tub on it is a separate model.
  Table: [...corners(0.6, 0.3).map(([x, z]) => post("Wood", [0.08, 0.72, 0.08], [x, 0, z])), ...[-0.24, 0, 0.24].map((z) => plank("LightWood", [1.4, 0.06, 0.25], [0, 0.72, z]))],
  Herbs: [tub("Mud", "DarkWood", [0.46, 0.3, 0.46]), ...[[-0.1, 0], [0.1, 0.06], [0, -0.1]].map(([x, z], index) => leaves([0.3, 0.36, 0.3], [x, 0.24, z], [0, index * 120, 0]))],
  Wheelbarrow: [
    plank("Wood", [0.9, 0.06, 0.56], [0, 0.34, 0], [0, 0, -6]),
    ...[-1, 1].map((side) => plank("LightWood", [0.9, 0.24, 0.05], [0, 0.36, side * 0.28], [0, 0, -6])),
    plank("LightWood", [0.05, 0.24, 0.56], [0.45, 0.32, 0]),
    ...[-0.2, 0.2].map((z) => plank("DarkWood", [1.2, 0.05, 0.05], [-0.2, 0.34, z], [0, 0, 8])),
    ...[-0.2, 0.2].map((z) => post("DarkWood", [0.05, 0.3, 0.05], [-0.25, 0, z])),
    ...wheel(0.36, [0.58, 0, 0.05]),
  ],
  // Bean stakes leant together and tied, and a few spare ones on the ground.
  Stakes: [
    ...[0, 120, 240].map((turn) => post("LightWood", [0.05, 1.5, 0.05], [Math.cos((turn * Math.PI) / 180) * 0.18, 0, Math.sin((turn * Math.PI) / 180) * 0.18], [Math.sin((turn * Math.PI) / 180) * 7, 0, -Math.cos((turn * Math.PI) / 180) * 7])),
    ...[0.4, 0.5].map((z) => plank("LightWood", [1.3, 0.04, 0.04], [0.2, 0, z], [0, z * 40, 0])),
  ],
  // A real scarecrow: crossed sticks, a shirt, a straw head and a hat.
  Scarecrow: [
    post("Wood", [0.1, 1.9, 0.1]),
    plank("Wood", [1.2, 0.07, 0.07], [0, 1.36, 0]),
    plank("Red", [0.62, 0.5, 0.2], [0, 0.95, 0]),
    ...[-1, 1].map((side) => plank("Red", [0.3, 0.14, 0.16], [side * 0.42, 1.32, 0])),
    ...[-1, 1].map((side) => plank("Hay", [0.1, 0.16, 0.12], [side * 0.64, 1.28, 0])),
    pumpkin("Hay", null, [0.36, 0.34, 0.32], [0, 1.44, 0]),
    disc("Wood", 0.56, 0.04, [0, 1.74, 0]),
    tub("Wood", "DarkWood", [0.3, 0.2, 0.3], [0, 1.76, 0]),
  ],
  // A beehive: three boxes on a stand under a little roof.
  Beehive: [
    ...corners(0.2, 0.2).map(([x, z]) => post("DarkWood", [0.06, 0.3, 0.06], [x, 0, z])),
    ...[0, 1, 2].map((box) => plank(box === 1 ? "Gold" : "Cream", [0.5, 0.2, 0.5], [0, 0.3 + box * 0.21, 0])),
    plank("DarkWood", [0.62, 0.06, 0.62], [0, 0.94, 0]),
    plank("DarkWood", [0.12, 0.03, 0.05], [0, 0.34, 0.26]),
  ],
  // A washing line between two posts, with three cloths. Thin, so it reads as no cover at all.
  ClothesLine: [
    ...[-1.4, 1.4].map((x) => post("Wood", [0.08, 1.7, 0.08], [x, 0, 0])),
    plank("Cream", [2.8, 0.015, 0.015], [0, 1.6, 0]),
    plank("Cream", [0.5, 0.6, 0.02], [-0.8, 1.02, 0]),
    plank("Blue", [0.42, 0.5, 0.02], [0, 1.1, 0]),
    plank("Red", [0.36, 0.44, 0.02], [0.75, 1.15, 0]),
  ],
  // The signpost at the crossing: one post, three boards pointing different ways.
  Signpost: [
    post("Wood", [0.11, 1.9, 0.11]),
    plank("Cream", [0.7, 0.16, 0.04], [0.3, 1.62, 0], [0, 10, 0]),
    plank("Cream", [0.62, 0.15, 0.04], [-0.26, 1.4, 0], [0, -30, 0]),
    plank("Cream", [0.56, 0.14, 0.04], [0.2, 1.18, 0.05], [0, 80, 0]),
  ],
  // The notice board by the kitchen: two posts, a wall of planks at reading height under a small roof, and what is pinned to it.
  NoticeBoard: [
    ...[-1.14, 1.14].map((x) => post("Wood", [0.15, 2.02, 0.15], [x, 0, 0])),
    // A dark sheet behind the planks, so no grass shows between them.
    ...sheet("DarkWood", [2.2, 1.08, 0.04], [0, 0.82, -0.03]),
    ...[0, 1, 2, 3].map((row) => plank(row % 2 ? "Wood" : "LightWood", [2.2, 0.25, 0.06], [0, 0.84 + row * 0.26, 0], [0, 0, row % 2 ? 0.5 : -0.4])),
    ...[0.77, 1.88].map((y) => plank("DarkWood", [2.4, 0.08, 0.1], [0, y, 0])),
    // The roof: two boards that meet in a ridge, a little wider than the posts.
    ...[-1, 1].flatMap((side) => sheet("Red", [2.7, 0.06, 0.38], [0, 1.98, side * 0.14]).map((board) => ({ ...board, lean: [board.lean[0] + side * 30, 0, 0] }))),
    // Today's order, a notice, a note, and the farm's book in its red cover.
    ...sheet("Cream", [0.44, 0.58, 0.02], [-0.7, 1.06, 0.045], 2),
    ...sheet("Cream", [0.4, 0.3, 0.02], [-0.12, 1.42, 0.045], -5),
    ...sheet("Gold", [0.24, 0.22, 0.02], [-0.2, 1.0, 0.045], 6),
    ...sheet("Red", [0.46, 0.6, 0.04], [0.62, 1.04, 0.05], -2),
    ...sheet("Cream", [0.36, 0.5, 0.03], [0.63, 1.09, 0.08], -2),
    ...[[-0.72, 1.58], [-0.1, 1.67], [-0.22, 1.18]].map(([x, y]) => disc("Red", 0.06, 0.03, [x, y, 0.06], [90, 0, 0])),
    // The mirror hangs before the west post, a little outside the planks, where a reader does not stand in its way.
    ...mirror([-1.36, 1.24, 0.2], 68),
  ],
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
  // Pale glass with darker hoops, lit from inside at night.
  LanternGlass: [tub("Cream", "Gold", [0.2, 0.3, 0.2], [0.44, 1.52, 0])],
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
