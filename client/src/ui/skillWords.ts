// What the skill page says. Every number comes from the rules: the body a tree makes, and the rows of SKILLS.
import { type Body, bodyOf, type Branch, BRANCHES, buildOf, type BuildRow as Row, type HybridId, type KnackId, KNACKS, type RankId, RANKS, rowsOf, shapeOf, spentIn, type Tree } from "../../../shared/skills";
import { type CraftedWeapon, type Farm, NO_OUTFIT, type Weapon } from "../../../shared/state";
import { CHOP_SECONDS, POISE, REVIVE_SECONDS, ROW_LENGTH, SKILLS, SLUG, TICK_HZ, WALL } from "../../../shared/tuning";
import { gunOf } from "../../../shared/weapons";
import { CRAFTED } from "../../../shared/workshop";
import { BRANCH_NAMES, DEVOTION_NAMES, HYBRID_NAMES, LEANING_NAMES, WEAPON_NAMES } from "../names";
import { listed } from "./better";
import { capital } from "./bookWords";

/** What a seat has that changes what a step does for it. */
export type Seat = Pick<Farm, "weapons" | "fitted" | "outfit">;

/** At most two decimals, and none that say nothing. */
const plain = (value: number): string => String(Math.round(value * 100) / 100);
const percent = (share: number): number => Math.round(Math.abs(share) * 100);
const sentences = (clauses: readonly string[]): string => clauses.map((clause) => `${capital(clause)}.`).join(" ");
const AS_FAR = "This is as far as it goes.";
/** The same words with every number held to its unit, so that no line ends between the two. */
export const unbroken = (words: string): string => words.replace(/(\d) (m|s)\b/g, "$1\u00a0$2");

/** The words about a tree as they are read beside the partner's: "you" is the partner there. */
export const asTheirs = (words: string): string =>
  words
    .replace(/\b(throw|puts?|makes?|devote) you\b/g, "$1 them")
    .replace(/\b([Yy])ou(r?)\b/g, (_, first: string, own: string) => `${first === "Y" ? "T" : "t"}he${own ? "ir" : "y"}`);

/** The end of the morning's one line about skills. */
export function leftSays(left: number, points: number): string {
  if (points === 0) return "First point tomorrow";
  if (left <= 0) return "All points spent";
  return `${left} skill ${left === 1 ? "point" : "points"} to spend`;
}

const COUNTS = ["no", "one", "two", "three", "four", "five"];

/**
 * Health in hits: the lunges that put someone down when nothing comes between them, because a finishing blow gives some back.
 * `was` is the health to compare with, null for none.
 */
export function lungesSay(hp: number, was: number | null, hasLastStand: boolean): string {
  const [takes, took] = [hp, was ?? hp].map((health) => Math.ceil(health / SLUG.lungeDamage)) as [number, number];
  const count = (lunges: number): string => COUNTS[lunges] ?? String(lunges);
  const still = was !== null && takes === took ? "still " : "";
  const words = takes === 1 ? `one lunge ${still}puts you down` : `${count(takes)} lunges in a row ${still}put you down`;
  return `${hasLastStand ? "Last stand aside, " : ""}${words}${takes === took ? "" : `, not ${count(took)}`}`;
}
const standsLast = ({ knacks }: Tree): boolean => knacks.includes("lastStand");

/** The number of each rank, and the words around it. Quick hands has a number for each weapon, and its own words. */
const RANK_SAYS: Readonly<Record<Exclude<RankId, "quickHands">, { readonly of: (body: Body) => number; readonly says: (value: string) => string }>> = {
  wind: { of: ({ stamina }) => stamina, says: (value) => `Stamina ${value}` },
  spring: { of: ({ dodge }) => dodge, says: (value) => `Dodge ${value} m` },
  stride: { of: ({ sprintCost }) => sprintCost, says: (value) => `Sprinting at night costs ${value} stamina a second` },
  grit: { of: ({ hp }) => hp, says: (value) => `Health ${value}` },
  heavyHand: { of: ({ poise }) => (poise - 1) * 100, says: (value) => `Your shots stagger pests ${value}% harder` },
  secondWind: { of: ({ kickStamina }) => kickStamina, says: (value) => `A finishing kick gives ${value} stamina` },
  steady: { of: ({ empowered }) => empowered, says: (value) => `The doubled shot after a perfect dodge waits ${value} s` },
  keenEye: { of: ({ weak }) => weak, says: (value) => `Hits on a weak point do ${value} times the damage` },
  sharpKnife: { of: ({ chop }) => CHOP_SECONDS / chop, says: (value) => `Chopping takes ${value} s` },
  longArm: { of: ({ reach }) => reach, says: (value) => `Plant, water and pick from ${value} m away` },
  mender: { of: ({ mend }) => mend, says: (value) => `One mend gives a wall ${value} health` },
};

