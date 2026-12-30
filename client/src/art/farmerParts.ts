// Puts a farmer together from parts for any look.
import { type BufferGeometry, type MeshToonMaterial, SkinnedMesh } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Look } from "../../../shared/looks";
import { type AnimatedModel, materialName, merge, skinnedIn } from "./models";
import { farmerColor } from "./palette";
import { paint, toonMaterial } from "./toon";

type Skinned = SkinnedMesh<BufferGeometry, MeshToonMaterial>;

/** A farmer of one's own, ready to stand on the farm: one mesh for the body with everything it wears, and one for the Seed Shooter. */
export interface FarmerModel extends AnimatedModel {
  readonly body: Skinned;
  readonly shooter: Skinned;
}

/** One piece of a farmer in one color, on the bones of the body it was made for. */
export interface Piece {
  readonly color: string;
  readonly geometry: BufferGeometry;
}

/** Stand-in until the parts are in: which piece each material of today's farmer is. */
const PIECES: Readonly<Record<string, string>> = {
  ...{ Brown: "Top", LightBlue: "Trousers", Beige: "Hat", Red: "Band", Brown2: "mud", Skin: "Skin", Eyebrows: "Hair", Eye: "Ink" },
  ...{ Shooter_DarkBrown: "wood", Shooter_Grey: "gold", Shooter_Black: "red" },
};

/** Joins pieces into one painted geometry. Anything bound to the same bones can go in with them. */
export function mergePieces(pieces: readonly Piece[], look: Look, dyes: Readonly<Record<string, number>> = {}): BufferGeometry {
  return merge(pieces.map(({ color, geometry }) => paint(geometry.clone(), dyes[color] ?? farmerColor(color, look))));
}

/** The farmer of a look. `dyes` paints pieces in colors no player can choose, for the pictures of customers. */
export function farmerOf(model: AnimatedModel, look: Look, dyes?: Readonly<Record<string, number>>): FarmerModel {
  const root = clone(model.root);
  const originals = skinnedIn(root);
  const [first] = originals;
  if (!first) throw new Error("The farmer model has no parts");
  const wear = (isShooter: boolean): Skinned => {
    const worn = originals.filter((mesh) => materialName(mesh).startsWith("Shooter_") === isShooter);
    const pieces = worn.map((mesh) => ({ color: PIECES[materialName(mesh)] ?? "", geometry: mesh.geometry }));
    const mesh = new SkinnedMesh(mergePieces(pieces, look, dyes), toonMaterial());
    first.parent?.add(mesh);
    mesh.bind(first.skeleton, first.bindMatrix);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // The limits used to skip off-screen objects ignore the animation, so they would be wrong.
    mesh.frustumCulled = false;
    return mesh;
  };
  const [body, shooter] = [wear(false), wear(true)];
  for (const mesh of originals) mesh.removeFromParent();
  return { root, clips: model.clips, body, shooter };
}
