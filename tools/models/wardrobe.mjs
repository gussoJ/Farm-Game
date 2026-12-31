// What a farmer of each body can wear: which character of the packs each part is cut from, and what each of its materials becomes.
// A material becomes a choice of the look (Skin, Hair, Top, Trousers), the straw hat that goes with the top (Hat, Band), near-black
// (Ink), or a color of the palette that never changes. client/src/art/palette.ts paints them by these names.
// A part's name is its list and its id in shared/looks.ts.
import { straw } from "./defense.mjs";
import { bowl, disc, plank, pumpkin, tub } from "./kits.mjs";

const MEN = "Ultimate Modular Men- Feb 2022";
const WOMEN = "Ultimate Modular Women - April 2022";

/** Means the same on everybody. */
const PERSON = { Skin: "Skin", Skin_Darker: "Skin", Hair: "Hair", Eyebrows: "Hair", Moustache: "Hair", Hair_Brown: "Hair", Hair_Blond: "Hair", Hair_Black: "Hair", Eye: "Ink", Earrings: "gold", Gold: "gold" };

/** One mesh of a character. */
const cut = (pack, character, mesh, colors) => ({ gltf: `${pack}/Individual Characters/glTF/${character}.gltf`, mesh, colors: { ...PERSON, ...colors } });
const man = (character, mesh, colors) => cut(MEN, character, mesh, colors);
const woman = (character, mesh, colors) => cut(WOMEN, character, mesh, { Brown: "Ink", ...colors });

/** Trousers always come with their own shoes. */
const MAN = {
  "head-farmer": [man("Farmer", "Farmer_Head", { Beige: "Hat", Red: "Band" })],
  "head-worker": [man("Worker", "Worker_Head", { Worker_Yellow: "gold" })],
  "head-punk": [man("Punk", "Punk_Head", { Red: "Hair", Red_Dark: "Skin" })],
  "head-adventurer": [man("Adventurer", "Adventurer_Head")],
  "head-beach": [man("Beach", "Beach_Head")],
  "head-casual": [man("Casual_2", "Casual2_Head")],
  "head-hoodie": [man("Casual_Hoodie", "Casual_Head")],
  "head-suit": [man("Suit", "Suit_Head")],

  "top-farmer": [man("Farmer", "Farmer_Body", { Brown: "Top", LightBlue: "Trousers", Beige: "Hat" })],
  "top-worker": [man("Worker", "Worker_Body", { Worker_Vest: "Top", LightBrown: "cream", Worker_Yellow: "gold" })],
  "top-punk": [man("Punk", "Punk_Body", { Black: "Top", White: "cream" })],
  "top-adventurer": [man("Adventurer", "Adventurer_Body", { Green: "Top", LightGreen: "wood" })],
  "top-beach": [man("Beach", "Beach_Body", { LightBrown: "Top" })],
  "top-casual": [man("Casual_2", "Casual2_Body", { LightBrown: "Top" })],
  "top-hoodie": [man("Casual_Hoodie", "Casual_Body", { Purple: "Top" })],
  "top-suit": [man("Suit", "Suit_Body", { Suit: "Top", White: "cream", Tie: "red" })],

  "trousers-farmer": [man("Farmer", "Farmer_Pants", { LightBlue: "Trousers" }), man("Farmer", "Farmer_Feet", { Brown: "Top", Brown2: "mud" })],
  "trousers-worker": [man("Worker", "Worker_Legs", { Brown: "Trousers", Brown2: "mud" }), man("Worker", "Worker_Feet", { Grey: "mud", Black: "Ink" })],
  "trousers-punk": [man("Punk", "Punk_Legs", { LightBlue: "Trousers" }), man("Punk", "Punk_Feet", { Black: "Ink" })],
  "trousers-adventurer": [man("Adventurer", "Adventurer_Legs", { Brown: "Trousers", Brown2: "mud" }), man("Adventurer", "Adventurer_Feet", { Grey: "wood", Black: "Ink" })],
  "trousers-beach": [man("Beach", "Beach_Legs", { Red_Dark: "Trousers", White: "cream" }), man("Beach", "Beach_Feet", { Red_Dark: "red" })],
  "trousers-casual": [man("Casual_2", "Casual2_Legs", { LightBlue: "Trousers" }), man("Casual_2", "Casual2_Feet", { Red_Dark: "red", White: "cream" })],
  "trousers-hoodie": [man("Casual_Hoodie", "Casual_Legs", { LightBlue: "Trousers" }), man("Casual_Hoodie", "Casual_Feet", { Purple: "slate", White: "cream" })],
  "trousers-suit": [man("Suit", "Suit_Legs", { Suit: "Trousers" }), man("Suit", "Suit_Feet", { Black: "Ink" })],
};

