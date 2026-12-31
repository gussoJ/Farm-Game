// The bodies the owner chooses from, before any of them is the game's: phase 17's makes of turret beside the ones built in, and the new
// bodies of phases 8, 10, 11 and 18. A recipe with `from` reshapes one of the packs' monsters (body.js says how); one without is a kit.
import { defense, plume, sized } from "./defense.mjs";
import { carrot, disc, plank, post, tomato, tub } from "./kits.mjs";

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

export const bodies = { ...makes };
