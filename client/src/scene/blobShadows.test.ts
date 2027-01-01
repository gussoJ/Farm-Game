import { expect, test } from "vitest";
import { createBlobShadows } from "./blobShadows";

test("every shell in the air has its shadow, however many turrets lobbed one", () => {
  const shadows = createBlobShadows();

  shadows.clear();
  for (let shell = 0; shell < 200; shell += 1) shadows.put({ x: shell, z: 0 }, 0.5);

  expect(shadows.mesh.count).toBe(200);
});
