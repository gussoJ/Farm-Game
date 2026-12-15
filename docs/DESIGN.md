Build brief: two-player co-op farm defense game
You are building a complete, polished two-player online co-op game that runs in the browser. Two people on two different computers share one farm. The quality bar is a well-reviewed $10 to $15 indie game on Steam, not a prototype or a game jam entry. It should look deliberate and cohesive, feel good to control, and never look like it was generated in an afternoon.
The closest commercial comparison is Farmed & Dangerous on Steam (a first-person farm defense roguelite against crows). This game is different on purpose: a top-down 3/4 camera instead of first person, two players instead of a crew, a cooking economy, weapons crafted from crops, and a persistent farm with no run-ending failure.
Step 0: before writing any code

1. Save this entire brief, unchanged, to `docs/DESIGN.md`.
2. Create `CLAUDE.md` at the repo root containing the working rules (section 10) and a line telling every future session to read `docs/DESIGN.md` and `docs/PROGRESS.md` first.
3. Create `docs/PROGRESS.md` (done, in progress, next, known issues) and `docs/IDEAS.md` (good ideas that are out of scope for now).
4. Then ask me these questions and wait for answers:
   * What is the game called? Use "Farm Game" as a placeholder until I answer.
   * Is this session running locally or in the cloud? (This changes how assets get downloaded and how deploys work.)
   * Is my Cloudflare account ready, and how should deploys happen? (Local `wrangler deploy`, or Cloudflare deploying from GitHub on each push.)
   * Confirm Quaternius as the main art family (see section 5).

1. The game in one paragraph
Each in-game day, the two players farm and cook at the same time: planting, watering and harvesting crops while dishes cook on the stoves and must be pulled off before they burn. A delivery van arrives late in the day to collect an order, and the money earned buys new tech and auto turrets. At dusk, players craft weapons from their crops. At night, pests and monsters attack the crops and the players defend the farm together. Every crop is a choice: cook it for money, or turn it into weapons for the night. Over many days the farm grows from hand tools into a high-tech futuristic farm, but it stays one farm and the enemies stay reasonable.
2. Design rules (do not drift from these)

* Two players, online co-op, separate computers. Each player has their own camera following their own character. Show an edge-of-screen arrow pointing to the partner when they are off screen.
* Persistent shared farm. The farm saves on the server. Time is frozen between days. A new day starts only when both players are connected and both press Ready. No solo progress in v1.
* No game over. A bad night costs crops (and therefore money). Progress, tech and the farm are never lost.
* Cooking is easy but needs attention. The stress comes from doing it while also farming, and from forgetting. It is never a frantic Overcooked-style scramble.
* Enemies stay grounded. Pests and farm monsters. Difficulty grows through numbers and mixes of types, not giant creatures.
* Futuristic through tools, not scale. The farm itself upgrades (wooden shed, then steel barn, then glass and chrome). No space, no other planets, no cosmic stuff.
* Co-op needs each other. Reviving a downed partner, splitting tasks between field and kitchen, and pinging each other are core, not extras.

3. Systems and starting numbers
Put every number below in one file, `shared/tuning.ts`, with a comment on each. These are starting values for tuning, not final.
Day structure

* Morning: untimed. Summary of the previous day, then the shop and tech tree. Starts the day when both players press Ready.
* Day: 300 seconds. Farming and cooking happen together. The order for the day is shown from the start.
* Van: arrives at 210 seconds into the day and waits until the day ends.
* Dusk: 45 seconds. Crafting at the workbench. Lights come on.
* Night: 180 seconds of waves.
* Next morning: crops that were watered advance one growth stage.

Farming (v1: three crops)

* Carrot: ready in 2 days. Tomato: ready in 3 days. Pumpkin: ready in 4 days.
* 4 visibly different growth stages per crop.
* A crop must be watered each day to grow. Watered soil looks darker.
* Watering can holds 6 uses, refilled at the well.
* Harvesting gives the crop plus byproducts (carrot tops, tomato vines, pumpkin seeds), which are collected automatically.
* Seeds are bought in the morning shop with money.

Cooking (v1: three dishes, each with two steps)

