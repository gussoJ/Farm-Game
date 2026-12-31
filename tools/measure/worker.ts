// The table inside wrangler dev, which runs the server's own runtime. From the repository's folder:
//   npx wrangler dev --config tools/measure/wrangler.jsonc --port 8921
//   curl "localhost:8921/?turrets=80"
// Its clock counts everything the machine does meanwhile, so run it on a quiet one.
import { lineOf, rowFor } from "./night";

export default {
  fetch(request: Request): Response {
    const turrets = new URL(request.url).searchParams.get("turrets");
    if (turrets === null) return new Response("Ask with ?turrets=80\n", { status: 404 });
    return new Response(`${lineOf(rowFor(Number(turrets), () => performance.now()))}\n`);
  },
};
