import { routePartykitRequest } from "partyserver";
import { isFarmCode } from "../../shared/protocol";
import type { Env } from "./farm";

export { Farm } from "./farm";

const notFound = () => new Response("Not found", { status: 404 });

export default {
  async fetch(request, env) {
    const response = await routePartykitRequest<Env>(request, env, {
      // Reject bad codes here, before they create a Durable Object.
      onBeforeConnect: (_request, farm) => (isFarmCode(farm.name) ? undefined : notFound()),
      onBeforeRequest: notFound,
    });
    return response ?? notFound();
  },
} satisfies ExportedHandler<Env>;
