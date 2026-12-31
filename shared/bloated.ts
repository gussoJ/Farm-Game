// The bloated slug: a slug that bursts by a wall or a player instead of eating (docs/PHASE8.md, section 4).
import type { StepPests } from "./enemies";
import type { Slug } from "./state";
import { BLOATED } from "./tuning";

/** This slug, swollen. */
export const swollen = (slug: Slug): Slug => ({ ...slug, hp: BLOATED.hp, maxHp: BLOATED.hp, bloated: true });

/** Does nothing yet: until it does, a bloated slug crawls and eats as any other, by slugs.ts. */
export const stepBloated: StepPests = (moved) => moved;
