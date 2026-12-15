# Progress

Last updated: 2026-12-15. Current stage: M0, foundation.

## Done

* Brief saved to `docs/DESIGN.md`.
* `CLAUDE.md`, `docs/PROGRESS.md` and `docs/IDEAS.md` created.
* Step 0 questions answered (see Decisions).

## In progress: M0, foundation

Branch `m0-foundation`. Built, deployed and passing:

* Live game: https://farm-game-62o.pages.dev (client, Cloudflare Pages). Game server: https://farm-game-server.fairlead-studios.workers.dev (Worker plus one Durable Object per farm).
* `shared/` (tuning, message checks, movement), `server/` (20 Hz, sends changed players only), `client/` (Vite, Three.js, placeholder capsules).
* The address bar holds the farm code (`?farm=CARROT`), so the address is the invite link. A third player is turned away and gets in by itself once a seat frees up.
* F3 debug overlay: FPS, ping, messages sent per second, both positions.
* `npm run check` runs types, lint, unit tests and the two-browser test locally. `npm run test:live` runs the two-browser test against the deployed game.
* Independent code review done. Fixed: idle and silent players, message flooding, chosen connection ids, retrying a full farm, reconnect backoff, stuck keys after Cmd on a Mac.
* Playtest on the live game, 2026-12-15: steady 60 FPS, ping 45 to 80 ms. Smoothness and rejoining after losing Wi-Fi were not reported either way.

Still needed before M0 is finished:

* The M0 pull request on https://github.com/gussoJ/Farm-Game (public repo).

## Next

* M1, core loop.

## Decisions

* 2026-12-15, name: "Farm Game" stays as the placeholder for now.
* 2026-12-15, where: all sessions run locally on the Mac.
* 2026-12-15, deploys: local `wrangler deploy`. The Cloudflare account exists.
* 2026-12-15, art: Quaternius confirmed as the main art family. If a slug or crow model is missing, show the closest options before using one.
* 2026-12-15, hosting: a standard Cloudflare Pages project, as the brief says. Cloudflare now steers new projects to Workers, so this needed `--force` once, at creation. Serving the client from the game's own Worker would mean one deploy and one address; worth considering later.
* 2026-12-15, commits use the GitHub no-reply address, set in this repo's git config, because the repo is public. A fresh clone needs the same setting.
* 2026-12-15, idle cutoff: a player who does not move for 10 minutes is disconnected and comes back with a key press. The free plan covers about 28 hours of open farm a day across all farms (13,000 GB-s at 128 MB), so one forgotten tab would use most of it. From M1 on, count shop and kitchen actions as activity too.
* 2026-12-15, one root `package.json` instead of npm workspaces: simpler, and nothing is published separately.
* 2026-12-15, TypeScript pinned to 6.0 because typescript-eslint does not support 7 yet.
* 2026-12-15, packages the brief does not name but its tools need: typescript-eslint, @types/three, @cloudflare/workers-types, wrangler.

## Known issues

* Other movement steps at 20 Hz with simple easing. Prediction and the 100 ms buffer come in M1.
* A player whose connection dies without closing can hold their seat for up to 75 seconds. Their browser keeps retrying until it frees up. The player token in M1 should let them take it back at once.
* The two-browser test reads positions from the F3 overlay, so it would not notice a character that fails to draw.
* For a few seconds after a deploy, Cloudflare can still serve the old version.
* Checked 2026-12-15 on the Mac this was started on: Node 22 and git are installed. The GitHub CLI (`gh`) is not installed. Wrangler is a project dependency and is signed in to Cloudflare.
* quaternius.com answered a scripted request normally. kenney.nl refused one (HTTP 403), so the Kenney packs may have to be downloaded by hand. Actual pack downloads are untested for both.