* Carrot Soup: 2 carrots. Chop, then boil. Sells for 20.
* Tomato Sauce: 2 tomatoes. Chop, then simmer. Sells for 30.
* Pumpkin Pie: 1 pumpkin and 1 carrot. Chop both, then bake. Sells for 60.
* Chopping is hold-to-interact for 3 seconds at the cutting board.
* Cooking takes 12 seconds on a stove, then has an 8-second "done" window (green ring), then a 4-second warning (orange ring, alarm sound), then it burns.
* A burnt dish loses its ingredients and puffs black smoke.
* The kitchen has 2 stoves in v1.
* Finished dishes go into the pickup crate.
* When a player is away from the kitchen, the HUD shows small stove status icons with progress rings, so forgetting is the player's fault and never the UI's.

Pay and the order

* The day's order lists dishes and quantities (for example, 3 soups and 2 sauces). It scales gently with the day count.
* Dishes in the crate when the van arrives pay 100%.
* If the full order is in the crate when the van arrives, add a 20% tip on the whole order.
* After the van arrives, each dish delivered pays less, falling linearly from 100% to a 50% floor over 90 seconds.
* Dishes not delivered by the end of the day pay nothing.
* Streak: meeting the full order (any time before the van leaves) 3 days in a row raises the base pay rate by 10%, capped at +50% total. Missing a day resets the streak count only. The base rate never goes down.

Crafting (at the workbench, mostly at dusk)

* Byproducts (carrot tops, tomato vines, pumpkin seeds) are free materials for ammo and fence repairs. There's no tension here.
* Whole crops make new weapons and weapon upgrades. This is the real choice against cooking.
* v1 weapons:
   * Seed Shooter: the starter weapon. Weak. Ammo is any byproduct.
   * Carrot Crossbow: costs 4 carrots. Bolts pierce through enemies. Ammo is carrot tops.
   * Tomato Mortar: costs 4 tomatoes. Lobbed shots that splash and slow. Ammo is tomato vines.
   * Pumpkin Wall: costs 1 pumpkin. A placeable barrier that pests have to chew through.

Turrets and tech (bought with money)

* Turrets cost money only. They use no ammo and are placed on the grid. Limit the number of turret slots so they can't be spammed.
* Turrets handle ordinary enemies. Every wave includes some enemies that need the players (armored, flying over fences, or going for the kitchen).
* Tech tier 1 (v1):
   * Big Watering Can: 80
   * Sprinkler (waters a 3x3 area each morning): 200
   * Quick Stove (cooks 25% faster): 150
   * Scarecrow Turret: 150
* Later tiers (design direction only; do not build until I ask):
   * Tier 2, powered: sprinkler lines, harvester cart, induction stove, electric fence, zapper turret.
   * Tier 3, smart farm: sprinkler drones, a robot farmhand, hydroponic towers, a stove alarm that beeps before food burns, laser turret.
   * Tier 4, future farm: weather dome, hover-tractor, plasma hoe, force-field fence, a kitchen that plates dishes by itself.
* The farm's buildings change look as tiers are unlocked.

Enemies

* v1 Slug: 20 HP. Slow. Walks to the nearest crop and eats it in 5 seconds.
* v1 Crow: 10 HP. Flies over fences, goes for crops, flees when hit, then comes back.
* Later:
   * Mole: tunnels and pops up mid-field.
   * Armored Beetle: turret shots bounce off, so players need crafted weapons.
   * Raider: a bigger enemy every 5th night.
* Night difficulty scales with the day count and the tech tier, on a gentle curve.

Players

* 100 HP. At 0, a player is downed: they can crawl slowly and ping.
* The partner revives them by holding interact for 2 seconds.
* If both players are down, the night ends early and extra crops are lost.
* Controls: WASD to move, mouse to aim, left click to use or shoot, E to interact, 1 to 4 to switch tools and weapons, Space to dodge-roll, F to ping.
* Ping: places a marker that the partner sees on the ground and at the screen edge. Context-aware: a ping on a stove says "stove!" and a ping on an enemy says "help!"

4. Technical architecture

* Monorepo:
   * `client/`: Vite, TypeScript, Three.js
   * `server/`: Cloudflare Worker plus Durable Objects, using PartyServer
   * `shared/`: types, tuning, game rules, simulation code used by both sides
* TypeScript strict mode, ESLint, no `any`. Small modules. No game logic in UI code.
* The server is authoritative. One Durable Object per farm, addressed by farm code (`idFromName`). Fixed tick of 20 Hz, running only while at least one player is connected.
* Networking budget (Cloudflare free plan). Incoming WebSocket messages count against a daily limit, and outgoing messages are free. So:
   * Clients send input only when it changes (key down, key up, aim updates throttled to at most 10 per second, and actions). Never send something every frame.
   * The server sends snapshots at 15 to 20 Hz, containing only entities that changed since the last snapshot.
   * Heartbeats no more often than every 5 seconds.
   * Show a debug overlay (toggle with F3) with FPS, ping, and messages sent per second.
