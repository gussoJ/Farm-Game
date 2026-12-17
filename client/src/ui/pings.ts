import type { View } from "../../../shared/snapshot";
import type { GameEvent, PingKind, Point, Slot } from "../../../shared/state";
import { PLAYER_SLOTS } from "../../../shared/tuning";
import { element, setText } from "./elements";
import type { Pixel } from "../scene/stage";
import { type Covered, pointTo } from "./partnerArrow";
import { createPointers } from "./pointers";

/** How long a ping stays up, in milliseconds. */
export const SHOWN_MS = 5000;
/** Half as wide as the longest marker, so it stays clear of the signs. In rem, because its words follow the browser's text size. */
const ROOM_REM = 4.5;

type Pinged = Extract<GameEvent, { type: "pinged" }>;

export interface Ping extends Point {
  readonly slot: Slot;
  readonly kind: PingKind;
  readonly id: number | null;
  readonly text: string;
  readonly danger: boolean;
  readonly until: number;
}

const WORDS: Readonly<Record<PingKind, string>> = {
  enemy: "Help!",
  // Only a downed partner can be pointed at, so this is said to someone who is waiting for help.
  partner: "On my way!",
  stove: "Stove!",
  crate: "Crate!",
  crop: "This plant!",
  place: "Over here",
};

/** Whatever a downed player points at, they mean the same thing. */
export function pingWords(kind: PingKind, isDown: boolean): string {
  return isDown ? WORDS.enemy : WORDS[kind];
}

/** Adds a ping. Each player has one at a time, so the latest is always the one that counts. */
export function addPing(pings: readonly Ping[], { slot, kind, id, x, z }: Pinged, { players }: View, now: number): readonly Ping[] {
  const isDown = players.find((each) => each.slot === slot)?.hp === 0;
  const ping = { slot, kind, id, x, z, text: pingWords(kind, isDown), danger: isDown || kind === "enemy", until: now + SHOWN_MS };
  return [...pings.filter((each) => each.slot !== slot), ping];
}

/** Drops pings that are over, and moves the rest along with the enemy they point at. Stays at the last place of one that is gone. */
export function followPings(pings: readonly Ping[], { slugs, crows }: View, now: number): readonly Ping[] {
  return pings
    .filter(({ until }) => until > now)
    .map((ping) => {
      const enemy = ping.kind === "enemy" ? [...slugs, ...crows].find(({ id }) => id === ping.id) : undefined;
      return enemy ? { ...ping, x: enemy.x, z: enemy.z } : ping;
    });
}

/** Markers at the edge of the screen for pings that are out of view. One in view is marked out on the farm itself. */
export function createPings() {
  const said = element("#ping-said", HTMLElement);
  const draw = createPointers("#ping", PLAYER_SLOTS.length);
  const room = ROOM_REM * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  let pings: readonly Ping[] = [];
  return {
    add(event: Pinged, view: View, self: Slot): void {
      pings = addPing(pings, event, view, performance.now());
      const name = view.players.find(({ slot }) => slot === event.slot)?.name ?? "Your partner";
      const ping = pings.at(-1);
      if (!ping || event.slot === self) return;
      // Emptied first, or the same call twice in a row would be read only once.
      setText(said, "");
      requestAnimationFrame(() => {
        setText(said, `${name}: ${ping.text}`);
      });
    },
    /** Returns whose marker is up, because it points to about the same place as the arrow to that player. */
    update(view: View, screenAt: (spot: Point) => Pixel, signs: readonly Covered[]): readonly Slot[] {
      if (pings.length > 0) pings = followPings(pings, view, performance.now());
      const shown = pings.flatMap((ping) => {
        const pointer = view.phase === "morning" ? null : pointTo(screenAt(ping), window.innerWidth, window.innerHeight, signs, room);
        return pointer ? [{ ...ping, pointer }] : [];
      });
      draw(shown);
      return shown.map(({ slot }) => slot);
    },
  };
}
