// Picking: no aim needed, ripe crops in reach come one after another while E is held, a quick run climbs a scale,
// and a row of three or more of the same crop comes up together.
import { isReady } from "./field";
import { stepClearing, stopClearing } from "./land";
import { store } from "./quality";
import { wears } from "./workshop";
import { bodyIn, type Turned } from "./skills";
import { cleared, qualityOf } from "./soil";
import { asSeat, distance, type GameEvent, nearest, type Picker, type Player, type Point, type Slot, type World } from "./state";
import { CROPS, GEAR_EFFECTS, GIANT_BYPRODUCTS, PICK, PLOT_COLUMNS, ROW_LENGTH, SKILLS, SOIL } from "./tuning";
import { tileCenter } from "./world";

/** Whether this seat's player plants, waters and picks a tile from here. Inside an action the farm is the acting seat's; elsewhere pass `seatFarm(farm, slot)`. */
export function reachesTile(farm: Turned, from: Point, tile: number): boolean {
  return distance(from, tileCenter(tile)) <= bodyIn(farm).reach;
}

/** The ripe crop to pick: the one pointed at if it is in reach, else the nearest in reach. The farm is the player's seat's. */
export function ripeInReach({ farm }: World, player: Player, pointed: number | null): number | null {
  const { tiles } = farm;
  const pointedTile = pointed === null ? undefined : tiles[pointed];
  if (pointed !== null && pointedTile && isReady(pointedTile) && reachesTile(farm, player, pointed)) return pointed;
  const ripe = tiles.flatMap((tile, index) => (isReady(tile) && reachesTile(farm, player, index) ? [{ ...tileCenter(index), index }] : []));
  return nearest(player, ripe)?.index ?? null;
}

/** The tile and the ripe crops of its kind beside it in its plot row, if they make a row; else the tile alone. With Short rows, two are one. The farm is the picker's seat's. */
export function rowOf(world: World, tile: number): readonly number[] {
  const { tiles } = world.farm;
  const crop = tiles[tile]?.crop;
  const start = tile - (tile % PLOT_COLUMNS);
  const same = (index: number) => {
    const each = tiles[index];
    return each !== undefined && index >= start && index < start + PLOT_COLUMNS && each.crop === crop && isReady(each);
  };
  const run = Array.from({ length: PLOT_COLUMNS }, (_, offset) => start + offset).filter(same);
  const linked = run.filter((index) => Array.from({ length: Math.abs(index - tile) + 1 }, (_, step) => Math.min(index, tile) + step).every(same));
  const least = bodyIn(world.farm).knacks.shortRows ? SKILLS.knacks.shortRows.crops : ROW_LENGTH;
  return linked.length >= least ? linked : [tile];
}

/** One ripe tile comes up. `note` is its place in the picker's streak. */
function pickOne(world: World, slot: Slot, tile: number, note: number): World {
  const { farm } = world;
  const here = farm.tiles[tile];
  if (!here?.crop || !isReady(here)) return world;
  const { crop, surprise } = here;
  const quality = qualityOf(here);
  const count = surprise === "twin" ? 2 : 1;
  const extra = (note + 1) % PICK.extraEvery === 0 ? 1 : 0;
  // The ammo belt gets half again from every harvest of whoever wears it, and Handy and Homesteader get more as well.
  const more = (wears(farm, "ammo") ? GEAR_EFFECTS.ammoShare : 1) * bodyIn(farm).ammo;
  const byproduct = Math.round(CROPS[crop].byproduct * (surprise === "giant" ? GIANT_BYPRODUCTS : 1) * more) + extra;
  const soil = here.last === crop ? Math.max(0, here.soil - SOIL.tired) : here.soil;
  const event: GameEvent = { type: "harvested", slot, tile, crop, quality, count, extra, note, surprise };
  return {
    ...world,
    farm: {
      ...farm,
      ...store(farm, crop, quality, count),
      byproducts: { ...farm.byproducts, [crop]: farm.byproducts[crop] + byproduct },
      tiles: farm.tiles.map((each, at) => (at === tile ? cleared({ ...here, soil, last: crop }) : each)),
      report: { ...farm.report, harvested: farm.report.harvested + count },
    },
    events: [...world.events, event],
  };
}

// Saves are JSON, so "long ago" is a number past any streak rather than Infinity.
const NEW_PICKER = { holding: false, wait: 0, streak: 0, since: PICK.streakSeconds + 1, queued: null } as const;

function pickerOf(world: World, slot: Slot): Picker {
  return world.farm.pickers.find((each) => each.slot === slot) ?? { ...NEW_PICKER, slot };
}

function withPicker(world: World, picker: Picker): World {
  const others = world.farm.pickers.filter((each) => each.slot !== picker.slot);
  return { ...world, farm: { ...world.farm, pickers: [...others, picker] } };
}

/** Picks a tile, and the rest of its row. The streak goes on if the last pick was recent. */
export function harvestAt(world: World, slot: Slot, tile: number): World {
  const picker = pickerOf(world, slot);
  const first = picker.since <= PICK.streakSeconds ? picker.streak : 0;
  const row = rowOf(world, tile);
  const picked = row.reduce((each, index, step) => pickOne(each, slot, index, first + step), world);
  return withPicker(picked, { ...picker, streak: first + row.length, since: 0, wait: PICK.seconds });
}

/** E pressed on a ripe crop: picks it, and keeps picking while E is held. A press during the wait picks when it is over. */
export function startPicking(world: World, player: Player, tile: number): World {
  const picker = pickerOf(world, player.slot);
  if (picker.wait > 0) return withPicker(world, { ...picker, holding: true, queued: tile });
  const picked = harvestAt(world, player.slot, tile);
  return withPicker(picked, { ...pickerOf(picked, player.slot), holding: true });
}

/** A player who left: no grip, no waiting pick and no streak. */
export function forgetPicker(world: World, slot: Slot): World {
  const pickers = world.farm.pickers.filter((each) => each.slot !== slot);
  return pickers.length === world.farm.pickers.length ? world : { ...world, farm: { ...world.farm, pickers } };
}

/** E let go. The streak stays for a moment, for a quick press on the next crop. */
export function stopPicking(world: World, slot: Slot): World {
  const released = stopClearing(world, slot);
  const picker = released.farm.pickers.find((each) => each.slot === slot);
  return picker?.holding ? withPicker(released, { ...picker, holding: false }) : released;
}

/** Each tick: a waiting press, or whoever holds E, picks the next ripe crop in reach when it is time; old streaks run out. */
export function stepPickers(world: World, seconds: number): World {
  return world.farm.pickers.reduce((now, old) => {
    const player = now.players.find((each) => each.slot === old.slot);
    const picker = { ...old, wait: old.wait - seconds, since: old.since + seconds };
    // The server hears only presses and releases, so hands taken by food must end the hold as well.
    const isFree = player !== undefined && player.hp > 0 && !player.carrying && !player.chopping;
    if (!isFree || (!picker.holding && picker.queued === null)) {
      if (picker.since > PICK.streakSeconds) return forgetPicker(now, old.slot);
      return withPicker(now, { ...picker, holding: false, queued: null });
    }
    if (picker.wait > 0) return withPicker(now, picker);
    // The reach is the picker's own, and the tops go to their own ammunition.
    return asSeat(withPicker(now, { ...picker, queued: null }), player.slot, (seated) => {
      const next = ripeInReach(seated, player, picker.queued);
      return next === null ? seated : harvestAt(seated, player.slot, next);
    });
  }, stepClearing(world, seconds));
}
