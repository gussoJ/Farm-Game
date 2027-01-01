// The table in node. From the repository's folder:
//   npx vite build --ssr tools/measure/node.ts --outDir tools/measure/dist --logLevel warn && node tools/measure/dist/node.js
// Turrets can be named after it (20 40 80 if none are).
import { lineOf, rowFor, TURRETS } from "./night";

declare const process: { readonly argv: readonly string[]; threadCpuUsage(): { readonly user: number; readonly system: number } };

/** Milliseconds this thread has worked, so that other programs on a busy machine do not count. */
function worked(): number {
  const { user, system } = process.threadCpuUsage();
  return (user + system) / 1000;
}

const asked = process.argv.slice(2).map(Number);
console.log("Milliseconds are of this thread's own work.");
for (const turrets of asked.length > 0 ? asked : TURRETS) console.log(lineOf(rowFor(turrets, worked)));
