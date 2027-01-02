// The bodies the owner chooses from, before any of them is the game's: phase 17's makes of turret beside the ones built in, and the new
// bodies of phases 8, 10, 11 and 18. A recipe with `from` reshapes one of the packs' monsters (body.js says how); one without is a kit.
import { defense, plume, sized } from "./defense.mjs";
import { bowl, carrot, disc, plank, post, pumpkin, tomato, tub } from "./kits.mjs";

const cog = (color, width, height, at, lean) => ({ from: "Base", colors: { Light: color }, keep: [[-1, -0.1, -1], [1, 0.12, 1]], size: [width, height, width], at, lean });
/** The part of a model of the turret pack above its stand. */
const gunOf = (from, colors, from_y, size, at, lean) => ({ from, colors, keep: [[-3, from_y, -3], [3, 4, 3]], size, at, lean });

/** Each make of turret three ways. The first is the one in the game's files. */
const makes = {
  "mortar-a": { pieces: defense.TurretMortar },
  // The pack's own cannon, painted as the mortar is.
  "mortar-b": { pieces: [gunOf("Cannon_6", { Light: "Red", Dark: "Grey" }, 1.05, [1.1, 0.72, 1.3], [0, 0.02, 0.1], [-28, 0, 0]), tomato([0.4, 0.34, 0.4], [0, 0.62, 0.62], [62, 0, 0])] },
  // Two barrels under a gear.
  "mortar-c": { pieces: [gunOf("GearCannon_1", { Light: "Red", Dark: "Grey" }, 0.62, [1.5, 0.7, 1.2], [0, 0.02, 0.05], [-24, 0, 0])] },
  "bolt-a": { pieces: defense.TurretBolt },
  // The pack's long gun under a bow.
  "bolt-b": {
    pieces: [
      gunOf("Gun_8", { Light: "LightWood", Dark: "Grey" }, 1.2, [0.8, 0.56, 2.1], [0, -0.16, 0.2]),
      ...[-1, 1].flatMap((side) => [plank("LightWood", [0.7, 0.1, 0.12], [side * 0.34, 0.12, 0.86], [0, side * 14, 0]), plank("LightWood", [0.56, 0.09, 0.1], [side * 0.86, 0.12, 0.7], [0, side * 36, 0])]),
      carrot([0.26, 1.1, 0.26], [0, 0.22, 1.3], [-90, 0, 0]),
    ],
  },
  // Two bows, one over the other, on a trestle.
  "bolt-c": {
    pieces: [
      ...sized(defense.Crossbow.filter(({ colors }) => !Object.values(colors).includes("DarkWood")), 1.3).map((each) => ({ ...each, at: [each.at[0], each.at[1] + 0.42, each.at[2] - 0.4] })),
      ...sized(defense.Crossbow.filter(({ colors }) => !Object.values(colors).includes("DarkWood")), 1.3).map((each) => ({ ...each, at: [each.at[0], each.at[1] + 0.74, each.at[2] - 0.4] })),
      ...[-1, 1].map((side) => post("DarkWood", [0.12, 0.9, 0.12], [side * 0.22, 0, 0], [0, 0, side * 14])),
    ],
  },
  "rattle-a": { pieces: defense.TurretRattle },
  // Two boards that clap together under a fan of feathers.
  "rattle-b": {
    pieces: [
      tub("Wood", "DarkWood", [0.15, 1.1, 0.15], [0, 0, 0]),
      plank("DarkWood", [1.0, 0.09, 0.1], [0, 1.0, 0]),
      ...[-1, 1].flatMap((side) => [plank("LightWood", [0.3, 0.5, 0.06], [side * 0.4, 0.42, 0.04], [0, 0, side * 9]), disc("Yellow", 0.12, 0.08, [side * 0.42, 0.96, 0.06], [90, 0, 0])]),
      plume("Grey", [0.6, 0.7, 0.4], [0, 1.08, 0]),
      plume("White", [0.36, 0.46, 0.3], [0.04, 1.1, 0.04], [0, 40, 0]),
    ],
  },
  // Four paddles that turn in the wind, a feather on each.
  "rattle-c": {
    pieces: [
      tub("Wood", "DarkWood", [0.15, 1.05, 0.15], [0, 0, 0]),
      disc("Yellow", 0.3, 0.12, [0, 1.0, 0]),
      ...[0, 90, 180, 270].flatMap((turn) => {
        const [x, z] = [Math.cos((turn * Math.PI) / 180), -Math.sin((turn * Math.PI) / 180)];
        return [plank("LightWood", [0.7, 0.06, 0.2], [x * 0.42, 1.0, z * 0.42], [20, turn, 0]), plume(turn % 180 ? "White" : "Grey", [0.3, 0.4, 0.3], [x * 0.8, 1.0, z * 0.8], [0, turn, -60])];
      }),
      tub("Grey", "Yellow", [0.2, 0.26, 0.2], [0, 1.1, 0]),
    ],
  },
};