/** Of the ten women: the Suit's head is Casual's, the Soldier's top and trousers are the plainest and the heaviest, and the Adventurer's top has her backpack sewn on. */
const WOMAN = {
  "head-casual": [woman("Casual", "Casual_Head")],
  "head-worker": [woman("Worker", "Worker_Head", { DarkBrown: "Hair", Worker_Yellow: "gold" })],
  "head-punk": [woman("Punk", "Punk_Head", { Pink: "Hair", Black: "Ink" })],
  "head-adventurer": [woman("Adventurer", "Adventurer_Head")],
  "head-formal": [woman("Formal", "Formad_Head", { Red: "Hair" })],
  "head-soldier": [woman("Soldier", "Soldier_Head")],
  "head-medieval": [woman("Medieval", "Medieval_Head", { DarkBrown: "Top", White: "Hair", Black: "slate" })],
  "head-witch": [woman("Witch", "Witch_Head", { Purple: "Top" })],

  "top-casual": [woman("Casual", "Casual_Body", { White: "Top" })],
  "top-worker": [woman("Worker", "Worker_Body", { Worker_Vest: "Top", White: "cream", Worker_Yellow: "gold" })],
  "top-punk": [woman("Punk", "Punk_Body", { Pink: "Top", Black: "slate" })],
  "top-sciFi": [woman("SciFi", "SciFi_Body", { Blue: "Top", Black: "slate", Metal: "cream", LightBlue: "gold" })],
  "top-formal": [woman("Formal", "Formal_Body", { LimeGreen: "Top" })],
  "top-suit": [woman("Suit", "Suit_Body", { Black: "Top", White: "cream" })],
  "top-medieval": [woman("Medieval", "Medieval_Body", { LightBrown: "Top", Black: "slate", DarkBrown: "mud", Metal: "cream" })],
  "top-witch": [woman("Witch", "Witch_Body", { Purple: "Top", Brown2: "mud" })],

  "trousers-casual": [woman("Casual", "Casual_Legs", { Orange: "Trousers" }), woman("Casual", "Casual_Feet", { Grey: "mud" })],
  "trousers-worker": [woman("Worker", "Worker_Legs", { Brown_02: "Trousers", Brown2: "mud" }), woman("Worker", "Worker_Feet", { Black: "Ink" })],
  "trousers-punk": [woman("Punk", "Punk_Legs", { Black: "Trousers" }), woman("Punk", "Punk_Feet", { Black: "Ink", Grey: "slate" })],
  "trousers-adventurer": [woman("Adventurer", "Adventurer_Legs", { Brown_02: "Trousers", LightGreen: "mud", Brown2: "mud", White: "cream" }), woman("Adventurer", "Adventurer_Feet", { Brown_02: "wood", Brown2: "mud" })],
  "trousers-formal": [woman("Formal", "Formal_Legs", { LimeGreen: "Trousers" }), woman("Formal", "Formal_Feet", { Red: "red" })],
  "trousers-suit": [woman("Suit", "Suit_Legs", { Black: "Trousers" }), woman("Suit", "Suit_Feet", { Black: "Ink" })],
  "trousers-medieval": [woman("Medieval", "Medieval_Legs", { Black: "Trousers" }), woman("Medieval", "Medieval_Feet", { DarkBrown: "wood", LightBrown: "mud" })],
  "trousers-witch": [woman("Witch", "Witch_Legs", { Brown: "slate", Purple: "Trousers" }), woman("Witch", "Witch_Feet", { Brown2: "mud" })],
};

