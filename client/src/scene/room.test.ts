import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from "three";
import { expect, test } from "vitest";
import { roomFor } from "./room";

const at = (x: number) => new Matrix4().setPosition(x, 0, 0);

test("a pool with room left stays as it is", () => {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 4);
  const before = mesh.instanceMatrix;

  roomFor(mesh, 3);

  expect(mesh.instanceMatrix).toBe(before);
});

test("a full pool doubles until the next one fits, and keeps where and in what color everything in it was", () => {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 4);
  mesh.setMatrixAt(3, at(7));
  mesh.setColorAt(3, new Color(0.5, 0.25, 1));
  const [matrix, color] = [new Matrix4(), new Color()];

  roomFor(mesh, 4);
  roomFor(mesh, 20);
  mesh.setMatrixAt(20, at(9));
  mesh.getMatrixAt(3, matrix);
  mesh.getColorAt(3, color);

  expect([mesh.instanceMatrix.count, mesh.instanceColor?.count]).toEqual([32, 32]);
  expect([new Vector3().setFromMatrixPosition(matrix).x, color.toArray()]).toEqual([7, [0.5, 0.25, 1]]);
  expect(mesh.instanceMatrix.usage).toBe(new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 1).instanceMatrix.usage);
});
