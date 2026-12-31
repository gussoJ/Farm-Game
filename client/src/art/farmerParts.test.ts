import { readFileSync, statSync } from "node:fs";
import { AnimationMixer, Bone, type BufferGeometry, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { beforeAll, expect, test } from "vitest";
import { type Body, DEFAULT_LOOKS, type Look, LOOKS } from "../../../shared/looks";
import { type FarmerBody, faceNormals, farmerOf, piecesOf, readBody } from "./farmerParts";
import { farmerColor } from "./palette";

const FILES = ["farmer.glb", "farmwoman.glb"].map((name) => new URL(`../../public/assets/models/${name}`, import.meta.url));
/** PHASE16.md, section 8: what the farmer's file may weigh with both bodies, and the most triangles one farmer may have. Megabytes of a million bytes, as that plan counts today's 1.15 MB. */
const BUDGET = { bytes: 2.5e6, triangles: 8660 };
/** What the game plays, picked by name in scene/farmer.ts. */
const PLAYED = ["Idle", "Run", "Run_Back", "Idle_Gun_Pointing", "Roll", "Kick_Right", "Interact", "Gun_Shoot"];

let bodies: readonly FarmerBody[] = [];
beforeAll(async () => {
  bodies = await Promise.all(FILES.map(async (file) => readBody(await new GLTFLoader().parseAsync(new Uint8Array(readFileSync(file)).buffer, ""))));
});

const trianglesOf = (geometry: BufferGeometry): number => geometry.getAttribute("position").count / 3;
const bonesOf = ({ root }: FarmerBody): string[] => {
  const names: string[] = [];
  root.traverse((each) => each instanceof Bone && names.push(each.name));
  return names;
};

test("two triangles around the same corner are one face with one normal, and others each have their own", () => {
  // A square bent along its diagonal, and the same two triangles written so that they do not go around one corner.
  const places = Float32Array.from([0, 0, 0, 1, 0, 0, 1, 1, 0.4, 0, 1, 0]);

  const face = faceNormals([0, 1, 2, 0, 2, 3], places);
  const apart = faceNormals([0, 1, 2, 2, 3, 0], places);

  expect(face.slice(0, 3)).toEqual(face.slice(9, 12));
  expect(apart.slice(0, 3)).not.toEqual(apart.slice(9, 12));
  for (const normals of [face, apart]) expect(new Vector3().fromArray(normals).length()).toBeCloseTo(1, 5);
});

/** The rows cut from the packs. The rare ones have a file and tests of their own: rareParts.test.ts. */
const cutFor = ({ heads, tops, trousers }: Body) => Object.entries({ head: heads, top: tops, trousers }).map(([list, rows]) => [list, rows.filter(({ rare }) => !rare)] as const);

test("every row of every list is a part of its body's file, in colors the palette knows", () => {
  LOOKS.bodies.forEach((body, index) => {
    for (const [list, rows] of cutFor(body)) {
      for (const { id } of rows) {
        const pieces = bodies[index]?.pieces(`${list}-${id}`) ?? [];
        expect(pieces.length, `${list}-${id}`).toBeGreaterThan(0);
        for (const { color } of pieces) expect(farmerColor(color, DEFAULT_LOOKS[0]), `${color} of ${list}-${id}`).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

test("no look is heavier than the plan allows, and both bodies fit its budget", () => {
  const most = LOOKS.bodies.map((body, index) => {
    const heaviest = cutFor(body).map(([list, rows]) =>
      Math.max(...rows.map(({ id }) => (bodies[index]?.pieces(`${list}-${id}`) ?? []).reduce((sum, { geometry }) => sum + trianglesOf(geometry), 0))),
    );
    return heaviest.reduce((sum, each) => sum + each, 0);
  });

  for (const triangles of most) expect(triangles).toBeLessThanOrEqual(BUDGET.triangles);
  expect(FILES.reduce((sum, file) => sum + statSync(file).size, 0)).toBeLessThanOrEqual(BUDGET.bytes);
});

test("both bodies have the same bones and the same clips, as long as each other, so every rule and pose holds on both", () => {
  const [man, woman] = bodies;

  expect(woman && bonesOf(woman)).toEqual(man && bonesOf(man));
  expect(woman?.clips.map(({ name }) => name)).toEqual(man?.clips.map(({ name }) => name));
  for (const [index, clip] of (man?.clips ?? []).entries()) expect(woman?.clips[index]?.duration, clip.name).toBeCloseTo(clip.duration, 3);
  for (const name of PLAYED) expect(man?.clips.map((clip) => clip.name)).toContain(name);
});

test("a farmer is one mesh with everything it wears, whose points are wholly shared out among its bones", () => {
  const looks: readonly Look[] = [DEFAULT_LOOKS[0], [1, 7, 6, 5, 4, 3, 2, 1, 0]];
  for (const look of looks) {
    const body = bodies[look[0]];
    if (!body) throw new Error("A body is missing");

    const farmer = farmerOf({ bodies }, look);

    expect(trianglesOf(farmer.body.geometry)).toBe(piecesOf(body, look).reduce((sum, { geometry }) => sum + trianglesOf(geometry), 0));
    const { skinWeight, skinIndex } = farmer.body.geometry.attributes;
    for (let point = 0; point < (skinWeight?.count ?? 0); point += 1) {
      expect([0, 1, 2, 3].reduce((sum, slot) => sum + (skinWeight?.getComponent(point, slot) ?? 0), 0)).toBeCloseTo(1, 5);
      expect(Math.max(...[0, 1, 2, 3].map((slot) => skinIndex?.getComponent(point, slot) ?? 99))).toBeLessThan(farmer.body.skeleton.bones.length);
    }
  }
});

test("a new farmer has bones of its own, so two can wear one look and move apart", () => {
  const [one, other] = [farmerOf({ bodies }, DEFAULT_LOOKS[0]), farmerOf({ bodies }, DEFAULT_LOOKS[0])];
  const run = one.clips.find(({ name }) => name === "Run");
  if (!run) throw new Error("No clip called Run");
  const mixer = new AnimationMixer(one.root);
  mixer.clipAction(run).play();
  mixer.update(0.2);

  const foot = (farmer: typeof one) => farmer.root.getObjectByName("FootL")?.position.toArray();
  expect(foot(one)).not.toEqual(foot(other));
});

test("a row the files do not have is an error that names it", () => {
  expect(() => bodies[0]?.pieces("head-balloon")).toThrow("head-balloon");
});