* Client smoothing:
   * Predict the player's own movement locally and reconcile with the server smoothly (no visible snapping).
   * Interpolate other entities with a roughly 100 ms buffer.
* The server decides contested actions: two players grabbing the same dish, harvesting the same crop, or using the same stove.
* Persistence:
   * Save farm state to the Durable Object's SQLite storage at the end of each phase and every 30 seconds, not every tick.
   * On join or reconnect, send a full snapshot.
   * Identity is a random player token in localStorage plus a display name. No accounts.
* Lobby: create a farm to get a 6-letter code and a shareable link, and join with the code or link.
* Hosting: client on Cloudflare Pages, server on Cloudflare Workers, all on the free plan. No paid services of any kind.
* Testing:
   * Vitest for shared rules (pay decay, tips, streak, growth, cooking timers).
   * A Playwright test that opens two separate browser contexts against the local dev server, moves player 1, and checks that player 2 sees it.
   * A dev flag `?bot=1` that spawns a simple AI partner (follows, waters nearby crops, shoots nearby enemies) so either of us can test alone.
* Performance target: 60 fps on an ordinary laptop with integrated graphics.
   * Instanced meshes for crops, grass and repeated props.
   * One shadow-casting directional light with a tuned shadow camera.
   * Keep draw calls low and dispose of resources properly.
   * Add a graphics quality setting (shadows, outlines and post-processing on low/medium/high).

5. Art direction (this is what separates a real game from slop)

* One art family. Use Quaternius CC0 packs as the main source: crops, farm animals, nature, buildings, animated characters, monsters, and sci-fi pieces for later tiers. Use Kenney CC0 packs for UI icons and sound effects. Don't mix in assets from other styles. Credit both in a credits screen even though CC0 doesn't require it.
* If you can't download assets (for example, blocked network in a cloud session), stop and tell me exactly which packs to download, from which pages, and which folder to put them in (`client/public/assets/...`). Don't substitute primitive shapes and carry on.
* Look: stylized low-poly with soft cel shading (a 3-band toon ramp) and thin outlines. Define one palette of about 12 colors in `client/src/art/palette.ts`, and remap asset material colors to it so everything matches. Warm, saturated and friendly by day.
* Lighting:
   * A warm directional key light with soft shadows, a hemisphere fill light, and ACES tone mapping.
   * Light distance fog.
   * Bloom only on emissive things (stove flames, lanterns, turret lights).
   * Day, dusk and night each have their own color grading, blended smoothly. Night is cool blue moonlight with warm pools of light from lanterns and the kitchen.
* Ground: never a flat green plane. Subtle color variation, instanced grass tufts, tilled soil tiles that darken when watered, worn dirt paths between the kitchen, field, well and workbench.
* Characters:
   * Each player has a distinct outfit color.
   * Animations crossfade over 0.15 to 0.25 seconds and never pop.
   * Match movement speed to the walk and run animations so feet don't slide.
   * Show held tools in the hand, and a carry pose when holding crops or dishes.
* Camera:
   * Perspective 3/4 view at about a 50-degree pitch.
   * Smooth damped follow with a small look-ahead toward the aim direction.
   * Zoom out slightly at night.
   * No jitter.
* Readability:
   * Every interactable gets a hover outline and a small prompt.
   * Crop growth stages are unmistakable.
   * Dish states use clear colored rings.
   * Enemies have distinct silhouettes, and everything flashes white when hit.

6. Game feel (required: every action needs feedback)

* Every player action gets visual and audio feedback on the same frame.
* Harvest: squash-and-stretch pop, the crop arcs into the inventory, dirt particles, a satisfying sound with ±5% pitch variation.
* Watering: splash particles, and the soil darkens with a quick ease.
* Shooting:
   * Muzzle flash, a small recoil kick on the weapon model, projectile trails.
   * On hit: a white flash, slight knockback, small damage numbers.
   * On kill: a very short hit-stop (local-only visual effect).
