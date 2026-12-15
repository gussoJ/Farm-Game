import { routePartykitRequest } from "partyserver";
import { isFarmCode } from "../../shared/protocol";
import type { Env } from "./farm";

// Cloudflare knows this class as "Farm". Renaming it there would need a migration.
export { FarmServer as Farm } from "./farm";

const notFound = () => new Response("Not found", { status: 404 });

export default {
  async fetch(request, env) {
    const response = await routePartykitRequest<Env>(request, env, {
      // Runs before a Durable Object is created. PartyServer lets `_pk` pick the connection id,
      // and two connections sharing one id would corrupt the farm.
      onBeforeConnect: (connecting, farm) => {
        const picksId = new URL(connecting.url).searchParams.has("_pk");
        return isFarmCode(farm.name) && !picksId ? undefined : notFound();
      },
      onBeforeRequest: notFound,
    });
    return response ?? notFound();
  },
} satisfies ExportedHandler<Env>;
