# Progress

Last updated: 2026-12-15. Current stage: M0, foundation.

## Done

* Brief saved to `docs/DESIGN.md`.
* `CLAUDE.md`, `docs/PROGRESS.md` and `docs/IDEAS.md` created.
* Step 0 questions answered (see Decisions).

## In progress: M0, foundation

Branch `m0-foundation`. Built and tested on this Mac:

* `shared/` (tuning, message checks, movement), `server/` (Worker plus one Durable Object per farm, 20 Hz, changed players only), `client/` (Vite, Three.js, placeholder capsules).
* The address bar holds the farm code (`?farm=CARROT`), so the address is the invite link. A third player is turned away.
* F3 debug overlay: FPS, ping, messages sent per second, both positions.
* `npm run check` runs types, lint, unit tests and the two-browser Playwright test.

Still needed before M0 is finished:

* Cloudflare sign-in on this Mac, then `npm run deploy:server`.
* `client/.env.production` with `VITE_SERVER_URL=wss://<the deployed worker address>`, then `npm run deploy:client`.
* Two real computers playing on the deployed address.
* A GitHub repo, so the milestone can end in a pull request.

## Next

* M1, core loop.

## Decisions

* 2026-12-15, name: "Farm Game" stays as the placeholder for now.
* 2026-12-15, where: all sessions run locally on the Mac.
* 2026-12-15, deploys: local `wrangler deploy`. The Cloudflare account exists.
* 2026-12-15, art: Quaternius confirmed as the main art family. If a slug or crow model is missing, show the closest options before using one.
* 2026-12-15, one root `package.json` instead of npm workspaces: simpler, and nothing is published separately.
* 2026-12-15, TypeScript pinned to 6.0 because typescript-eslint does not support 7 yet.
* 2026-12-15, packages the brief does not name but its tools need: typescript-eslint, @types/three, @cloudflare/workers-types, wrangler.

## Known issues

* Other movement steps at 20 Hz with simple easing. Prediction and the 100 ms buffer come in M1.
* A player whose connection dies without closing can hold their slot until Cloudflare notices. The player token in M1 should let them take it back.
* Checked 2026-12-15 on the Mac this was started on: Node 22 and git are installed. The GitHub CLI (`gh`) is not installed, and no Wrangler install or Cloudflare sign-in was found.
* quaternius.com answered a scripted request normally. kenney.nl refused one (HTTP 403), so the Kenney packs may have to be downloaded by hand. Actual pack downloads are untested for both.