const put = (pieces, [x, y, z]) => pieces.map((piece) => ({ ...piece, at: [(piece.at?.[0] ?? 0) + x, (piece.at?.[1] ?? 0) + y, (piece.at?.[2] ?? 0) + z] }));
/** A wheel standing on its rim at the origin, its axle along x. */
const wheel = (size, x) => [disc("DarkWood", size, 0.1, [x + 0.05, size / 2, 0], [0, 0, 90]), disc("Wood", size * 0.32, 0.18, [x + 0.09, size / 2, 0], [0, 0, 90])];

const INK = "#3a2b2b";
const PINK = "#f09aa0";
/** Every blob's eyes: the gray of their whites and the black of their pupils, wherever no earlier part took them. */
const eyes = [{ was: "8f92a0", to: "cream" }, { was: "1e1f22", to: INK }];
/** Three digging claws of a paw, their tips at `x`, `z`. */
const claws = (x, z, size) => [-1, 0, 1].map((toe) => ({ ...carrot([0.09 * size, 0.3 * size, 0.09 * size], [x + toe * 0.09 * size, 0.03, z + (toe ? 0 : 0.04 * size)], [-90, toe * 14, 0]), colors: { LightOrange: "White" } }));
/** A crown: the turret's cog in gold, a band and a jewel. */
const crown = (y, z, size) => [cog("Yellow", 0.52 * size, 0.1 * size, [0, y, z]), tub("Yellow", "Red", [0.34 * size, 0.2 * size, 0.34 * size], [0, y + 0.05 * size, z]), tomato([0.16 * size, 0.14 * size, 0.16 * size], [0, y + 0.22 * size, z])];
/** A round shield with a boss, held before the body on its left. */
const shield = (x, y, z, size) => [disc("Yellow", size, 0.06, [x, y, z], [80, 20, 0]), disc("Grey", size * 0.88, 0.1, [x, y, z + 0.01], [80, 20, 0]), disc("Yellow", size * 0.3, 0.18, [x, y, z + 0.02], [80, 20, 0])];

/** The dog's ears are drawn into its head, or it stays a dog. */
const ears = [-1, 1].map((side) => ({ was: "cc9129", in: side < 0 ? [[0, 0.25, 0], [0.2, 1, 1]] : [[0.8, 0.25, 0], [1, 1, 1]], to: "mud", by: 0.05, about: [side < 0 ? 1.6 : -0.6, 0.6, 0.5] }));
const dog = [{ was: "1e1f22", in: [[0.3, 0, 0.5], [0.7, 0.6, 1]], to: PINK, by: 1.4 }, ...ears, { was: "cc9129", to: "mud" }, { was: "a2a3a1", to: "wood" }, ...eyes];
const yeti = [{ was: "a2a3a1", to: "mud" }, { was: "477d8d", to: "#d9a384" }, { was: "5b354a", to: "#5a2a30" }, { was: "c2a586", to: "wood" }, ...eyes];
/** The spiky blob's one eye is the gray of its spikes: what lies around the pupil is the eye. */
const spiky = [{ was: "8f92a0", near: ["1e1f22", 0.2], to: "cream" }, { was: "8f92a0", to: "wood" }, { was: "3d5235", to: "#ffb8ac" }, ...eyes];
const hen = [{ was: "a2a3a1", to: "#ffb8ac" }, { was: "962118", to: "#c44a68" }, { was: "cc9129", to: "gold" }, ...eyes];

