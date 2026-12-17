import { countDown, edgeSpot, loseCrop, type Moved, moveToward, nearestExit, nextArrival, plantedTiles } from "./enemies";
import { type Crow, distance, type Farm, nearest } from "./state";
import { CROW, SLOWED_SPEED } from "./tuning";

function spawn(farm: Farm, seconds: number): Farm {
  if (farm.crowsToCome === 0) return farm;
  const nextCrowIn = countDown(farm, farm.nextCrowIn, seconds);
  if (nextCrowIn > 0) return { ...farm, nextCrowIn };
  const [spot, random] = edgeSpot(farm.random);
  const crowsToCome = farm.crowsToCome - 1;
  const crow: Crow = { ...spot, id: farm.nextId, hp: CROW.hp, height: CROW.height, eating: 0, full: false, slowed: 0, scared: 0 };
  return {
    ...farm,
    random,
    crows: [...farm.crows, crow],
    nextId: farm.nextId + 1,
    crowsToCome,
    nextCrowIn: nextArrival(farm.secondsLeft, crowsToCome),
  };
}

function withCrow({ farm, events }: Moved, next: Crow): Moved {
  return { farm: { ...farm, crows: farm.crows.map((each) => (each.id === next.id ? next : each)) }, events };
}

/** Counts down what a hit did to it. */
function recover(crow: Crow, seconds: number): Crow {
  if (crow.slowed === 0 && crow.scared === 0) return crow;
  return { ...crow, slowed: Math.max(0, crow.slowed - seconds), scared: Math.max(0, crow.scared - seconds) };
}

/**
 * Flies straight over everything to the nearest crop, lands, eats it, and leaves.
 * A hit scares it off the farm for a while. With no crop left it goes for good, so it cannot hold up the dawn.
 */
function stepCrow(moved: Moved, before: Crow, seconds: number): Moved {
  const crow = recover(before, seconds);
  const meal = crow.full || crow.scared > 0 ? undefined : nearest(crow, plantedTiles(moved.farm));
  if (meal && crow.height === 0 && distance(crow, meal) < 0.01) {
    const eating = crow.eating + seconds;
    if (eating < CROW.eatSeconds) return withCrow(moved, { ...crow, eating });
    return loseCrop(withCrow(moved, { ...crow, eating: 0, full: true }), meal.tile);
  }
  const goal = meal ?? nearestExit(crow, CROW.hideDistance);
  const spot = moveToward(crow, goal, CROW.speed * (crow.slowed > 0 ? SLOWED_SPEED : 1) * seconds);
  const isDone = crow.full || (!meal && crow.scared === 0);
  if (isDone && distance(spot, goal) === 0) {
    return { ...moved, farm: { ...moved.farm, crows: moved.farm.crows.filter(({ id }) => id !== crow.id) } };
  }
  const isLanding = meal && distance(spot, meal) < CROW.landingDistance;
  const climb = CROW.climbSpeed * seconds;
  const height = isLanding ? Math.max(0, crow.height - climb) : Math.min(CROW.height, crow.height + climb);
  const hasMoved = spot.x !== crow.x || spot.z !== crow.z || height !== crow.height || crow.eating > 0;
  return withCrow(moved, hasMoved ? { ...crow, ...spot, height, eating: 0 } : crow);
}

export function stepCrows({ farm, events }: Moved, seconds: number): Moved {
  const spawned = spawn(farm, seconds);
  return spawned.crows.reduce<Moved>((moved, crow) => stepCrow(moved, crow, seconds), { farm: spawned, events });
}
