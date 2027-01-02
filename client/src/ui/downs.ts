// Says what got a player who is down, to them and to the partner who has to come.
import type { View } from "../../../shared/snapshot";
import type { GameEvent, Player, Slot } from "../../../shared/state";
import { type EnemyKind, sightedEnemies } from "./lessons";

const NAMES: Readonly<Record<EnemyKind, string>> = {
  slug: "A slug",
  crow: "A crow",
  beetle: "A beetle",
  spitter: "A spitter",
  ironback: "Old Ironback",
  queen: "The Magpie Queen",
  mole: "A mole",
  harvester: "A harvester",
  loaded: "The gold sack",
  bloated: "A bloated slug",
};

/** What a player who is down reads. `who` is null when nothing is known of what got them, and `isLast` when nobody is up to help. */
export const downWords = (who: string | null, isLast = false): string => `${who ? `${who} got you` : "You are down"}${isLast ? "" : ". Your partner can help you up"}`;

export interface Downs {
  readonly react: (event: GameEvent, view: View) => void;
  readonly toSelf: (self: Pick<Player, "slot">, isLast?: boolean) => string;
  readonly toPartner: (partner: Pick<Player, "slot" | "name">, isLast?: boolean) => string;
}

/** Remembers what hurt each player last. */
export function createDowns(): Downs {
  const culprits = new Map<Slot, string>();
  /** The dead, because a glob can land after its spitter is gone. */
  const dead = new Map<number, EnemyKind>();
  return {
    react(event, view) {
      if (event.type === "killed") dead.set(event.id, event.enemy);
      if (event.type === "popped") dead.set(event.id, "bloated");
      if (event.type !== "hurt") return;
      const kind = sightedEnemies(view).find(({ id }) => id === event.by)?.enemy ?? dead.get(event.by);
      if (kind) culprits.set(event.slot, NAMES[kind]);
      else culprits.delete(event.slot);
    },
    toSelf: ({ slot }, isLast) => downWords(culprits.get(slot) ?? null, isLast),
    toPartner({ slot, name }, isLast = false) {
      const who = culprits.get(slot);
      return `${who ? `${who} got ${name}` : `${name} is down`}${isLast ? "" : "! Go and help"}`;
    },
  };
}
