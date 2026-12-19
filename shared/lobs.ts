import type { Moved } from "./enemies";
import { distance, type GameEvent, type Hazard, type Lob, type Patch } from "./state";
import { IRONBACK, SPITTER, TURRET } from "./tuning";
import { squareCenter } from "./world";

/** What a lob does where it lands. */
function landing(lob: Lob): Hazard {
  const glob = lob.kind === "glob";
  const radius = glob ? SPITTER.globRadius : IRONBACK.clodRadius;
  return { ...lob.to, radius, damage: glob ? SPITTER.globDamage : IRONBACK.clodDamage, by: lob.by, angle: Math.atan2(lob.to.z - lob.from.z, lob.to.x - lob.from.x) };
}

/** A glob that lands on a turret stops it for a while. */
function jammed(moved: Moved, lob: Lob): Moved {
  if (lob.kind !== "glob") return moved;
  const hit = moved.farm.structures.filter((each) => each.kind === "turret" && distance(squareCenter(each.square), lob.to) <= SPITTER.globRadius + TURRET.halfWidth);
  if (hit.length === 0) return moved;
  const structures = moved.farm.structures.map((each) => (hit.includes(each) ? { ...each, cooldown: Math.max(each.cooldown, SPITTER.jamSeconds) } : each));
  const events: GameEvent[] = hit.map((turret) => ({ type: "jammed", turret: turret.id }));
  return { ...moved, farm: { ...moved.farm, structures }, events: [...moved.events, ...events] };
}

/** Globs and clods fly on and land. Puddles dry up with pulp, in hits.ts. */
export function stepLobs(moved: Moved, seconds: number): Moved {
  const { lobs, patches } = moved.farm;
  if (lobs.length === 0) return moved;
  const flown = lobs.map((lob) => ({ ...lob, since: lob.since + seconds }));
  const landed = flown.filter((lob) => lob.since >= lob.seconds - 1e-9);
  const puddles: Patch[] = landed
    .filter((lob) => lob.kind === "glob")
    .map((lob, index) => ({ id: moved.farm.nextId + index, kind: "spit", ...lob.to, radius: SPITTER.globRadius, seconds: SPITTER.puddleSeconds, dries: moved.farm.secondsLeft - SPITTER.puddleSeconds }));
  const events: GameEvent[] = landed.map((lob) => ({ type: "splashed", id: lob.id, kind: lob.kind, ...lob.to }));
  // The same list while none lands, since snapshots send patches only when the list itself changes.
  const wet = puddles.length > 0 ? [...patches, ...puddles] : patches;
  const farm = { ...moved.farm, lobs: flown.filter((lob) => !landed.includes(lob)), patches: wet, nextId: moved.farm.nextId + puddles.length };
  const next = { farm, events: [...moved.events, ...events], hazards: [...moved.hazards, ...landed.map(landing)] };
  return landed.reduce(jammed, next);
}
