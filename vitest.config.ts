import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["{shared,server,client}/**/*.test.ts", "e2e/play/**/*.test.ts"],
    // Tests that simulate whole nights are slow on a busy machine, which is not a failure.
    testTimeout: 30_000,
  },
});
