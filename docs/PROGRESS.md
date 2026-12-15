# Progress

Last updated: 2026-12-15. Current stage: M0, foundation.

## Done

* Brief saved to `docs/DESIGN.md`.
* `CLAUDE.md`, `docs/PROGRESS.md` and `docs/IDEAS.md` created.
* Step 0 questions answered (see Decisions).

## In progress

* M0, foundation: repo structure, tooling, lint, tests, deployed echo hello-world, two-browser Playwright test.

## Next

* M1, core loop.

## Decisions

* 2026-12-15, name: "Farm Game" stays as the placeholder for now.
* 2026-12-15, where: all sessions run locally on the Mac.
* 2026-12-15, deploys: local `wrangler deploy`. The Cloudflare account exists.
* 2026-12-15, art: Quaternius confirmed as the main art family. If a slug or crow model is missing, show the closest options before using one.

## Known issues

* Checked 2026-12-15 on the Mac this was started on: Node 22 and git are installed. The GitHub CLI (`gh`) is not installed, and no Wrangler install or Cloudflare sign-in was found.
* quaternius.com answered a scripted request normally. kenney.nl refused one (HTTP 403), so the Kenney packs may have to be downloaded by hand. Actual pack downloads are untested for both.
