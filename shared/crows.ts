import { loseCrop, type Moved, moveToward, nearestExit, plantedTiles } from "./enemies";
import { type Crow, distance, nearest } from "./state";
import { CROW, SLOWED_SPEED } from "./tuning";

function withCrow({ farm, events }: Moved, next: Crow): Moved {
  return { farm: { ...farm, crows: farm.crows.map((each) => (each.id === next.id ? next : each)) }, events };
}

// shortcut: the M3 crow on the phase 1 types, until the thief in PHASE1.md section 4 replaces it.
function stepCrow(moved: Moved, crow: Crow, seconds: number): Moved {
  const isScared = crow.act === "flee" && crow.since < CROW.scaredSeconds;
  const isDone = crow.act === "leave";
  const meal = isDone || isScared ? undefined : nearest(crow, plantedTiles(moved.farm));
  if (meal && crow.height === 0 && distance(crow, meal) < 0.01) {
    const eating = crow.act === "peck" ? crow.since + seconds : seconds;
    if (eating < CROW.eatSeconds) return withCrow(moved, { ...crow, act: "peck", since: eating });
    return loseCrop(withCrow(moved, { ...crow, act: "leave", since: 0, full: true }), meal.tile);
  }
  const goal = meal ?? nearestExit(crow, CROW.hideDistance);
  const spot = moveToward(crow, goal, CROW.speed * (crow.slowed > 0 ? SLOWED_SPEED : 1) * seconds);
  if ((isDone || !meal) && !isScared && distance(spot, goal) === 0) {
    return { ...moved, farm: { ...moved.farm, crows: moved.farm.crows.filter(({ id }) => id !== crow.id) } };
  }
  const isLanding = meal && distance(spot, meal) < CROW.landingDistance;
  const climb = CROW.climbSpeed * seconds;
  const height = isLanding ? Math.max(0, crow.height - climb) : Math.min(CROW.height, crow.height + climb);
  return withCrow(moved, { ...crow, ...spot, height, since: crow.since + seconds, slowed: Math.max(0, crow.slowed - seconds) });
}

export function stepCrows({ farm, events }: Moved, seconds: number): Moved {
  return farm.crows.reduce<Moved>((moved, crow) => stepCrow(moved, crow, seconds), { farm, events });
}
