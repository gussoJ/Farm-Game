import { slugWave } from "../../../shared/phases";
import type { View } from "../../../shared/snapshot";
import { distance, type Player, type Point } from "../../../shared/state";
import { DAWN_AFTER_LAST, NIGHT_SECONDS, NIGHT_SPAWN_SECONDS, WAVE_GAP_SECONDS } from "../../../shared/tuning";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import type { Pointer } from "./partnerArrow";
import { createPointers } from "./pointers";

/** With more enemies than this, there is always one to find without help. */
const FEW = 3;
/** Closer than this to the partner, and the partner sees it. In meters. */
const PARTNER_SEES = 6;

export interface NightNews {
  readonly kind: "left" | "leaving" | "dawn";
  readonly text: string;
}

const count = (many: number, name: string): string => `${many} ${name}${many === 1 ? "" : "s"}`;

/** When the last wave of a night has come, in seconds left. The server never says, but the rules do. */
function lastArrival(view: View): number {
  return NIGHT_SECONDS - NIGHT_SPAWN_SECONDS - (slugWave(view) - 1) * WAVE_GAP_SECONDS;
}

/** How the night is ending. Null while more are on their way. */
export function nightNews(view: View): NightNews | null {
  const { phase, secondsLeft, slugs, crows } = view;
  if (phase !== "night") return null;
  const enemies = [...slugs, ...crows];
  if (enemies.length === 0) return secondsLeft <= DAWN_AFTER_LAST ? { kind: "dawn", text: "All clear. Dawn is near" } : null;
  if (secondsLeft > lastArrival(view)) return null;
  if (enemies.every(({ full }) => full)) return { kind: "leaving", text: enemies.length === 1 ? "The last one is leaving" : "The last ones are leaving" };
  const kinds = [...(slugs.length > 0 ? [count(slugs.length, "slug")] : []), ...(crows.length > 0 ? [count(crows.length, "crow")] : [])];
  return { kind: "left", text: `${kinds.join(" and ")} left` };
}

export interface Lost extends Point {
  readonly id: number;
  readonly enemy: "slug" | "crow";
}

/** The last few enemies, as far as the partner does not see them. Whoever has eaten leaves by itself and is not worth a walk. */
export function lastEnemies(view: View, partner: Point | undefined): readonly Lost[] {
  if (nightNews(view)?.kind !== "left") return [];
  const enemies = [...view.slugs.map((slug) => ({ ...slug, enemy: "slug" as const })), ...view.crows.map((crow) => ({ ...crow, enemy: "crow" as const }))];
  const hungry = enemies.filter(({ full }) => !full);
  if (hungry.length > FEW) return [];
  return hungry.filter((enemy) => !partner || distance(enemy, partner) > PARTNER_SEES).map(({ id, enemy, x, z }) => ({ id, enemy, x, z }));
}

/** A line under the clock, and arrows to enemies nobody can see, so no night ends in a search. */
export function createNight() {
  const sign = element("#night-note", HTMLElement);
  const said = element("#night-said", HTMLElement);
  const arrows = createPointers("#enemy-arrow", FEW);
  // Said once per kind, because counting down every kill would talk over the fight.
  const say = onChange<string>((kind) => {
    setText(said, kind === "none" ? "" : sign.textContent);
  });
  return (view: View, self: Player, partner: Player | undefined, pointAt: (spot: Point) => Pointer | null): void => {
    const news = nightNews(view);
    sign.classList.toggle("shown", news !== null);
    if (news) setText(sign, news.text);
    say(news?.kind ?? "none");
    const lost = self.hp > 0 ? lastEnemies(view, partner) : [];
    arrows(lost.flatMap(({ enemy, ...spot }) => {
      const pointer = pointAt(spot);
      return pointer ? [{ pointer, icon: enemy }] : [];
    }));
  };
}