/** Phase 8: the mole and what it travels as, and the harvester pest. */
const phase8 = {
  // The pack's dog: its patches earth, its nose pink and big, claws before it.
  "mole-dog": { from: "Blob/glTF/Dog.gltf", clips: ["Idle"], tall: 0.75, stretch: [1.05, 0.85, 1.2], parts: dog, pieces: [...claws(-0.3, 0.62, 1), ...claws(0.3, 0.62, 1)] },
  // The pack's yeti: its hood is the fur, its mouth stays open.
  "mole-yeti": { from: "Blob/glTF/Yeti.gltf", clips: ["Idle"], tall: 0.8, stretch: [1, 0.85, 1.05], parts: yeti, pieces: [...claws(-0.34, 0.58, 1), ...claws(0.34, 0.58, 1)] },
  // What a mole is while it is under the ground.
  mound: {
    pieces: [
      // Three heaps run into each other, for one even dome with stones all round it is a tortoise.
      bowl("Mud", "Mud", [1.16, 0.36, 1.04], [-0.1, 0.36, 0.08], [180, 0, 0]),
      bowl("Mud", "Mud", [0.86, 0.27, 0.8], [0.34, 0.27, -0.2], [172, 0, 10]),
      bowl("Mud", "Mud", [0.66, 0.2, 0.62], [-0.46, 0.2, -0.34], [186, 0, -8]),
      // Clods broken up by what comes below, in a loose line across it and one that has rolled off.
      ...[[-0.3, 0.27, 0.2, 0.3, 24, 18], [0.02, 0.31, -0.02, 0.24, -14, -20], [0.3, 0.23, -0.16, 0.34, 18, -26], [0.5, 0.06, 0.22, 0.24, 30, 10], [-0.6, 0.04, 0.12, 0.2, -20, 34], [-0.2, 0.08, -0.5, 0.28, -34, 8], [0.78, 0, 0.08, 0.16, 0, 0]]
        .map(([x, y, z, size, tip, roll]) => disc("LightBrown", size, size * 0.62, [x, y, z], [tip, size * 400, roll])),
    ],
  },
  // The pack's bee without its wings: dark, with carrot stripes.
  // shortcut: its pupils are the stripes' black in the pack, so they take the stripes' color; whoever builds it paints them by where they are.
  "harvester-bee": { from: "Flying/glTF/Armabee.gltf", clips: ["Fast_Flying"], tall: 0.8, stretch: [0.85, 0.8, 1.25], parts: [{ was: "818181", cut: true }, { was: "1e1f22", to: "mud" }, { was: "a5831c", to: "carrot" }, ...eyes] },
  // The pack's rabbit, in a field mouse's coat, running off with its carrot.
  "harvester-rabbit": { from: "Big/glTF/Bunny.gltf", clips: ["Run"], tall: 1.05, parts: [{ was: "afbbb0", to: "#d8c4a0" }, { was: "98719b", to: "cream" }, { was: "738636", to: "leaf" }, { was: "a75a1b", to: "carrot" }, ...eyes] },
  // The pack's cat pulled long, gray as a mouse.
  "harvester-cat": { from: "Blob/glTF/Cat.gltf", clips: ["Walk"], tall: 0.6, stretch: [0.9, 0.8, 1.3], parts: [{ was: "a7712b", to: "#9c8672" }, { was: "724d1e", to: "#6e5a4a" }, { was: "8b3d5e", to: PINK }, ...eyes] },
};

