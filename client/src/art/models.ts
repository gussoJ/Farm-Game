import { type AnimationClip, type BufferGeometry, Float32BufferAttribute, Mesh, type Object3D, SkinnedMesh } from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Look, needsRare, plainLook } from "../../../shared/looks";
import { type FarmerModel, farmerOf, readBody, readRare } from "./farmerParts";
import { propColor } from "./palette";
import type { RareShapes } from "./rareParts";
import { paint } from "./toon";

export interface AnimatedModel {
  readonly root: Object3D;
  readonly clips: readonly AnimationClip[];
}

export interface Models {
  /** A single painted geometry per prop, ready for instancing. */
  readonly prop: (name: string) => BufferGeometry;
  /** A new farmer for a look, merged and painted. `dyes` paints pieces in colors no player can choose. */
  readonly farmerOf: (look: Look, dyes?: Readonly<Record<string, number>>) => FarmerModel;
  /** The look as it can be drawn now: without its rare things until their file is here, which is fetched the first time one is asked for. */
  readonly wearable: (look: Look) => Look;
  readonly slug: AnimatedModel;
  readonly crow: AnimatedModel;
  readonly beetle: AnimatedModel;
  readonly ironback: AnimatedModel;
  readonly spitter: AnimatedModel;
  readonly magpie: AnimatedModel;
  readonly mole: AnimatedModel;
  readonly harvester: AnimatedModel;
}

export function meshesIn(root: Object3D): Mesh[] {
  const found: Mesh[] = [];
  root.traverse((each) => {
    if (each instanceof Mesh) found.push(each as Mesh);
  });
  return found;
}

export const skinnedIn = (root: Object3D): SkinnedMesh[] => meshesIn(root).filter((mesh): mesh is SkinnedMesh => mesh instanceof SkinnedMesh);

export function materialName(mesh: Mesh): string {
  return Array.isArray(mesh.material) ? "" : mesh.material.name;
}

export function merge(geometries: readonly BufferGeometry[]): BufferGeometry {
  // The library returns null when the pieces do not fit together, whatever its types say.
  const merged = mergeGeometries([...geometries]) as BufferGeometry | null;
  if (!merged) throw new Error("These model parts cannot be merged");
  return merged;
}

/** The files keep normals in single bytes to stay small. Pieces made in code have full ones, and only equals can be merged. */
function unpackNormals(geometry: BufferGeometry): BufferGeometry {
  const packed = geometry.getAttribute("normal");
  const values = Array.from({ length: packed.count }, (_, index) => [packed.getX(index), packed.getY(index), packed.getZ(index)]).flat();
  return geometry.setAttribute("normal", new Float32BufferAttribute(values, 3));
}

/** A body with loose pieces on it, such as claws, that are painted like any prop. */
function dressed(model: AnimatedModel): AnimatedModel {
  for (const mesh of meshesIn(model.root)) if (!(mesh instanceof SkinnedMesh)) paint(unpackNormals(mesh.geometry), propColor("", materialName(mesh)));
  return model;
}

const animated = ({ scene, animations }: GLTF): AnimatedModel => ({ root: scene, clips: animations });

/** Milliseconds before a file that did not come is asked for again. */
const RETRY_MS = 5000;

/** The shapes of the rare things to wear, fetched once a look on the farm first needs one: most farms never do. */
export function createRare(load: () => Promise<RareShapes>) {
  let shapes: RareShapes | undefined;
  let isComing = false;
  return {
    shapes: () => shapes,
    /** Whether this look can be drawn whole now. If not, what it needs is on its way, and it is asked again every frame. */
    isReadyFor(look: Look): boolean {
      if (shapes || !needsRare(look)) return true;
      if (isComing) return false;
      isComing = true;
      load().then((loaded) => {
        shapes = loaded;
      }).catch((error: unknown) => {
        console.error("The rare things to wear could not be loaded", error);
        setTimeout(() => {
          isComing = false;
        }, RETRY_MS);
      });
      return false;
    },
  };
}

/** Loads every model the farm needs but the rare things to wear. About 11 MB in total. */
export async function loadModels(folder = "/assets/models/"): Promise<Models> {
  const loader = new GLTFLoader().setPath(folder);
  const [beetle, ironback, spitter, magpie, mole, harvester] = await Promise.all(["beetle.glb", "ironback.glb", "spitter.glb", "magpie.glb", "mole.glb", "harvester.glb"].map((file) => loader.loadAsync(file)));
  const [man, woman, slug, crow, ...props] = await Promise.all(
    ["farmer.glb", "farmwoman.glb", "slug.glb", "crow.glb", "props.glb", "kitchen.glb", "tools.glb", "van.glb", "defense.glb", "world.glb", "garden.glb", "extras.glb", "wobbler.glb", "mound.glb"].map((file) => loader.loadAsync(file)),
  );
  if (!man || !woman || !slug || !crow || !beetle || !ironback || !spitter || !magpie || !mole || !harvester) throw new Error("A model file is missing");
  const land = await loader.loadAsync("land.glb");
  // In the order of LOOKS.bodies.
  const bodies = [man, woman].map(readBody);
  const rare = createRare(async () => readRare(await loader.loadAsync("rare.glb")));

  // Its ears, tail and sack come in the same file, as props beside the body.
  const beside = ["ThiefEars", "ThiefTail", "GoldSack"].flatMap((name) => harvester.scene.getObjectByName(name)?.removeFromParent() ?? []);

  const painted = new Map(
    [...[...props, land].flatMap(({ scene }) => scene.children), ...beside]
      .map((group) => {
        const parts = meshesIn(group).map((mesh) => paint(unpackNormals(mesh.geometry), propColor(group.name, materialName(mesh))));
        return [group.name, merge(parts)];
      }),
  );
  return {
    prop: (name) => {
      const geometry = painted.get(name);
      if (!geometry) throw new Error(`No model called ${name}`);
      return geometry;
    },
    farmerOf: (look, dyes) => farmerOf({ bodies, shapes: rare.shapes() }, look, dyes),
    wearable: (look) => (rare.isReadyFor(look) ? look : plainLook(look)),
    slug: animated(slug),
    crow: animated(crow),
    beetle: animated(beetle),
    ironback: animated(ironback),
    spitter: animated(spitter),
    magpie: animated(magpie),
    mole: dressed(animated(mole)),
    harvester: animated(harvester),
  };
}
