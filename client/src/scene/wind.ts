import { BufferGeometry, Group, Mesh, type MeshToonMaterial } from "three";
import { toonMaterial } from "../art/toon";

/** Where the windmill's blades turn, in its own model: their middle, and the thin slice of space they take up. */
const HUB = { x: 0, y: 8.94 } as const;
const SLICE = { front: 0.57, back: 0.84, reach: 2.6 } as const;
const BLADE_SPEED = 0.7;
/** How far grass leans for each meter it is tall, in meters. */
const LEAN = 0.16;

/** Time in seconds, shared with every material the wind moves. */
const wind = { value: 0 };

/** Splits a model in two along triangles. Both parts share the same points, so this costs almost no memory. */
export function cutOut(
  geometry: BufferGeometry,
  isInside: (x: number, y: number, z: number) => boolean,
): readonly [inside: BufferGeometry, outside: BufferGeometry] {
  const position = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const corner = (at: number) => (index ? index.getX(at) : at);
  const inside: number[] = [];
  const outside: number[] = [];
  for (let at = 0; at < (index ?? position).count; at += 3) {
    const corners = [corner(at), corner(at + 1), corner(at + 2)];
    const fits = corners.every((each) => isInside(position.getX(each), position.getY(each), position.getZ(each)));
    (fits ? inside : outside).push(...corners);
  }
  const part = (corners: number[]) => {
    const piece = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) piece.setAttribute(name, attribute);
    return piece.setIndex(corners);
  };
  return [part(inside), part(outside)];
}

/** The model is one piece, so the blades are cut out of it and hung on their own axle. */
export function createWindmill(model: BufferGeometry) {
  const [blades, tower] = cutOut(
    model,
    (x, y, z) => z > SLICE.front && z < SLICE.back && Math.hypot(x - HUB.x, y - HUB.y) < SLICE.reach,
  );
  const material = toonMaterial();
  const axle = new Group();
  axle.position.set(HUB.x, HUB.y, 0);
  const wheel = new Mesh(blades, material);
  wheel.position.set(-HUB.x, -HUB.y, 0);
  axle.add(wheel);
  const root = new Group();
  root.add(new Mesh(tower, material), axle);
  return {
    root,
    turn(seconds: number): void {
      axle.rotation.z -= BLADE_SPEED * seconds;
    },
  };
}

/** Lets instanced plants lean in slow waves that cross the farm. All the work is on the graphics card. */
export function swaying(material: MeshToonMaterial): MeshToonMaterial {
  material.onBeforeCompile = (shader) => {
    shader.uniforms["wind"] = wind;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float wind;").replace(
      "#include <begin_vertex>",
      /* glsl */ `#include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float gust = sin(wind * 1.5 + root.x * 0.55 + root.z * 0.3) + 0.4 * sin(wind * 3.7 + root.x * 1.9 - root.z);
      // Turned back into the plant's own directions, so the whole lawn leans the same way.
      transformed += vec3(instanceMatrix[0].x, instanceMatrix[1].x, instanceMatrix[2].x) * gust * max(0.0, position.y) * ${LEAN.toFixed(3)};`,
    );
  };
  return material;
}

export function blow(seconds: number): void {
  wind.value += seconds;
}
