import { isDrop } from "./rare";
import type { Find, GameEvent } from "./state";
import { soldFrom } from "./tech";

/**
 * The events later phases brought, each with the phase a client must know to be sent it. A client from before looks up a sound by an
 * event's name, throws on one it does not know, and loses the rest of that message.
 */
const SINCE: Readonly<Partial<Record<GameEvent["type"], number>>> = { swung: 16, rareDropped: 16, rareFound: 16, rattled: 17 };
/** The phase that brought what pests drop, and the one that brought the kinds of turret sold from a later round. */
const DROPS = 16;
const MAKES = 17;

/** Whether a client that knows the phases up to `knows` would break on this event. */
function isBeyond(event: GameEvent, knows: number): boolean {
  if ((SINCE[event.type] ?? 0) > knows) return true;
  // It prices what was bought from a table that has no such kind.
  return event.type === "boughtTech" && knows < MAKES && soldFrom(event.tech) > 1;
}

/**
 * A snapshot, or the view of a welcome, as a client can take it that said in joining it knows the phases up to `knows`; one from before
 * phase 16 says nothing. It goes without the events of later phases, and without what pests dropped, which a client from before phase 16
 * would draw as a seedling. The same object when it holds nothing of the kind.
 */
export function forOlder<T extends { readonly events?: readonly GameEvent[]; readonly finds?: readonly Find[] }>(told: T, knows = 0): T {
  const events = told.events?.filter((event) => !isBeyond(event, knows));
  const finds = knows >= DROPS ? told.finds : told.finds?.filter((find) => !isDrop(find));
  if (events?.length === told.events?.length && finds?.length === told.finds?.length) return told;
  return { ...told, ...(events && { events }), ...(finds && { finds }) };
}
