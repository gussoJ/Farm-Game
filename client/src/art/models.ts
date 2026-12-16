import { type AnimationClip, type BufferGeometry, Mesh, type Object3D, SkinnedMesh } from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { paint } from "./toon";
import { propColor } from "./palette";
import { STAND_INS } from "../scene/standIns";

export interface AnimatedModel {
  readonly root: Object3D;
  readonly clips: readonly AnimationClip[];
}

export interface Models {
  /** A single painted geometry per prop, ready for instancing. */
  readonly prop: (name: string) => BufferGeometry;
  readonly farmer: AnimatedModel;
  readonly slug: AnimatedModel;
  readonly crow: AnimatedModel;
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

const animated = ({ scene, animations }: GLTF): AnimatedModel => ({ root: scene, clips: animations });

/** Loads every model the farm needs. About 3 MB in total. */
export async function loadModels(folder = "/assets/models/"): Promise<Models> {
  const loader = new GLTFLoader().setPath(folder);
  const [farmer, slug, crow, ...props] = await Promise.all(
    ["farmer.glb", "slug.glb", "crow.glb", "props.glb", "kitchen.glb", "tools.glb"].map((file) => loader.loadAsync(file)),
  );
  if (!farmer || !slug || !crow) throw new Error("A model file is missing");

  const painted = new Map(
    props
      .flatMap(({ scene }) => scene.children)
      .map((group) => {
        const parts = meshesIn(group).map((mesh) => paint(mesh.geometry, propColor(group.name, materialName(mesh))));
        return [group.name, merge(parts)];
      }),
  );
  return {
    prop: (name) => {
      const geometry = painted.get(name) ?? STAND_INS[name]?.();
      if (!geometry) throw new Error(`No model called ${name}`);
      return geometry;
    },
    farmer: animated(farmer),
    slug: animated(slug),
    crow: animated(crow),
  };
}