/** Pieces held by one bone. Head and chest rest in the same place in both bodies, so one recipe fits both. Heights are from the ground, in meters. */
const on = (bone, ...pieces) => pieces.map((piece) => ({ ...piece, bone }));
/** A pest this tool made before, sitting on somebody. */
const pest = (name, settings) => ({ pest: name, ...settings });

/** A head with short hair and nothing on it, for whatever comes on top. */
const BARE = { man: man("Farmer", "Farmer_Head", { Beige: null, Red: null }), woman: woman("Adventurer", "Adventurer_Head") };
const STRAW_HAT = man("Farmer", "Farmer_Head", { Skin: null, Eyebrows: null, Eye: null, Beige: "Hat", Red: "Band" });
/** The king's crown alone, a size larger to go round a bob. */
const CROWN = { ...man("King", "King_Head", { Skin: null, Eye: null, Hair_White: null }), most: { Gold: 700 }, grow: 1.16, up: 0.03 };

const JACK = on(
  "Head",
  pumpkin("carrot", "pine", [0.42, 0.42, 0.4], [0, 1.5, 0.05]),
  ...[-1, 1].map((side) => ({ from: "Carrot_Crop", colors: { LightOrange: "Ink" }, size: [0.1, 0.09, 0.05], at: [side * 0.085, 1.785, 0.175], lean: [-14, side * 16, 180] })),
  plank("Ink", [0.2, 0.045, 0.05], [0, 1.6, 0.215]),
  ...[-0.055, 0.05].map((x, index) => plank("carrot", [0.035, 0.026, 0.055], [x, 1.6 + index * 0.02, 0.22])),
);
/** No color of the palette is polished steel, and in slate the plate reads as cloth. */
const STEEL = "#a3a9b8";
/** Nor is any of them sackcloth: cream with two dark eyes reads as a skull. */
const SACKCLOTH = "#d3ab72";
/** Upside down, a little askew, with a bright rim and a handle on each side. */
const POT = on(
  "Head",
  tub("slate", "slate", [0.37, 0.16, 0.38], [0, 1.75, 0.05], [0, 0, 5]),
  disc("slate", 0.375, 0.05, [-0.01, 1.885, 0.05], [0, 0, 5]),
  disc(STEEL, 0.395, 0.03, [0, 1.745, 0.05], [0, 0, 5]),
  ...[-1, 1].flatMap((side) => {
    const y = 1.8 + side * 0.017;
    return [...[-0.05, 0.05].map((z) => plank(STEEL, [0.07, 0.022, 0.022], [side * 0.21, y, 0.05 + z])), plank(STEEL, [0.12, 0.022, 0.022], [side * 0.245, y, 0.05], [0, 90, 0])];
  }),
);
/** All of her: with fewer triangles the stalks of her eyes are the first to go. */
const SLUG = on("Head", pest("slug", { clip: "Idle", size: 0.25, at: [0, 1.83, 0.03], turn: 14, triangles: 2176 }));
const tuft = (size, at, lean) => ({ ...straw(size, at, lean), colors: { Green: "gold" } });
/** Pulled over the head, so its two corners stand up. The eyes and the mouth are sewn on. */
const SACK = on(
  "Head",
  pumpkin(SACKCLOTH, null, [0.36, 0.4, 0.36], [0, 1.48, 0.05]),
  ...[-1, 1].map((side) => ({ from: "Carrot_Crop", colors: { LightOrange: SACKCLOTH }, size: [0.13, 0.17, 0.1], at: [side * 0.18, 1.96, 0.05], lean: [0, 0, 180 - side * 42] })),
  disc("mud", 0.26, 0.05, [0, 1.51, 0.05]),
  ...[-1, 1].flatMap((side) => [
    ...[-45, 45].map((slant) => plank("Ink", [0.1, 0.024, 0.03], [side * 0.075, 1.735, 0.195], [-12, side * 18, slant])),
    tuft([0.16, 0.14, 0.16], [side * 0.07, 1.52, 0.09], [150, 0, side * 24]),
  ]),
  plank("Ink", [0.17, 0.022, 0.03], [0, 1.62, 0.215]),
  ...[-0.06, 0, 0.06].map((x) => plank("Ink", [0.018, 0.055, 0.03], [x, 1.605, 0.215])),
  plank("carrot", [0.13, 0.03, 0.13], [-0.02, 1.848, 0.04], [0, 20, 0]),
);
/** On the left shoulder, away from the weapon, looking where the farmer looks. */
const CROW = on("Chest", pest("crow", { clip: "Flying_Idle", fold: 0.52, size: 0.32, at: [0.24, 1.47, 0.06], triangles: 640 }));
/** A short cape edged with ermine: without the dark spots it reads as Santa's. It ends well above the belt. */
const MANTLE = on(
  "Chest",
  bowl("Top", "Top", [0.5, 0.36, 0.42], [0, 1.58, 0.04], [180, 0, 0]),
  { ...disc("cream", 0, 0, [0, 1.19, 0.04]), size: [0.56, 0.1, 0.48] },
  disc("cream", 0.29, 0.09, [0, 1.47, 0.05]),
  disc("gold", 0.08, 0.05, [0, 1.42, 0.2], [70, 0, 0]),
  ...[[-0.12, 0.25], [0.03, 0.275], [0.17, 0.21], [-0.05, -0.19]].map(([x, z]) => plank("Ink", [0.028, 0.055, 0.03], [x, 1.21, z])),
);
/** The king of the men's pack wears plate over a tunic. His bare hands are most of the weight, and a gauntlet needs less. */
const KNIGHT = man("King", "King_Body", { Metal: STEEL, Metal_Dark: "slate", Blue: "Top", Beige: "gold", Skin: "slate" });