/** The pick of three for the harvester pest, once more a mouse than a cat: its pointed ears are drawn into its head, and round ones and a tail come beside it. */
const pointedEars = [[0.12, 0.34], [0.66, 0.88]].map(([from, to]) => ({ in: [[from, 0.8, 0.38], [to, 1.01, 0.82]], to: "#9c8672", by: 0.06, about: [0.5, 0, 0.5] }));
export const thief = { ...phase8["harvester-cat"], tall: 0.54, parts: [...pointedEars, ...phase8["harvester-cat"].parts] };
/** Each lies as it does on the body, which stands on its own ground: x to its left, z ahead. */
export const thiefEars = [-1, 1].flatMap((side) => [disc("Fur", 0.36, 0.07, [side * 0.235, 0.5, 0.06], [74, side * 22, 0]), disc("FurPink", 0.25, 0.09, [side * 0.235, 0.505, 0.066], [74, side * 22, 0])]);
/** From its root backward. */
export const thiefTail = [0, 1, 2, 3, 4].map((step) => plank("FurPink", [0.21, 0.075 - step * 0.011, 0.075 - step * 0.011], [0, 0.02 + step * step * 0.018, -0.09 - step * 0.17], [0, 90, step * 9]));

/** What the loaded harvester pest has on its back: a sack fit to burst, tied with a cord, coins showing at its neck. It stands on its own ground. */
export const goldSack = [
  { ...tomato([0.92, 0.78, 0.86], [0, 0, 0]), colors: { Red: "LightWood", DarkGreen: "LightWood" } },
  tub("LightWood", "LightWood", [0.36, 0.2, 0.36], [0, 0.66, 0]),
  disc("Red", 0.4, 0.07, [0, 0.7, 0]),
  bowl("LightWood", "Yellow", [0.56, 0.24, 0.56], [0, 0.78, 0]),
  ...[[0.1, 0.04, 20], [-0.12, 0.08, -24], [0.02, -0.12, 8], [-0.04, 0.02, 60]].map(([x, z, lean]) => disc("Yellow", 0.24, 0.05, [x, 0.96, z], [lean, 0, lean / 2])),
];

