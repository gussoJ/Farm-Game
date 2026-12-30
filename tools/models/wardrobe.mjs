// What a farmer of each body can wear: which character of the packs each part is cut from, and what each of its materials becomes.
// A material becomes a choice of the look (Skin, Hair, Top, Trousers), the straw hat that goes with the top (Hat, Band), near-black
// (Ink), or a color of the palette that never changes. client/src/art/palette.ts paints them by these names.
// A part's name is its list and its id in shared/looks.ts.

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
  "top-medieval": [woman("Medieval", "Medieval_Body", { DarkBrown: "Top", Black: "slate", LightBrown: "mud", Metal: "cream" })],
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

/** Both take the same gun in the same hand. The women's clips are the men's written at 24 keys a second, so they are played back in the men's time. */
const SHOOTER = man("Swat", "Pistol", { DarkBrown: "wood", Grey: "gold", Black: "red" });
const CLIPS = ["Idle", "Run", "Run_Back", "Run_Left", "Run_Right", "Idle_Gun_Pointing", "Gun_Shoot", "Interact", "Death", "Roll", "HitRecieve", "Kick_Right"];
const STRIDES = ["Run", "Run_Back", "Run_Left", "Run_Right"];
const body = (skeleton, pace, parts) => ({ skeleton, pace, parts, shooter: SHOOTER, clips: CLIPS, strides: STRIDES });

export const farmers = {
  "farmer.glb": body(`${MEN}/Individual Characters/glTF/Farmer.gltf`, 1, MAN),
  "farmwoman.glb": body(`${WOMEN}/Individual Characters/glTF/Casual.gltf`, 0.8, WOMAN),
};
