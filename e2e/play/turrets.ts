// What the player does with turrets: buys them in the order docs/PHASE17.md has a pair buy them, and has them stand by tonight's ways in at dusk.
import { nextInOrder, postsBy, rattleSquares } from "../../shared/heldFarm";
import { isInside } from "../../shared/movement";
import type { View } from "../../shared/snapshot";
import { distance, nearest, type Player, type Point, type Structure, type TechId } from "../../shared/state";
import { inStock, itemOf, solidsOf } from "../../shared/structures";
import { canBuyTech } from "../../shared/tech";
import { BUILD_REACH, PLAYER_RADIUS } from "../../shared/tuning";
import { makeOf, type TurretItem } from "../../shared/turrets";
import { entranceById, type EntranceId, isOpen, squareCenter } from "../../shared/world";
import type { Job } from "./day";

/** How far from its square the player stands to build something, in meters: in reach with half a meter to spare, and off the square it would block. */
export const BUILD_FROM = 2;
/** A turret that shoots and stands further than this from every way in of tonight has nothing to shoot at, in meters. */
const ASTRAY = 9;
/** The order they are set down in: those nearest the gap first, so the player backs away from what stands. */
const ITEMS: readonly TurretItem[] = ["turret", "boltThrower", "mortarTurret", "crowRattle"];

/** The turret to buy now, or null while the next one of the plan's order is not sold yet or costs more than the farm has. */
export function turretToBuy(view: View): TechId | null {
  const next = nextInOrder(view.tech, view.day);
  return next && canBuyTech(view, next) ? next : null;
}

/** The spot to build on a square from: the free one nearest the player, of eight around it. */
function besides(view: View, me: Player, spot: Point): Point {
  const around = Array.from({ length: 8 }, (_, step) => ({ x: spot.x + Math.cos((step * Math.PI) / 4) * BUILD_FROM, z: spot.z + Math.sin((step * Math.PI) / 4) * BUILD_FROM }));
  const solids = solidsOf(view);
  return nearest(me, around.filter((at) => isOpen(at, view.land) && !solids.some((box) => isInside(at, box, PLAYER_RADIUS)))) ?? spot;
}

const shoots = (built: Structure): boolean => built.kind === "turret" && makeOf(built) !== "rattle";
const isBy = (way: EntranceId, { square }: Structure): boolean => distance(entranceById(way), squareCenter(square)) <= ASTRAY;

/** Where the next of these goes: a rattle among the planted plots, the rest by the way in with the fewest turrets, a scarecrow nearest the gap. */
function squareFor(view: View, item: TurretItem, ways: readonly EntranceId[]): number | undefined {
  const others = view.structures.filter((each) => item !== "crowRattle" || itemOf(each) !== item);
  const taken = new Set([...others, ...view.thorns].map(({ square }) => square));
  if (item === "crowRattle") return rattleSquares(view, view.tech.crowRattle, taken).find((square) => view.structures.every((each) => each.square !== square));
  const turretsBy = (way: EntranceId) => view.structures.filter((each) => shoots(each) && isBy(way, each)).length;
  const way = [...ways].sort((a, b) => turretsBy(a) - turretsBy(b))[0];
  const free = way ? postsBy(view, way, taken) : [];
  return item === "turret" ? free[0] : free.at(-1);
}

/** At dusk: a shooting turret that stands where nothing comes tonight is taken up, and what is in stock is set down. Null once all stand. */
export function turretJob(view: View, me: Player): Job | null {
  const ways = view.night?.ways ?? [];
  if (ways.length === 0) return null;
  const build = (verb: "fetch" | "stand", item: TurretItem, square: number): Job => {
    const spot = squareCenter(square);
    const act: Job["act"] = async (hands, now) => {
      // A click takes up what stands there, so the partner may not have been quicker.
      if (now.structures.some((each) => each.square === square) !== (verb === "fetch")) return;
      if (await hands.take(item, "build")) await hands.click(spot);
    };
    return { key: `${verb} ${item} ${square}`, to: besides(view, me, spot), near: BUILD_REACH - BUILD_FROM - 0.5, act };
  };
  // Each of the two takes up their own half: a second click where one has just gone would set it down again.
  const mine = view.structures.filter((each) => each.id % 2 === me.slot && shoots(each) && !ways.some((way) => isBy(way, each)));
  const astray = nearest(me, mine.map((each) => ({ ...squareCenter(each.square), each })));
  if (astray) return build("fetch", itemOf(astray.each) as TurretItem, astray.each.square);
  const stock = ITEMS.flatMap((item) => Array.from({ length: inStock(view, item) }, () => item));
  // The two start from either end, so they do not carry the same one.
  for (const item of new Set(me.slot === 0 ? stock : stock.slice(1).reverse())) {
    const square = squareFor(view, item, ways);
    if (square !== undefined) return build("stand", item, square);
  }
  return null;
}