const funny = (bare, hatted) => ({
  "head-pumpkin": JACK,
  "head-pot": [bare, ...POT],
  "head-slug": [...hatted, ...SLUG],
  "head-sack": SACK,
  "top-knight": [{ ...KNIGHT, most: { Skin: 380 } }],
});
const FUNNY_MAN = {
  ...funny(BARE.man, MAN["head-farmer"]),
  "head-king": [{ ...man("King", "King_Head", { Hair_White: "Hair" }), most: { Hair_White: 2050 } }],
  "top-crow": [...MAN["top-casual"], ...CROW],
  "top-king": [...MAN["top-hoodie"], ...MANTLE],
};
const FUNNY_WOMAN = {
  ...funny(BARE.woman, [BARE.woman, STRAW_HAT]),
  "head-farmer": [BARE.woman, STRAW_HAT],
  "head-king": [...WOMAN["head-casual"], CROWN],
  "top-crow": [...WOMAN["top-casual"], ...CROW],
  "top-king": [...WOMAN["top-suit"], ...MANTLE],
  "trousers-beach": MAN["trousers-beach"],
};

/** Both take the same gun in the same hand. The women's clips are the men's written at 24 keys a second, so they are played back in the men's time. */
const SHOOTER = man("Swat", "Pistol", { DarkBrown: "wood", Grey: "gold", Black: "red" });
// The eight the game plays, and walking, stepping aside and dying. The pack's other twelve nothing plays, and with them the two files were over their budget:
// Idle_Neutral, Idle_Gun, Idle_Gun_Shoot, Idle_Sword, Run_Shoot, Sword_Slash, Punch_Left, Punch_Right, Kick_Left, Wave, HitRecieve, HitRecieve_2. A name put back here is in the files again.
const CLIPS = ["Idle", "Idle_Gun_Pointing", "Walk", "Run", "Run_Back", "Run_Left", "Run_Right", "Gun_Shoot", "Kick_Right", "Interact", "Roll", "Death"];
const STRIDES = ["Run", "Run_Back", "Run_Left", "Run_Right"];
const body = (skeleton, pace, parts) => ({ skeleton, pace, parts, shooter: SHOOTER, clips: CLIPS, strides: STRIDES });

export const farmers = {
  "farmer.glb": body(`${MEN}/Individual Characters/glTF/Farmer.gltf`, 1, { ...MAN, ...FUNNY_MAN }),
  "farmwoman.glb": body(`${WOMEN}/Individual Characters/glTF/Casual.gltf`, 0.8, { ...WOMAN, ...FUNNY_WOMAN }),
};
