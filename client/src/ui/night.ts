import type { View } from "../../../shared/snapshot";
import { distance, nearest, type Player, type Point } from "../../../shared/state";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import type { Pointer } from "./partnerArrow";
import { createPointers } from "./pointers";

/** With more enemies than this, there is always one to find without help. */
const FEW = 3;
/** Closer than this to the partner, and the partner sees it. In meters. */
const PARTNER_SEES = 6;

export interface NightNews {
  readonly kind: "lull" | "left" | "leaving" | "dawn";
  readonly text: string;
}

const count = (many: number, name: string): string => `${many} ${name}${many === 1 ? "" : "s"}`;

/** Where the night stands, when that cannot be seen on the farm: a lull between two waves, or how it is ending. */
export function nightNews(view: View): NightNews | null {
  const { phase, slugs, crows, slugsToCome, crowsToCome } = view;
  if (phase !== "night") return null;
  const enemies = [...slugs, ...crows];
  const isClear = enemies.every(({ full }) => full);
  if (slugsToCome + crowsToCome > 0) return isClear ? { kind: "lull", text: "Quiet for now. More are coming" } : null;
  if (enemies.length === 0) return { kind: "dawn", text: "All clear. Dawn is near" };
  if (isClear) return { kind: "leaving", text: enemies.length === 1 ? "The last one is leaving" : "The last ones are leaving" };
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

/** The closest crow that `isInView` does not see. One eats a crop within seconds, so it is worth an arrow even if the partner is near it. */
function closestCrow(view: View, self: Point, isInView: (spot: Point) => boolean): readonly Lost[] {
  const crow = nearest(self, view.crows.filter((each) => !each.full && each.act !== "flee" && !isInView(each)));
  return crow ? [{ id: crow.id, enemy: "crow", x: crow.x, z: crow.z }] : [];
}

/** Every enemy worth an arrow right now. */
export function toPointAt(view: View, self: Point, partner: Point | undefined, isInView: (spot: Point) => boolean): readonly Lost[] {
  const last = lastEnemies(view, partner).filter((each) => !isInView(each));
  return [...last, ...closestCrow(view, self, isInView).filter(({ id }) => last.every((each) => each.id !== id))];
}

/** A line under the clock, and arrows to enemies that cannot be seen, so nothing is eaten unnoticed and no night ends in a search. */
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
    // A lull comes after every wave, so it is not worth interrupting anyone for.
    say(news && news.kind !== "lull" ? news.kind : "none");
    const marked = view.phase === "night" && self.hp > 0 ? toPointAt(view, self, partner, (spot) => pointAt(spot) === null) : [];
    arrows(marked.flatMap(({ enemy, ...spot }) => {
      const pointer = pointAt(spot);
      return pointer ? [{ pointer, icon: enemy }] : [];
    }));
  };
}