/** Phase 10: the weasel, the cart and the farmhand. */
const phase10 = {
  // The pack's cat pulled long and low, russet.
  "weasel-cat": { from: "Blob/glTF/Cat.gltf", clips: ["Walk"], tall: 0.55, stretch: [0.75, 0.7, 1.9], parts: [{ was: "a7712b", to: "#b8632e" }, { was: "724d1e", to: "#7a3d1c" }, { was: "8b3d5e", to: PINK }, ...eyes] },
  // The pack's ninja: a russet hood over a pale face.
  "weasel-ninja": { from: "Blob/glTF/Ninja.gltf", clips: ["Walk"], tall: 0.7, stretch: [0.85, 0.75, 1.2], parts: [{ was: "1d1d1d", to: "#b8632e" }, { was: ["979593", "9e8159"], to: "cream" }, { was: "cc9129", to: "gold" }, ...eyes] },
  // The pack's long-armed monkey, small, on two legs: it has hands for what it stops.
  "weasel-monkey": { from: "Big/glTF/Monkroose.gltf", clips: ["Run"], tall: 0.9, parts: [{ was: "7fa851", to: "#b8632e" }, { was: "9e632a", to: "cream" }, { was: "645c42", to: "mud" }, ...eyes] },
  // The broken cart of the south paddock, mended and loaded.
  "cart-mended": {
    pieces: [
      ...[-0.4, 0, 0.4].map((z) => plank("LightWood", [2.1, 0.07, 0.42], [0, 0.55, z])),
      ...[-0.62, 0.62].map((z) => plank("Wood", [2.1, 0.36, 0.07], [0, 0.6, z])),
      ...[-1.02, 1.02].map((x) => plank("Wood", [1.24, 0.36, 0.07], [x, 0.6, 0], [0, 90, 0])),
      ...[-0.4, 0.4].map((z) => plank("Wood", [1.4, 0.08, 0.08], [1.7, 0.42, z], [0, 0, -14])),
      ...[-1, 1].flatMap((side) => wheel(1, side * 0.72).map((each) => ({ ...each, at: [0, each.at[1], each.at[0]], lean: [90, 0, 0] }))),
      pumpkin("Orange", "Green", [0.62, 0.52, 0.6], [-0.52, 0.6, 0.1]),
      tomato([0.36, 0.3, 0.36], [0.16, 0.6, -0.22]),
      tomato([0.32, 0.28, 0.32], [0.5, 0.6, 0.2]),
      carrot([0.2, 0.7, 0.2], [0.72, 0.72, -0.2], [-80, 30, 0]),
    ],
  },
  // A machine of the turret's family: cog wheels, a brass scoop, a tank and a chimney.
  "cart-machine": {
    pieces: [
      ...[-0.3, 0.3].map((z) => plank("LightWood", [1.7, 0.08, 0.6], [0, 0.42, z])),
      ...[-0.6, 0.6].map((z) => plank("LightRed", [1.7, 0.4, 0.07], [0, 0.46, z])),
      plank("LightRed", [1.2, 0.4, 0.07], [-0.85, 0.46, 0], [0, 90, 0]),
      ...[-1, 1].flatMap((side) => [-0.5, 0.5].map((x) => cog("Yellow", 0.72, 0.12, [x, 0.36, side * 0.7], [side * 90, 0, 0]))),
      bowl("Yellow", "Grey", [1.1, 0.5, 1.1], [0.86, 0.3, 0], [0, 0, -62]),
      tub("Cyan", "Yellow", [0.44, 0.9, 0.44], [-0.5, 0.5, 0.0]),
      tub("Grey", "Yellow", [0.16, 0.7, 0.16], [0.3, 0.5, -0.3]),
      pumpkin("Orange", "Green", [0.5, 0.42, 0.48], [0.2, 0.5, 0.2]),
    ],
  },
  // A big basket on two wheels, pushed by its handle.
  "cart-basket": {
    pieces: [
      tub("LightWood", "Wood", [1.3, 0.8, 1.3], [0, 0.3, 0]),
      ...[-1, 1].flatMap((side) => wheel(0.8, side * 0.72).map((each) => ({ ...each, at: [0, each.at[1], each.at[0]], lean: [90, 0, 0] }))),
      ...[-0.36, 0.36].map((z) => plank("Wood", [1.2, 0.07, 0.07], [-1.1, 0.7, z], [0, 0, -20])),
      plank("Wood", [0.86, 0.08, 0.08], [-1.64, 0.9, 0], [0, 90, 0]),
      pumpkin("Orange", "Green", [0.6, 0.5, 0.58], [-0.2, 0.9, 0.1]),
      tomato([0.36, 0.3, 0.36], [0.32, 1.0, -0.14]),
      carrot([0.2, 0.7, 0.2], [0.3, 1.1, 0.4], [-70, 20, 0]),
    ],
  },
  // A tin can on a wheel under a farmer's straw hat, with the watering can in its hand.
  "farmhand-can": {
    pieces: [
      ...wheel(0.46, -0.08),
      tub("Cyan", "Yellow", [0.52, 0.56, 0.52], [0, 0.3, 0]),
      bowl("Grey", "Grey", [0.48, 0.28, 0.48], [0, 1.12, 0], [180, 0, 0]),
      ...[-1, 1].map((side) => disc("Yellow", 0.13, 0.06, [side * 0.11, 0.96, 0.2], [80, 0, 0])),
      ...[-1, 1].map((side) => tub("Grey", "Yellow", [0.1, 0.44, 0.1], [side * 0.32, 0.72, 0.02], [58, side * -16, 0])),
      { from: "Farmer/Farmer_Head", colors: { Beige: "Yellow", Red: "Red" }, size: [0.72, 0.34, 0.68], at: [0, 1.04, -0.02], lean: [-10, 0, 0] },
      ...put(sized(defense.BigWateringCan, 0.5), [0.36, 0.36, 0.42]),
    ],
  },
  // The scarecrow turret's small brother: its shirt and its pumpkin head on a wheel.
  "farmhand-scarecrow": {
    pieces: [
      ...wheel(0.46, -0.08),
      cog("LightOrange", 0.4, 0.08, [0, 0.42, 0]),
      ...put(sized(defense.TurretBody, 0.62), [0, 0.46, 0]),
      ...put(sized(defense.TurretHead, 0.62), [0, 0.88, 0]),
      ...put(sized(defense.BigWateringCan, 0.5), [0.5, 0.42, 0.2]),
    ],
  },
  // The pack's round flier, in the sprinkler's blue: it hovers over the plot it tends.
  "farmhand-flier": { from: "Flying/glTF/Glub.gltf", clips: ["Flying_Idle"], tall: 0.85, parts: [{ was: "403a5a", to: "blue" }, { was: "818181", to: "gold" }, ...eyes] },
};

