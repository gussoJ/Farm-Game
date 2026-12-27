// One tip each morning, among the cream notices under the shop: from what happened yesterday first, else the next one not yet seen. Never two.
import { hasLikedNeighbor } from "../../../shared/soil";
import type { View } from "../../../shared/snapshot";
import { payOf } from "../../../shared/stars";
import type { GameEvent, Slot } from "../../../shared/state";
import { type Happening, type Tip, TIPS } from "../tips";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import { type TipMemory, tipMemory } from "./tipMemory";

/** What an event says happened, for tomorrow's tip. Only this player's own ammunition: a tip never blames the partner. */
export function happenedIn(event: GameEvent, self: Slot): Happening | null {
  if (event.type === "broken") return "wallBroken";
  return event.type === "empty" && event.slot === self ? "noAmmo" : null;
}

/** Everything worth a tip this morning: what the field and the night's tally show, and what was noted as it happened. */
export function happenedYesterday({ tiles, book }: Pick<View, "tiles" | "book">, noted: ReadonlySet<Happening>): ReadonlySet<Happening> {
  const crops = tiles.flatMap((tile, index) => (tile.crop ? [{ tile, index }] : []));
  const seen: readonly (Happening | false)[] = [
    crops.some(({ tile }) => tile.dry) && "dry",
    crops.some(({ tile }) => tile.last === tile.crop) && "sameCrop",
    crops.some(({ index }) => !hasLikedNeighbor(tiles, index)) && "alone",
    (book.lastNight?.downs ?? 0) > 0 && "down",
    book.lastNight !== null && !payOf(book.lastNight).find && "fewStars",
  ];
  return new Set([...seen.filter((each) => each !== false), ...noted]);
}

/** The first tip not yet seen that yesterday gave a reason for, else the first not yet seen. Null once all are seen. */
export function chooseTip(happened: ReadonlySet<Happening>, seen: readonly string[]): Tip | null {
  const open = TIPS.filter((tip) => !seen.includes(tip.id));
  return open.find((tip) => tip.after !== undefined && happened.has(tip.after)) ?? open[0] ?? null;
}

/** This morning's tip: chosen once a day and then kept, so the line does not change while it is read. Day 1 has its welcome. */
export function tipToday(day: number, happened: ReadonlySet<Happening>, memory: TipMemory): Tip | null {
  if (day === 1 || !memory.isOn()) return null;
  const shown = memory.today(day);
  if (shown !== null) return TIPS.find((tip) => tip.id === shown) ?? null;
  const tip = chooseTip(happened, memory.seen());
  if (tip) memory.show(tip.id, day);
  return tip;
}

/** The tip's line on the morning sign. */
export function createMorningTip(memory: TipMemory = tipMemory()) {
  const line = element("#morning-tip", HTMLElement);
  const picture = element("img", HTMLImageElement, line);
  const words = element(".words", HTMLElement, line);
  // shortcut: what was noted is lost if the page is loaded again before morning, keep it in the memory if that ever matters.
  let noted: ReadonlySet<Happening> = new Set();
  const draw = onChange<string>((id) => {
    const tip = TIPS.find((each) => each.id === id);
    line.hidden = !tip;
    if (!tip) return;
    picture.src = `/assets/icons/${tip.icon}`;
    setText(words, tip.text);
  });
  return {
    react(event: GameEvent, self: Slot): void {
      const happened = happenedIn(event, self);
      if (happened) noted = new Set([...noted, happened]);
    },
    /** Called while the morning sign is up. */
    update(view: View): void {
      const isNew = memory.today(view.day) === null;
      draw(tipToday(view.day, happenedYesterday(view, noted), memory)?.id ?? "");
      if (isNew) noted = new Set();
    },
  };
}
