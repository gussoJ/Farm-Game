/**
 * How the Pink Wobbler is cut: a rubber rod in pieces of one length, foot first, each a model of its own that starts at its joint
 * and points along +z. A ball at every joint fills the gap a bend opens. tools/models/toy.js turns them; the game bends them.
 */
export const TOY = { pieces: 6, length: 0.18 } as const;

export type ToyPiece = "Wobbler1" | "Wobbler2" | "Wobbler3" | "Wobbler4" | "Wobbler5" | "Wobbler6";
export const TOY_PIECES: readonly ToyPiece[] = ["Wobbler1", "Wobbler2", "Wobbler3", "Wobbler4", "Wobbler5", "Wobbler6"];