const oneMore = (tree: Tree, id: RankId): Tree => ({ ...tree, ranks: { ...tree.ranks, [id]: tree.ranks[id] + 1 } });

function quickHandsSays(tree: Tree, seat: Seat): string {
  const owned = CRAFTED.filter((weapon) => seat.weapons[weapon] > 0);
  const waits = (weapon: CraftedWeapon, of: Tree): string => plain(gunOf(weapon, { ...seat, skills: [of, of] })?.cooldown ?? 0);
  if (owned.length === 0) return "Quicker shots with weapons from the workbench. You have none yet.";
  if (tree.ranks.quickHands >= SKILLS.steps) return `${owned.map((weapon) => `${WEAPON_NAMES[weapon]} ${waits(weapon, tree)} s`).join(", ")} between shots. ${AS_FAR}`;
  const next = oneMore(tree, "quickHands");
  const quicker = owned.filter((weapon) => waits(weapon, next) !== waits(weapon, tree));
  if (quicker.length === 0) return "The next step changes nothing for the weapons you have.";
  return quicker.map((weapon) => `${WEAPON_NAMES[weapon]}: ${waits(weapon, next)} s between shots, not ${waits(weapon, tree)}.`).join(" ");
}

/** The card of a rank: what the next step makes of this seat's number, and what it is now. */
export function rankSays(id: RankId, tree: Tree, seat: Seat): string {
  if (id === "quickHands") return quickHandsSays(tree, seat);
  const { of, says } = RANK_SAYS[id];
  const now = of(bodyOf(seat.outfit, tree));
  const isFull = tree.ranks[id] >= SKILLS.steps;
  const next = isFull ? now : of(bodyOf(seat.outfit, oneMore(tree, id)));
  const hits = id === "grit" ? ` ${capital(lungesSay(next, isFull ? null : now, standsLast(tree)))}.` : "";
  if (isFull) return `${says(plain(now))}. ${AS_FAR}${hits}`;
  const today = id === "heavyHand" ? `${plain(now)}%` : plain(now);
  return `${says(plain(next))}${now === 0 ? "" : `, not ${today}`}.${hits}`;
}

const { lendAHand, lastStand, shoulder, spotter, followThrough, shortRows, longPour } = SKILLS.knacks;
const KNACK_SAYS: Readonly<Record<KnackId, string>> = {
  runAndGun: "Fire the Seed Shooter while you sprint.",
  vault: "Dodge over your farm's own pumpkin and shell walls.",
  flow: "Spend a perfect dodge's doubled shot on a dodge that costs no stamina.",
  sweep: "A dodge past a stunned pest kicks it on the way.",
  lendAHand: `Get your partner up in ${lendAHand.seconds} s, not ${REVIVE_SECONDS}. For ${lendAHand.safeSeconds} s nothing can hurt them.`,
  strongBack: "Walk at full speed with the mortar or the blunderbuss.",
  lastStand: `Once a night, the hit that would put you down leaves ${lastStand.hp} health.`,
  shoulder: `Sprint into a slug or a spitter to shove it ${shoulder.push} m.`,
  tumbleLoad: "Come out of a perfect dodge with your weapon loaded.",
  spotter: `Hit a weak point, and your partner hits that pest ${percent(spotter.share - 1)}% harder for ${spotter.seconds} s.`,
  sharpShot: "The doubled shot after a perfect dodge goes through armor.",
  followThrough: `A shot that kills flies on to a pest within ${followThrough.reach} m, at half damage.`,
  shortRows: `Pick ${shortRows.crops} ripe crops of a kind side by side at once, not ${ROW_LENGTH}.`,
  longPour: `One pour waters ${longPour.tiles} tiles in a line.`,
  trapper: "Lay glue traps at night.",
  greenThumb: "The first tile you water each day grows a whole day at once.",
};
/** The card of a knack: what one can do with it. */
export const knackSays = (id: KnackId): string => KNACK_SAYS[id];

const damage = (what: string, share: number, where = ""): string => `${what} do ${percent(share)}% ${share > 0 ? "more" : "less"} damage${where}`;

