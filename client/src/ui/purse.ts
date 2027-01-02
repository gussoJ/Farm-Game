import type { View } from "../../../shared/snapshot";
import type { CropCounts, CropId, Fine, Point } from "../../../shared/state";
import { coins, CROP_NAMES } from "../names";
import { CROP_IDS } from "../recipe";
import { icon, iconOf, play, prefersCalm } from "./draw";
import { showsCrops, showsStore } from "./showing";
import { element, setText } from "./elements";

/** How quickly the number catches up. Higher is faster. */
const COUNT_RATE = 6;
const COINS = 7;
const COIN_MS = 700;
const COIN_GAP_MS = 60;

/** One frame of the number catching up with the real amount. */
export function countToward(shown: number, amount: number, seconds: number): number {
  const next = shown + (amount - shown) * (1 - Math.exp(-COUNT_RATE * seconds));
  return Math.abs(amount - next) < 0.5 ? amount : next;
}

/** What a store says to a screen reader: "5 carrots, 2 good, 1 golden". */
export function fineLabel(crop: CropId, count: number, { good, golden }: Fine): string {
  return [`${count} ${CROP_NAMES[crop][count === 1 ? "one" : "many"]}`, good > 0 && `${good} good`, golden > 0 && `${golden} golden`].filter(Boolean).join(", ");
}

/** A store's hover card, one line: "Tomatoes in store: 2 good, 1 golden". What fine crops are worth is a morning's tip. */
export function storeCard(crop: CropId, { good, golden }: Fine): string {
  const name = CROP_NAMES[crop].many;
  const store = `${name[0]?.toUpperCase() ?? ""}${name.slice(1)} in store`;
  return good + golden > 0 ? `${store}: ${good} good, ${golden} golden` : `${store}, for cooking and crafting`;
}

/** What the golden seeds in the purse are, and what for: "Golden seeds: 2 carrot, 1 pumpkin. They ripen golden on any soil". */
export const goldenSeedCard = (counts: CropCounts): string =>
  `Golden seeds: ${CROP_IDS.filter((crop) => counts[crop] > 0).map((crop) => `${counts[crop]} ${CROP_NAMES[crop].one}`).join(", ")}. They ripen golden on any soil`;

/** The money, and the crops in store. Both belong to the farm, not to one player. */
export function createPurse() {
  const hud = element("#hud", HTMLElement);
  const coin = element("#purse .coin", HTMLImageElement);
  const money = element("#money", HTMLElement);
  const gain = element("#gain", HTMLElement);
  const stores = CROP_IDS.map((crop) => {
    const item = document.createElement("li");
    const count = document.createElement("span");
    const good = Object.assign(document.createElement("span"), { className: "good" });
    const golden = Object.assign(document.createElement("span"), { className: "golden" });
    item.append(icon(crop, CROP_NAMES[crop].many), count, good, golden);
    element("#stores", HTMLElement).append(item);
    return { crop, item, count, good, golden };
  });
  const storeList = element("#stores", HTMLElement);
  const seeds = element("#golden-seeds", HTMLElement);
  const seedPicture = element("#golden-seeds img", HTMLImageElement);
  const seedCount = element("#golden-seeds span", HTMLElement);
  let amount: number | null = null;
  let shown = 0;
  let crops = "";
  let changedAt = -Infinity;

  function earn(extra: number): void {
    setText(gain, `+${extra}`);
    play(gain, [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0, transform: "translateY(-16px)" }], 1600);
    play(coin, [{ transform: "none" }, { transform: "scale(1.25) rotate(-12deg)", offset: 0.3 }, { transform: "none" }], 400);
  }

  return {
    /** `at` is where the player stands. */
    update(view: View, seconds: number, at: Point): void {
      const now = performance.now();
      const counts = JSON.stringify([view.crops, view.fine, view.goldenSeeds]);
      if (crops && counts !== crops) changedAt = now;
      crops = counts;
      storeList.hidden = !showsCrops({ phase: view.phase, at, sinceChange: (now - changedAt) / 1000, land: view.land });
      if (amount === null) shown = view.money;
      else if (view.money > amount) earn(view.money - amount);
      amount = view.money;
      shown = prefersCalm() ? amount : countToward(shown, amount, seconds);
      setText(money, coins(Math.round(shown)));
      for (const { crop, item, count, good, golden } of stores) {
        const fine = view.fine[crop];
        if (item.hidden === showsStore(view, crop)) item.hidden = !item.hidden;
        setText(count, String(view.crops[crop]));
        // How many of them are good or golden, as a small star and a gold star after the count.
        setText(good, fine.good > 0 ? String(fine.good) : "");
        setText(golden, fine.golden > 0 ? String(fine.golden) : "");
        item.setAttribute("aria-label", fineLabel(crop, view.crops[crop], fine));
        item.dataset["card"] = storeCard(crop, fine);
        item.classList.toggle("none", view.crops[crop] === 0);
      }
      const golden = CROP_IDS.filter((crop) => view.goldenSeeds[crop] > 0);
      const [first] = golden;
      seeds.hidden = storeList.hidden || first === undefined;
      if (first === undefined) return;
      const words = goldenSeedCard(view.goldenSeeds);
      if (seeds.dataset["card"] !== words) Object.assign(seedPicture, { src: iconOf(`seeds-${first}`), alt: words });
      seeds.dataset["card"] = words;
      setText(seedCount, String(golden.reduce((sum, crop) => sum + view.goldenSeeds[crop], 0)));
    },

    /** Coins fly from the news into the purse. */
    shower(from: HTMLElement): void {
      if (prefersCalm()) return;
      const start = from.getBoundingClientRect();
      const end = coin.getBoundingClientRect();
      for (let index = 0; index < COINS; index += 1) {
        const left = start.left + (start.width * (index + 0.5)) / COINS;
        const flying = icon("coin");
        flying.className = "flying-coin";
        flying.style.left = `${left}px`;
        flying.style.top = `${start.bottom}px`;
        hud.append(flying);
        const frames = [
          { opacity: 0, transform: "scale(0.6)" },
          { opacity: 1, transform: "translateY(28px) scale(1)", offset: 0.35 },
          { opacity: 1, transform: `translate(${end.left - left}px, ${end.top - start.bottom}px) scale(0.8)` },
        ];
        play(flying, frames, COIN_MS, index * COIN_GAP_MS)?.addEventListener("finish", () => {
          flying.remove();
        });
      }
    },
  };
}
