// Puts a farmer together from parts for any look. The parts are cut by tools/models/farmer.js.
import { type BufferGeometry, Float32BufferAttribute, type Mesh, type MeshToonMaterial, type Object3D, SkinnedMesh, Vector3 } from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { bodyIn, extraOf, type Look, type Part } from "../../../shared/looks";
import { type AnimatedModel, materialName, merge, meshesIn, skinnedIn } from "./models";
import { farmerColor } from "./palette";
import { type BodyId, rarePieces, type RareShapes, type Wearer, withExtra } from "./rareParts";
import { paint, toonMaterial } from "./toon";

/** The files keep places as whole numbers, this many to a meter. */
export const POINTS_A_METER = 8192;

type Skinned = SkinnedMesh<BufferGeometry, MeshToonMaterial>;

/** A farmer of one's own, ready to stand on the farm: one mesh for the body with everything it wears, and one for the Seed Shooter. */
export interface FarmerModel extends AnimatedModel {
  readonly body: Skinned;
  readonly shooter: Skinned;
  /** False on a peg leg, which no boot goes over. */
  readonly hasLeftFoot: boolean;
}

/** One piece of a farmer in one color, on the bones of the body it was made for. `color` is a name `farmerColor` knows. */
export interface Piece {
  readonly color: string;
  readonly geometry: BufferGeometry;
}

/** A skeleton with its clips, and everything that body can wear. */
export interface FarmerBody extends AnimatedModel, Omit<Wearer, "id"> {}

/**
 * The normals of triangles that share no points, three numbers a corner. Every face of the packs is flat, so the files leave normals
 * out. Two triangles written around the same corner, `a b c` and `a c d`, are one face of four corners.
 */
export function faceNormals(corners: ArrayLike<number>, places: Float32Array): Float32Array {
  const normals = new Float32Array(corners.length * 3);
  const [a, b, c, face] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  /** As long as twice the triangle is large, so the larger half of a face counts for more. */
  const across = (first: number): Vector3 => {
    [a, b, c].forEach((point, corner) => point.fromArray(places, (corners[first + corner] ?? 0) * 3));
    return b.sub(a).cross(c.sub(a));
  };
  for (let at = 0; at < corners.length; ) {
    const isFour = corners[at + 3] === corners[at] && corners[at + 4] === corners[at + 2];
    face.copy(across(at));
    if (isFour) face.add(across(at + 3));
    face.normalize();
    const end = at + (isFour ? 6 : 3);
    for (; at < end; at += 1) face.toArray(normals, at * 3);
  }
  return normals;
}

/** In meters, and with its normals. */
function unpack(mesh: Mesh): Piece {
  const { index, attributes } = mesh.geometry;
  const places = attributes.position;
  if (!index || !places) throw new Error(`${mesh.name} is not packed as a farmer's part`);
  const meters = Float32Array.from({ length: places.count * 3 }, (_, at) => places.getComponent(Math.floor(at / 3), at % 3) / POINTS_A_METER);
  const packed = mesh.geometry.clone().setAttribute("position", new Float32BufferAttribute(meters, 3));
  return { color: materialName(mesh), geometry: packed.toNonIndexed().setAttribute("normal", new Float32BufferAttribute(faceNormals(index.array, meters), 3)) };
}

/** Takes a file's parts out of its scene. Each is unpacked when somebody first wears it. Null for a name the file does not have. */
function readParts(scene: Object3D): (name: string) => readonly Piece[] | null {
  const parts = new Map<string, Object3D>();
  scene.traverse((each) => {
    // The pieces of a part are named after it, with a number behind.
    if (/^((man|woman)-)?(head|top|trousers|extra)-[a-zA-Z]+$/.test(each.name)) parts.set(each.name, each);
  });
  for (const part of parts.values()) part.removeFromParent();
  const unpacked = new Map<string, readonly Piece[]>();
  return (name) => {
    const part = parts.get(name);
    if (!part) return null;
    const pieces = unpacked.get(name) ?? meshesIn(part).map(unpack);
    unpacked.set(name, pieces);
    return pieces;
  };
}

/** Takes the parts off the skeleton. */
export function readBody({ scene, animations }: GLTF): FarmerBody {
  const partOf = readParts(scene);
  const skeleton = skinnedIn(scene)[0]?.skeleton;
  if (!skeleton) throw new Error("The farmer model has no skeleton");
  const bones = skeleton.bones.map(({ name }) => name);
  const thigh = skeleton.boneInverses[bones.indexOf("UpperLegL")];
  return {
    root: scene,
    clips: animations,
    bones,
    hips: thigh ? new Vector3().setFromMatrixPosition(thigh.clone().invert()).y : 0,
    pieces: (name) => {
      const pieces = partOf(name);
      if (!pieces) throw new Error(`No farmer's part called ${name}`);
      return pieces;
    },
  };
}

/** The shapes of the rare things to wear. They are bound to bones by number, and both bodies count theirs alike. */
export function readRare({ scene }: Pick<GLTF, "scene">): RareShapes {
  const partOf = readParts(scene);
  return (name) => partOf(name) ?? [];
}

/** Joins pieces into one painted geometry. Whatever is bound to bones of the same skeleton can go in with them. */
export function mergePieces(pieces: readonly Piece[], look: Look, dyes: Readonly<Record<string, number>> = {}): BufferGeometry {
  return merge(pieces.map(({ color, geometry }) => paint(geometry.clone(), dyes[color] ?? farmerColor(color, look))));
}

/** Everything a look puts on: its head, its top, its trousers with their shoes, and the small thing over them. `shapes` are the rare things', if they are loaded. */
export function piecesOf(body: FarmerBody, look: Look, shapes: RareShapes = () => []): readonly Piece[] {
  const { id, heads, tops, trousers } = bodyIn(look);
  const wearer = { ...body, id: id as BodyId };
  const wear = (list: string, row: Part | undefined): readonly Piece[] => {
    const name = `${list}-${row?.id ?? ""}`;
    return row?.rare ? rarePieces(wearer, shapes, name) : body.pieces(name);
  };
  const worn = { head: wear("head", heads[look[1]]), top: wear("top", tops[look[2]]), trousers: wear("trousers", trousers[look[3]]) };
  return withExtra(worn, extraOf(look), wearer, shapes);
}

interface Wardrobe {
  /** In the order of LOOKS.bodies. */
  readonly bodies: readonly FarmerBody[];
  readonly shapes?: RareShapes | undefined;
}

/** The farmer of a look. `dyes` paints pieces in colors no player can choose, for the pictures of customers. */
export function farmerOf({ bodies, shapes }: Wardrobe, look: Look, dyes?: Readonly<Record<string, number>>): FarmerModel {
  const body = bodies[look[0]];
  if (!body) throw new Error(`No body ${look[0]}`);
  const root = clone(body.root);
  const gun = skinnedIn(root);
  const [first] = gun;
  if (!first) throw new Error("The farmer model has no skeleton");
  const wear = (pieces: readonly Piece[]): Skinned => {
    const mesh = new SkinnedMesh(mergePieces(pieces, look, dyes), toonMaterial());
    root.add(mesh);
    mesh.bind(first.skeleton, first.bindMatrix);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // The limits used to skip off-screen objects ignore the animation, so they would be wrong.
    mesh.frustumCulled = false;
    return mesh;
  };
  const model = { root, clips: body.clips, body: wear(piecesOf(body, look, shapes)), shooter: wear(gun.map(unpack)), hasLeftFoot: extraOf(look) !== "pegLeg" };
  for (const mesh of gun) mesh.removeFromParent();
  return model;
}
