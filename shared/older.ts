import { isDrop } from "./rare";
import type { Find, GameEvent } from "./state";

/** The events of phase 16. A client from before it looks up a sound by an event's name, throws on one it does not know, and loses the rest of that message. */
const NEW_EVENTS: ReadonlySet<GameEvent["type"]> = new Set<GameEvent["type"]>(["swung", "rareDropped", "rareFound"]);

/**
 * A snapshot, or the view of a welcome, as a client that joined without saying it knows phase 16 can take it: without that phase's
 * events, and without what pests dropped, which it would draw as a seedling. The same object when it holds nothing of the kind.
 */
export function forOlder<T extends { readonly events?: readonly GameEvent[]; readonly finds?: readonly Find[] }>(told: T): T {
  const events = told.events?.filter(({ type }) => !NEW_EVENTS.has(type));
  const finds = told.finds?.filter((find) => !isDrop(find));
  if (events?.length === told.events?.length && finds?.length === told.finds?.length) return told;
  return { ...told, ...(events && { events }), ...(finds && { finds }) };
}