/** What each number of a row means to a player, in the order it is told. */
const ROW_SAYS: Readonly<Record<keyof Row, (value: number) => string>> = {
  lightDamage: (share) => damage("light weapons", share),
  heavyDamage: (share) => damage("heavy weapons", share),
  farDamage: (share) => damage("shots", share, ` beyond ${SKILLS.far} m`),
  nearDamage: (share) => damage("shots", share, ` within ${SKILLS.near} m`),
  damage: (share) => damage("your weapons", share),
  hp: (more) => `you have ${more} more health`,
  thrown: (share) => `hits and recoil throw you ${percent(share - 1)}% ${share > 1 ? "farther" : "less far"}`,
  dodge: (meters) => `your dodge is ${plain(Math.abs(meters))} m shorter`,
  regain: (share) => `your stamina comes back ${percent(share - 1)}% slower`,
  kickStamina: () => "a kick gives its stamina twice",
  staggeredDamage: (times) => `a stunned pest takes ${times} times the damage, not ${POISE.staggeredDamage}`,
  wallHp: (share) => `your walls have ${percent(share - 1)}% more health`,
  ammo: (share) => `your harvest gives ${percent(share - 1)}% more ammunition`,
  cookSpeed: (share) => `your pots cook ${percent(share - 1)}% faster`,
};
const { brawler, skirmisher, runner, gunner, mason, snare } = SKILLS.hybrids;
const HYBRID_SAYS: Readonly<Record<HybridId, string>> = {
  brawler: `a pest you kick flies ${brawler.push} m, and those it lands on are easier to stun`,
  skirmisher: `your first shot within ${skirmisher.seconds} s of a dodge does ${percent(skirmisher.damage)}% more damage`,
  runner: `a mend takes ${runner.repairSeconds} s, not ${WALL.repairSeconds}`,
  gunner: `heavy weapons wait ${plain(gunner.ticks / TICK_HZ)} s less between shots`,
  mason: `your walls have ${mason.wallHp} more health, and you can move damaged ones`,
  snare: `your glue traps last ${snare.uses} uses longer and slowed pests take ${percent(snare.slowedDamage)}% more from your shots`,
};

/** What a build's health comes to in hits. A build still to come adds its health to the tree's, one already there is in it. */
function healthSays(tree: Tree, more: number): string {
  const { hp } = bodyOf(NO_OUTFIT, tree);
  const isThere = rowsOf(buildOf(tree)).some((row) => row.hp !== undefined);
  return isThere ? lungesSay(hp, hp - more, standsLast(tree)) : lungesSay(hp + more, hp, standsLast(tree));
}

/** Which weapons a weight means. The Pink Wobbler is named only to whoever has found it. */
const weighing = (weight: "light" | "heavy", hasToy: boolean): string => {
  const weapons = (Object.keys(SKILLS.weight) as Weapon[]).filter((weapon) => SKILLS.weight[weapon] === weight && (weapon !== "wobbler" || hasToy));
  return `${weight} weapons are ${listed(weapons.map((weapon) => `the ${WEAPON_NAMES[weapon]}`))}`;
};

const isCost = (field: string, value: number): boolean => (field === "thrown" ? value > 1 : field === "regain" ? value < 1 : value < 0);

/** The weights these rows and hybrids speak of, each with its weapons by name. */
function weightsOf(rows: readonly Row[], hybrids: readonly HybridId[], hasToy: boolean): readonly string[] {
  const isLight = rows.some((row) => row.lightDamage !== undefined);
  const isHeavy = rows.some((row) => row.heavyDamage !== undefined) || hybrids.includes("gunner");
  return [...(isLight ? [weighing("light", hasToy)] : []), ...(isHeavy ? [weighing("heavy", hasToy)] : [])];
}

/**
 * The rows and hybrids of a build as two sentences. Opposite throws meet as in the rules: they multiply. `tree` is whose they
 * are, and `said` the weights named already, beside these words.
 */
function told(rows: readonly Row[], hybrids: readonly HybridId[], hasToy: boolean, tree: Tree, said: readonly string[] = []): { readonly gives: string; readonly costs: string } {
  const thrown = rows.reduce((share, row) => share * (row.thrown ?? 1), 1);
  const merged: Row = { ...rows.reduce((all, row) => ({ ...all, ...row }), {}), ...(rows.some((row) => row.thrown) && { thrown }) };
  const lines = (Object.keys(ROW_SAYS) as (keyof Row)[]).flatMap((field) => {
    const value = merged[field];
    return value === undefined || (field === "thrown" && value === 1) ? [] : [{ says: ROW_SAYS[field](value), isCost: isCost(field, value) }, ...(field === "hp" ? [{ says: healthSays(tree, value), isCost: false }] : [])];
  });
  const of = (cost: boolean): readonly string[] => lines.filter((line) => line.isCost === cost).map(({ says }) => says);
  const weights = weightsOf(rows, hybrids, hasToy).filter((each) => !said.includes(each));
  return { gives: sentences([...of(false), ...hybrids.map((id) => HYBRID_SAYS[id]), ...weights]), costs: sentences(of(true)) };
}