* Screen shake: subtle and capped, with an on/off toggle in settings.
* Cooking: a sizzle loop while cooking, a ding when done, an alarm beep in the warning window, a puff of black smoke when burnt.
* Money: numbers count up when earned. The tip and streak bonus get a small celebration.
* UI motion: every panel and transition is eased (200 to 300 ms), and every button has hover and press states.
* Audio:
   * Kenney CC0 sound packs. Generate missing sounds with ZzFX if needed.
   * Ask me before choosing music, and only use CC0 or similarly free tracks.
   * A calm day track and a tense night track, crossfaded at dusk.
   * Separate volume sliders for music and effects.

7. UI and screens

* A custom-styled HUD that never looks like a default web page:
   * A friendly rounded display font (for example Fredoka or Baloo 2, both OFL; self-host the files) for headings, and a clean sans for numbers.
   * An 8 px spacing scale.
   * Panels with soft shadows and rounded corners.
   * Kenney icons.
* HUD contents:
   * A day clock arc showing the phase.
   * Money.
   * An order card with the dishes needed, a countdown to the van, and the current pay percentage once it's decaying.
   * A hotbar.
   * Partner health and status.
   * Stove status icons.
   * Ping markers.
* Screens:
   * A title screen with a 3D farm diorama and a slow camera orbit behind it.
   * Create farm and join farm.
   * Settings: volume, screen shake, graphics quality.
   * A morning summary: money earned, tips, crops lost, streak.
   * Shop and tech tree.
   * Credits.
* Never: emoji as icons, placeholder text, browser alert or confirm dialogs, unstyled default buttons.

8. Banned (if any of these appear, it's not done)

* A grey default background, unlit flat-colored materials, or primitive cubes and spheres as final art
* Assets in mismatched styles
* Objects floating above or sinking into the ground
* Sliding feet, popping animations, or snapping positions
* Z-fighting, harsh pure-black shadows, rainbow gradients
* Any console error or warning
* Magic numbers scattered through the code instead of in `tuning.ts`
* Features that half work. Finish one thing before starting the next.

9. Milestones
Work on one branch per milestone and open a pull request at the end of each one.

* M0, foundation:
   * Repo structure, tooling, lint, tests.
   * A deployed hello-world: the client on Pages connecting to a Durable Object that echoes messages.
   * The two-browser Playwright test passes.
* M1, core loop:
   * One crop: plant, water, harvest.
   * Both players moving and seeing each other smoothly.
   * Day and night cycle; slugs at night; the Seed Shooter; downing and reviving.
   * Persistence and the lobby.
   * Gray placeholder boxes are fine while building, but by the end of M1 the real art, lighting and camera are in. No gray boxes after M1.
* M2, cooking economy:
   * All three crops and all three dishes.
   * The van, pay decay, tips, streak, the morning summary and shop.
* M3, defense:
   * Crafting: byproduct ammo and the crop weapons.
   * Scarecrow Turret, tech tier 1, crows, the ping system.
* M4, polish:
   * The full game feel checklist (section 6), all screens (section 7), audio and music, settings.
   * A performance pass, and a check against everything banned in section 8.
* M5 and later: tech tiers 2 to 4 and new enemies, one at a time, only when I ask.

At the end of every milestone:

1. Run all tests.
2. Run the two-player Playwright test.
3. Capture screenshots of the day, the kitchen mid-cook, the night, and the HUD.
4. Look at the screenshots critically, as if you were reviewing a Steam game, and list at least 10 things that look or feel cheap. Fix the most important ones.
5. Update `docs/PROGRESS.md`.
6. Give me a short changelog, plus a list of exactly what my partner and I should playtest and what to watch for.

10. Working rules (copy these into CLAUDE.md)

* Read `docs/DESIGN.md` and `docs/PROGRESS.md` at the start of every session. Keep `PROGRESS.md` current, so a fresh session, local or cloud, can pick up where the last one stopped.
* Free and open-source only. Ask before adding any dependency not named in this brief. No paid services or API keys, except my own Cloudflare account. Never commit secrets.
* Don't expand scope. Good ideas go in `docs/IDEAS.md`. Start that file with these:
   * Grabbing a crow off a plant and throwing it.
   * A rare golden pest worth money.
   * Gamepad support.
   * Solo days.
   * Cosmetic hats.
* When a design choice is unclear, pick the simpler option, note it in `PROGRESS.md`, and keep going. Ask me only when the choice would be expensive to undo.
* Commit in small steps with clear messages.
* If something can't be checked in your environment (real GPU performance, how audio sounds, how it feels to play), say so plainly and give me a short checklist to test it myself.
* If skills for frontend design or UI animation are available in this session, use them for the HUD, menus and UI motion.
