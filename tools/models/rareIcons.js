// The rare things to wear and the crate they come in, as icons. What is worn on the body is shown on the first farmer; a small thing
// that reads without anybody in it is shown alone, as large as the icon allows.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DEFAULT_LOOKS, LOOKS } from "../../shared/looks";
import { farmerOf, mergePieces, readBody, readRare } from "../../client/src/art/farmerParts";
import { rarePieces, withExtra } from "../../client/src/art/rareParts";

const OWN = DEFAULT_LOOKS[0];
const MAN = LOOKS.bodies[OWN[0]];
const row = (rows, id) => rows.findIndex((each) => each.id === id);
/** The first farmer in other things, each by its name in the looks' lists. */
const wearing = ({ head = "farmer", top = "farmer", trousers = "farmer", extra = "none" }) => [
  ...[OWN[0], row(MAN.heads, head), row(MAN.tops, top), row(MAN.trousers, trousers)],
  ...[OWN[4], OWN[5], OWN[6], OWN[7], row(LOOKS.extras, extra)],
];

const FACING = { tilt: 0.15, turn: 0.4, roll: 0 };
/** Nearly from the front, where both sides of a thing must show. */
const SQUARE = { tilt: 0.15, turn: 0.15, roll: 0 };

/**
 * Name of the icon, what to draw, and how to turn it toward the viewer. `stand` poses a farmer. The game fetches the rare shapes
 * only when a look needs them, so the farmer's file and theirs are read here once more, and put together as the game does it.
 */
export async function rareIcons(folder, models, stand) {
  const loader = new GLTFLoader().setPath(folder);
  const man = { ...readBody(await loader.loadAsync("farmer.glb")), id: MAN.id };
  const shapes = readRare(await loader.loadAsync("rare.glb"));
  const worn = (things) => stand(farmerOf({ bodies: [man], shapes }, wearing(things)));
  const alone = (pieces) => mergePieces(pieces, OWN);
  const legs = (trousers) => alone(rarePieces(man, shapes, `trousers-${trousers}`));
  const pegged = withExtra({ head: [], top: [], trousers: man.pieces("trousers-farmer") }, "pegLeg", man, shapes);
  return {
    // From the side, so the beak and the comb stand out of the outline: the suit is the color of the book's page.
    chickenSuit: [worn({ head: "chickenSuit", top: "chickenSuit", trousers: "chickenSuit" }), { tilt: 0.15, turn: 0.7, roll: 0, frame: [0.05, 1.6, 0.4] }],
    gimpSuit: [worn({ head: "gimpSuit", top: "gimpSuit", trousers: "gimpSuit" }), { ...FACING, frame: [0.04, 1.57, 0.38] }],
    // Down to the knees only, or the leaf is a speck.
    figLeaf: [legs("figLeaf"), { ...SQUARE, frame: [0, 0.8, 0.34] }],
    fallenTrousers: [legs("fallenTrousers"), FACING],
    // On a bare head and chest: alone, the two halves are the tomato crop over again.
    tomatoBikini: [worn({ head: "beach", top: "tomatoBikini" }), { ...FACING, frame: [0.03, 1.43, 0.36] }],
    unicornHorn: [alone(shapes("extra-unicornHorn")), { tilt: 0.2, turn: 0.4, roll: -0.3 }],
    // On its leg, or it is the Pink Wobbler's icon.
    pegLeg: [alone(pegged), FACING],
    plunger: [alone(shapes("extra-plunger")), { tilt: 0.3, turn: 0.4, roll: -0.3 }],
    // Worn, because white wings alone are lost on the book's page.
    haloWings: [worn({ head: "beach", extra: "haloWings" }), { ...SQUARE, frame: [0, 1.6, 0.5] }],
    underpantsHat: [alone(shapes("extra-underpantsHat")), { tilt: 0.3, turn: 0.4, roll: 0 }],
    // From the side that shows on the seat, with its heart.
    whoopee: [alone(shapes("extra-whoopee")), { tilt: 0.3, turn: Math.PI - 0.4, roll: 0.25 }],
    ribbonCrate: [models.prop("RibbonCrate"), { tilt: 0.5, turn: 0.5, roll: 0 }],
  };
}
