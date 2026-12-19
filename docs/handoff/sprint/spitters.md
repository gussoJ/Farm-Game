# Spitters readable at night (branch `p2-fixes`)

## Done
- `07f4df4` in `client/src/scene/brutes.ts`: every spitter has a pale green edge light (the same idea as the crows' rim), and its throat smolders between spits with a slow pulse. During the windup the throat brightens to full and the edge turns warm and doubles, so the whole outline flares before the spit. No new draw call, no allocation per frame. Test added in `brutes.test.ts` (`throatGlow`).
- Each spitter still has its own material object, because swell, glow and hit flash differ per spitter. They all share one compiled shader (the existing test checks that).

## Left
- A soft pool of light on the ground under each spitter (one draw for all) was planned next. See below for whether it landed.
- Eyes: the model has no mark for its eyes, so they are not lit.

## Looked at
- Studio night pictures before and after, with five spitters at 7 to 9 m from the player, mostly outside the lamp pools.

## Could not check
- The real game at night with moving spitters and real frame rate.
- How it looks on low quality, where there may be no bloom.
