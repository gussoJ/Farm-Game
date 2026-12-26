import { Bone, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, MeshBasicMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute } from "three";
import { expect, test } from "vitest";
import { ALL_ENTRANCES } from "../../../shared/world";
import type { Models } from "../art/models";
import { createOmens } from "./omens";

/** A crow of one triangle on one bone. */
function aCrow(): Models["crow"] {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(new Array<number>(12).fill(0), 4));
  geometry.setAttribute("skinWeight", new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const bone = new Bone();
  const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial());
  mesh.add(bone);
  mesh.bind(new Skeleton([bone]));
  return { root: new Group().add(mesh), clips: [] };
}

const birdsOf = (group: Group): InstancedMesh => {
  const [birds] = group.children;
  if (!(birds instanceof InstancedMesh)) throw new Error("expected the birds");
  return birds as InstancedMesh;
};

test("no bird is drawn while none flies, and only the flock of a way warned of while it flies off", () => {
  const omens = createOmens({ crow: aCrow() } as unknown as Models, new Float32Array(ALL_ENTRANCES.length));
  const birds = birdsOf(omens.group);
  const [way] = ALL_ENTRANCES;
  if (!way) throw new Error("expected a way in");

  omens.update("night", 0.1);
  expect(birds.count).toBe(0);

  omens.react({ type: "waveComing", wave: 1, from: [way.id], seconds: 10 });
  omens.update("night", 0.5);
  const flying = birds.count;

  for (let second = 0; second < 6; second += 1) omens.update("night", 1);
  expect(flying).toBeGreaterThan(0);
  expect(flying).toBeLessThanOrEqual(birds.instanceMatrix.count / ALL_ENTRANCES.length);
  expect(birds.count).toBe(0);
});