/** Phase 11: the nest builder, its nest, and the two elites. */
const phase11 = {
  // The pack's spiky blob: its spikes are the twigs it carries.
  "builder-twigs": { from: "Blob/glTF/GreenSpikyBlob.gltf", clips: ["Walk"], tall: 0.85, parts: spiky },
  // The pack's hen, in the slugs' pink.
  "builder-hen": { from: "Blob/glTF/Chicken.gltf", clips: ["Walk"], tall: 0.75, parts: hen },
  // The pack's alien: its curled arms are branches.
  "builder-arms": { from: "Blob/glTF/Alien.gltf", clips: ["Walk"], tall: 0.75, parts: [{ was: "4f7935", to: "wood" }, { was: "542964", to: "#ffb8ac" }, ...eyes] },
  // Twigs laid crosswise, layer on layer, slime between them and an egg of it on top.
  "nest-stack": {
    pieces: [
      ...[0, 1, 2, 3].flatMap((layer) => [-1, 1].map((side) => plank(["DarkWood", "Wood", "LightWood", "Wood"][layer], [1.2 - layer * 0.14, 0.13, 0.13], layer % 2 ? [side * (0.42 - layer * 0.05), layer * 0.12, 0] : [0, layer * 0.12, side * (0.42 - layer * 0.05)], [0, (layer % 2) * 90 + side * 6, side * 3]))),
      disc("Cyan", 0.62, 0.34, [0, 0.06, 0]),
      { ...tomato([0.4, 0.36, 0.4], [0, 0.36, 0]), colors: { Red: "Cyan", DarkGreen: "White" } },
      ...[[0.5, 0.34], [-0.46, -0.4], [0.3, -0.52]].map(([x, z]) => disc("Cyan", 0.2, 0.08, [x, 0, z])),
    ],
  },
  // A hollow stump lined with straw, eggs of slime in it.
  "nest-stump": {
    pieces: [
      { from: "TreeStump", colors: { Wood: "Wood", LightWood: "LightWood", Green: "Green" }, size: [1.3, 0.6, 1.0] },
      ...[0, 1, 2, 3, 4].map((step) => plume("Yellow", [0.4, 0.3, 0.4], [Math.cos(step * 1.26) * 0.26, 0.4, Math.sin(step * 1.26) * 0.2], [Math.sin(step * 1.26) * 40, 0, Math.cos(step * 1.26) * -40])),
      ...[[-0.12, 0.04, 0.3], [0.14, -0.04, 0.26], [0.02, 0.14, 0.22]].map(([x, z, size]) => ({ ...tomato([size, size * 0.9, size], [x, 0.48, z]), colors: { Red: "Cyan", DarkGreen: "White" } })),
    ],
  },
  // A bowl woven of twigs and straw, eggs of slime in it.
  "nest-bowl": {
    pieces: [
      bowl("Wood", "DarkWood", [1.2, 0.46, 1.2], [0, 0, 0]),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((step) => plank(step % 2 ? "LightWood" : "DarkWood", [0.62, 0.07, 0.07], [Math.cos(step * 0.785) * 0.5, 0.36 + (step % 3) * 0.03, Math.sin(step * 0.785) * 0.5], [0, 90 - step * 45 + 14, (step % 2) * 12])),
      ...[0, 1, 2].map((step) => plume("Yellow", [0.36, 0.26, 0.36], [Math.cos(step * 2.1) * 0.44, 0.38, Math.sin(step * 2.1) * 0.44], [0, step * 50, 0])),
      ...[[-0.14, 0.06, 0.32], [0.16, -0.06, 0.28], [0.02, 0.2, 0.24]].map(([x, z, size]) => ({ ...tomato([size, size * 0.9, size], [x, 0.22, z]), colors: { Red: "Cyan", DarkGreen: "White" } })),
    ],
  },
  "moleking-dog": { from: "Blob/glTF/Dog.gltf", clips: ["Idle"], tall: 1.25, stretch: [1.05, 0.85, 1.2], parts: dog, pieces: [...claws(-0.5, 1.03, 1.7), ...claws(0.5, 1.03, 1.7), ...crown(1.2, 0.0, 1.5)] },
  "moleking-yeti": { from: "Blob/glTF/Yeti.gltf", clips: ["Idle"], tall: 1.35, stretch: [1, 0.85, 1.05], parts: yeti, pieces: [...claws(-0.56, 0.98, 1.7), ...claws(0.56, 0.98, 1.7), ...crown(1.3, -0.1, 1.5)] },
  "mother-twigs": { from: "Blob/glTF/GreenSpikyBlob.gltf", clips: ["Idle"], tall: 1.45, parts: spiky, pieces: shield(0.5, 0.2, 0.74, 1.0) },
  "mother-hen": { from: "Blob/glTF/Chicken.gltf", clips: ["Idle"], tall: 1.3, parts: hen, pieces: shield(0.5, 0.2, 0.74, 1.0) },
};

