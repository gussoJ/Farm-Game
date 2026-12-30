// The whole way of a point: clicked on the page's draft in the morning, sent as one message, and felt in the night that follows.
import { describe, expect, test } from "vitest";
import { applyAction } from "../../../shared/actions";
import { NEW_BOOK } from "../../../shared/book";
import { squareAt, squareCenter } from "../../../shared/field";
import { parseClientMessage } from "../../../shared/protocol";
import { EMPTY_TREE, type KnackId, type RankId, type Tree } from "../../../shared/skills";
import { respecPrice, skillsMessage } from "../../../shared/spending";
import type { Farm, Player, World } from "../../../shared/state";
import { aSlug, aStructure, playerIn, QUIET_NIGHT, run, testWorld } from "../../../shared/testWorld";
import { ROLL, SKILLS, TICK_HZ } from "../../../shared/tuning";
import { withKnack, withSteps } from "./skillDraft";

const POINTS = 20;
const MORNING = testWorld({ farm: { phase: "morning", day: 21, money: 500, book: { ...NEW_BOOK, nights: POINTS } } });
/** Points in two branches, in an order in which the page allows each click. */
const CLICKS: readonly (readonly [RankId, number] | KnackId)[] = [["spring", 4], "runAndGun", ["wind", 1], "vault", ["keenEye", 4], "tumbleLoad", ["steady", 1], "spotter"];

const clicked = (clicks: typeof CLICKS, from: Tree = EMPTY_TREE): Tree =>
  clicks.reduce<Tree>((draft, click) => {
    const { tree, why } = typeof click === "string" ? withKnack(draft, click, POINTS) : withSteps(draft, click[0], click[1], POINTS);
    if (!tree) throw new Error(why);
    return tree;
  }, from);

/** The first seat closes the page with this draft, over the wire. */
function closed(world: World, draft: Tree): World {
  const message = parseClientMessage(JSON.stringify(skillsMessage(draft)));
  if (message?.type !== "skills") throw new Error("the server would not read it");
  return applyAction(world, 0, message);
}
/** That farm in the middle of a night, with both players put where the test needs them. */
const nightOf = ({ farm }: World, own: Partial<Player>, more: Partial<Farm> = {}): World => testWorld({ farm: { ...farm, ...QUIET_NIGHT, ...more }, one: own, two: { x: 11, z: 11 } });

const SPENT = closed(MORNING, clicked(CLICKS));
const WALL = aStructure({ square: squareAt({ x: 0, z: -4 }) ?? -1 });
const MIDDLE = squareCenter(WALL.square);

const dodged = (morning: World, farm: Partial<Farm> = {}): Player =>
  playerIn(run(applyAction(nightOf(morning, { x: MIDDLE.x - 1.5, z: MIDDLE.z }, farm), 0, { type: "roll", x: 1, z: 0, seq: 1 }), ROLL.ticks / TICK_HZ), 0);

/** A seed into a slug that lies flat after its lunge. */
const shot = (morning: World): World => {
  const slug = aSlug({ x: MIDDLE.x + 3, z: MIDDLE.z, act: "recover" });
  const aimed = applyAction(nightOf(morning, { x: MIDDLE.x, z: MIDDLE.z, angle: 0, tool: "shooter" }, { slugs: [slug] }), 0, { type: "shoot", down: true });
  return run(aimed, 0.3);
};

describe("points spent on the page in the morning", () => {
  test("carry the next night's dodge farther, and over a wall", () => {
    expect(dodged(SPENT).x - dodged(MORNING).x).toBeCloseTo(4 * SKILLS.ranks.spring.step, 9);

    expect(dodged(SPENT, { structures: [WALL] }).x).toBeGreaterThan(MIDDLE.x + 1);
    expect(dodged(MORNING, { structures: [WALL] }).x).toBeLessThan(MIDDLE.x);
  });

  test("make a hit on a weak point harder, and mark the pest for the partner", () => {
    const [before, after] = [shot(MORNING), shot(SPENT)].map(({ farm }) => farm.slugs[0]);

    // By how much is in ranks.test.ts: this tree also leans two ways, and a build has a say in damage.
    expect(after?.hp).toBeLessThan(before?.hp ?? 0);
    expect([before?.marked, after?.marked?.by]).toEqual([undefined, 0]);
  });

  test("are gone from the night after a morning on which they were taken back, and so is their price", () => {
    const own = SPENT.farm.skills[0];
    const back = clicked(["spotter"], own);

    const poorer = closed(SPENT, back);

    expect(SPENT.farm.money - poorer.farm.money).toBe(respecPrice(own, back, 21));
    expect(poorer.farm.money).toBeLessThan(SPENT.farm.money);
    expect(shot(poorer).farm.slugs[0]?.marked).toBeUndefined();
    expect(dodged(poorer).x).toBeCloseTo(dodged(SPENT).x, 9);
  });
});
