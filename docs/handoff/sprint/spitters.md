# Spitters readable at night (branch `p2-fixes`)

## Done (both committed, tree clean)
- `07f4df4` `client/src/scene/brutes.ts`: a pale green edge light on every spitter, and a throat that smolders between spits with a slow pulse (`throatGlow`, `EMBER`, `RIM`). In the windup the throat goes to full and the edge turns warm and doubles. No new draw.
- `54ebb7a` `client/src/scene/throatLights.ts` (new) and `brutes.ts`: a soft pool of the throat's light on the ground below each spitter, only at night (scaled by `nightShade`), growing with the windup. One instanced draw for all, no allocation per frame. It sits in the brutes' own group, so `scene.ts` is unchanged.
- Tests in `client/src/scene/brutes.test.ts`. Types, lint on these files and the brutes and pose tests pass. The whole scene test folder was not run after the second commit.

## How the others stay readable at night
- Crows, `client/src/scene/crows.ts`: `rimmed()` adds a pale blue-cream edge light in the shader (`RIM`; the queen has `SHEEN`).
- Slugs, `client/src/scene/slugs.ts`: light body color, a white hit flash, and a hidden understudy that keeps the shader warm.
- Beetles, `client/src/scene/brutes.ts`: real shadows, gold stagger glow, hit flash. `enemyPose.ts` holds the windup poses, `telegraph.ts` the ground warnings, `enemyBars.ts` bars and stagger rings.
- Night colors: `seeThrough.ts` (`nightShade`, `withNight`), `ground.ts` (lamp pools).

## Left, in order
1. Tune `REACH` and `BRIGHTNESS` in `throatLights.ts`: at full windup the pool is wide and bright (about 2.7 m). It reads well but may be too much with four spitters. The resting pool is faint over crops.
2. Each spitter still has its own material object, since swell, glow and flash differ per spitter. They share one compiled shader (a test checks it). True sharing needs per-draw uniforms.
3. Eyes are not lit: the model has no mark for them.
4. Beetles got no edge light.

## How the studio is run
From the worktree: start the page server with `STUDIO_REPO="$PWD"` in front of the studio folder's `client.sh`, then `STUDIO_REPO="$PWD" withbrowser.sh node <script>.mjs`. A script imports `studio.mjs`, calls `studio.set({...frame})` and `studio.run(seconds, step)`, then `shot(name)`. For night: `phase: "night"`, run 6 seconds first, and pass `van`, `impacts: []` and `phase2: { beetles, spitters, globs, clods, patches }`. My copy with its own port and the script `night.mjs` are in the helper folder under `spitters/`. Stop the page server afterwards.

## Looked at
- `spitters/shots/before.png` and `after.png` in the helper folder: five spitters 7 to 9 m from the player. After, each one is found at a glance and the two winding up are obvious.

## Could not check
- The real game with moving spitters, frame rate, and the count of draws.
- Low quality without bloom. Daytime look of the edge light.