/** The name of a tree's build, its devotions first, and all that it gives and costs. Empty while there is none. */
export function buildSays(tree: Tree, hasToy = false): { readonly name: string; readonly hybrids: string; readonly gives: string; readonly costs: string } {
  const build = buildOf(tree);
  const names = [...build.devoted.map((branch) => DEVOTION_NAMES[branch]), ...build.leaning.map((branch) => LEANING_NAMES[branch])];
  return { name: names.join(", "), hybrids: build.hybrids.map((id) => HYBRID_NAMES[id]).join(", "), ...told(rowsOf(build), build.hybrids, hasToy, tree) };
}

/** The next build of a branch, and how many points it still takes. Null for one devoted already, or not begun. */
function nextIn(tree: Tree, branch: Branch): { readonly branch: Branch; readonly more: number; readonly isDevotion: boolean } | null {
  const spent = spentIn(tree, branch);
  if (spent === 0 || spent >= SKILLS.devotedAt) return null;
  const isDevotion = spent >= SKILLS.leanAt;
  return { branch, isDevotion, more: (isDevotion ? SKILLS.devotedAt : SKILLS.leanAt) - spent };
}

/** The nearest build still to come, so that nobody is surprised by what it costs. Null while no branch is begun, and once all are full. */
export function comingSays(tree: Tree, hasToy = false): { readonly title: string; readonly gives: string; readonly costs: string } | null {
  const [next] = BRANCHES.flatMap((branch) => nextIn(tree, branch) ?? []).toSorted((a, b) => a.more - b.more);
  if (!next) return null;
  const { branch, more, isDevotion } = next;
  const met = buildOf(tree);
  const leans = [...met.devoted, ...met.leaning];
  const hybrids = isDevotion ? [] : (Object.keys(SKILLS.hybrids) as HybridId[]).filter((id) => {
    const pair: readonly Branch[] = SKILLS.hybrids[id].branches;
    return pair.includes(branch) && pair.some((each) => leans.includes(each));
  });
  const names = [(isDevotion ? DEVOTION_NAMES : LEANING_NAMES)[branch], ...hybrids.map((id) => HYBRID_NAMES[id])];
  const row = isDevotion ? { devoted: [branch], leaning: [] } : { devoted: [], leaning: [branch] };
  return { title: `${more} more in ${BRANCH_NAMES[branch].toLowerCase()}: ${listed(names)}`, ...told(rowsOf(row), hybrids, hasToy, tree, weightsOf(rowsOf(met), met.hybrids, hasToy)) };
}

/** What a tree makes of the farmer's body, under their picture. */
export function shapeSays(tree: Tree): string {
  const { wide, tall } = shapeOf(tree);
  const parts = [tall > 1 && `${percent(tall - 1)}% taller`, wide > 1 && `${percent(wide - 1)}% wider`].filter((part) => part !== false);
  return parts.length > 0 ? parts.join(", ") : "Health makes you wider, agility taller.";
}

/** All the points one branch holds. */
export const BRANCH_POINTS = (RANKS.length * SKILLS.steps * SKILLS.cost.step + KNACKS.length * SKILLS.cost.knack) / BRANCHES.length;
/** The points at which a branch's knacks open. Their plates hang along its vine at even distances. */
const OPENS = [...new Set(KNACKS.map((id) => SKILLS.knacks[id].opens))];
const STOPS = [{ points: 0, at: 0 }, ...OPENS.map((points, index) => ({ points, at: (index + 0.5) / OPENS.length })), { points: BRANCH_POINTS, at: 1 }];

/** How far down its vine a branch has grown with this many points, from 0 to 1. It reaches a knack's plate as the knack opens. */
export function vineAt(spent: number): number {
  const before = STOPS.findLast(({ points }) => points <= spent) ?? { points: 0, at: 0 };
  const after = STOPS.find(({ points }) => points > spent);
  return after ? before.at + ((after.at - before.at) * (spent - before.points)) / (after.points - before.points) : before.at;
}