const stone = (from, size, at, lean, turn) => ({ from, colors: { Rock: "Rock", Green: "DarkGreen" }, size, at, lean, ...(turn && { turn }) });
/** Five places on a ring that fits phase 18's box of 2 m by 2 m, the gap between two of them to the front. */
const ring = (radius) => [0, 1, 2, 3, 4].map((step) => ({ x: Math.sin(((step + 0.5) * 72 * Math.PI) / 180) * radius, z: Math.cos(((step + 0.5) * 72 * Math.PI) / 180) * radius, turn: (step + 0.5) * 72 }));

/** Phase 18: the old stones in the corner, closed. */
const phase18 = {
  // Five of the pack's one tall stone, of five heights.
  "stones-tall": { pieces: ring(0.74).map(({ x, z, turn }, step) => stone("Rock_Moss_1", [0.62, [1.9, 1.5, 1.75, 1.35, 1.65][step], 0.54], [x, -0.08, z], [[4, -6, 3, -5, 6][step], turn, [-5, 4, 6, -3, 2][step]])) },
  // Five different boulders stood on end.
  "stones-boulders": { pieces: ring(0.72).map(({ x, z, turn }, step) => stone(`Rock_Moss_${[4, 6, 7, 3, 5][step]}`, [0.6, [1.6, 1.3, 1.5, 1.2, 1.45][step], 0.52], [x, -0.05, z], [[3, -5, 4, -4, 5][step], turn, [-4, 5, -6, 3, -2][step]], [90, 0, 0])) },
  // Five broad slabs close together, leaning out like a crown.
  "stones-slabs": { pieces: ring(0.66).map(({ x, z, turn }, step) => stone("Rock_Moss_2", [0.78, [1.7, 1.4, 1.55, 1.3, 1.6][step], 0.34], [x, -0.05, z], [-10, turn, [3, -4, 5, -3, 2][step]])) },
};

export const bodies = { ...makes, ...phase8, ...phase10, ...phase11, ...phase18 };
