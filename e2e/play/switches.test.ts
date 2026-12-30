import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("no switch for local testing, such as those the play script gives its server, is in what the live game is deployed with", () => {
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { readonly scripts: Readonly<Record<string, string>> };
  const deployed = [readFileSync("server/wrangler.jsonc", "utf8"), ...Object.keys(scripts).flatMap((name) => (name.startsWith("deploy") ? [scripts[name]] : []))];

  expect(deployed).toHaveLength(3);
  for (const text of deployed) expect(text).not.toMatch(/DEV_|--var/);
});
