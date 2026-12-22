// The land beyond the home farm: the sign that offers it, the barn that opens, and the stone windmill with its sails apart, so they can turn.
import { disc, plank, post } from "./kits.mjs";

/** The stone windmill is this much smaller than its model, so its foot is the 2.4 meters the rules give it. */
const MILL = 0.6;
const mill = (meters) => meters.map((each) => each * MILL);
/** The doorway of the barn model and each of its two doors, as boxes in the model's own meters. */
const DOORWAY = [[-1.95, 0.17, 3.78], [1.86, 2.36, 4.03]];
const DOOR = [[-0.02, 0.17, 3.78], [1.86, 2.36, 4.03]];
const BARN_COLORS = { DarkRed: "DarkRed", White: "White", LightRed: "LightRed", RoofBlack: "RoofBlack" };

export const land = {
  // A post with a board, a red band across it and a coin: this land can be bought. The screen says for how much.
  ForSale: [
    post("Wood", [0.13, 1.8, 0.13]),
    plank("DarkWood", [1.0, 0.09, 0.12], [0, 1.62, 0.03]),
    plank("Cream", [0.86, 0.52, 0.05], [0, 1.06, 0.09]),
    plank("Red", [0.96, 0.13, 0.03], [0, 1.25, 0.125], [0, 0, 16]),
    disc("Gold", 0.26, 0.05, [0.22, 1.2, 0.14], [90, 0, 0]),
  ],
  // The barn without its doors, which are a model of their own and slide open when the north grounds are bought.
  BarnBody: [{ from: "Barn", colors: BARN_COLORS, holes: [DOORWAY], size: [7.72, 6.01, 8.22], at: [0, 0, 0.12] }],
  BarnDoor: [{ from: "Barn", colors: BARN_COLORS, keep: DOOR, size: [1.86, 2.17, 0.23] }],
  // A whitewashed stone mill with a red cap. Its sails are their own model, with the axle at the origin.
  MillTower: [
    { from: "TowerWindmill", colors: { DarkGrey: "Cream", Grey: "Rock", RoofBlack: "Red", White: "Wood", Black: "Black", DarkBrown: "DarkWood" }, size: mill([4.7, 8.86, 4.99]), at: mill([0, 0, -0.095]) },
    { from: "TowerWindmill", colors: { LightBrown: "Wood" }, keep: [[-3, -1, -3], [3, 3.2, 3]], size: mill([4.62, 3.03, 4.63]), at: mill([-0.01, 0, -0.105]) },
  ],
  MillSails: [{ from: "TowerWindmill", colors: { LightBrown: "Wood" }, keep: [[-4.1, 3.2, 1], [4.1, 11.6, 2]], size: mill([7.93, 7.95, 0.53]), at: mill([0, -3.975, 0]) }],
};
