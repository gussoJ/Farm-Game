import { isDrop } from "./rare";
import type { EnemyKind, Find, GameEvent, NightKind } from "./state";
import { soldFrom } from "./tech";

/**
 * The events later phases brought, each with the phase a client must know to be sent it. A client from before looks up a sound by an
 * event's name, throws on one it does not know, and loses the rest of that message.
 */
const SINCE: Readonly<Partial<Record<GameEvent["type"], number>>> = { swung: 16, rareDropped: 16, rareFound: 16, rattled: 17, surfaced: 18, gnawed: 18, burrowed: 18, goldenSeed: 18, sackBurst: 18, pocketed: 18, tossed: 18, bloating: 18, popped: 18 };
/** The phase that brought what pests drop, and the one that brought the kinds of turret sold from a later round. */
const DROPS = 16;
const MAKES = 17;
/** The release of phase 8, which brought two kinds of pest and one of night. */
const PESTS = 18;
const NEW_PESTS: readonly EnemyKind[] = ["mole", "harvester"];
/** What a client that cannot name a dig night is told tonight is: slugs from one side, after the crops. */
const INSTEAD_OF_DIG: NightKind = "swarm";

/** Whether a client that knows the phases up to `knows` would break on this event. */
function isBeyond(event: GameEvent, knows: number): boolean {
  if ((SINCE[event.type] ?? 0) > knows) return true;
  if (knows < PESTS && (("enemy" in event && NEW_PESTS.includes(event.enemy)) || (event.type === "nightKind" && event.kind === "dig"))) return true;
  // It prices what was bought from a table that has no such kind.
  return event.type === "boughtTech" && knows < MAKES && soldFrom(event.tech) > 1;
}

interface Planned {
  readonly night?: { readonly kind: NightKind } | null;
}

/** What is told of tonight, a dig night under a name the client has. The same object for any other night. */
const renamed = <T extends Planned>(told: T): T => (told.night?.kind === "dig" ? { ...told, night: { ...told.night, kind: INSTEAD_OF_DIG } } : told);

function withOldNight<T extends Planned & { readonly header?: Planned }>(told: T): T {
  const view = renamed(told);
  const header = view.header && renamed(view.header);
  return header === view.header ? view : { ...view, header };
}

/**
 * A snapshot, or the view of a welcome, as a client can take it that said in joining it knows the phases up to `knows`; one from before
 * phase 16 says nothing. It goes without the events of later phases, and without what pests dropped, which a client from before phase 16
 * would draw as a seedling. A dig night has another name for one from before phase 8. The same object when it holds nothing of the kind.
 */
export function forOlder<T extends { readonly events?: readonly GameEvent[]; readonly finds?: readonly Find[]; readonly header?: Planned } & Planned>(all: T, knows = 0): T {
  const told = knows >= PESTS ? all : withOldNight(all);
  const events = told.events?.filter((event) => !isBeyond(event, knows));
  const finds = knows >= DROPS ? told.finds : told.finds?.filter((find) => !isDrop(find));
  if (events?.length === told.events?.length && finds?.length === told.finds?.length) return told;
  return { ...told, ...(events && { events }), ...(finds && { finds }) };
}
