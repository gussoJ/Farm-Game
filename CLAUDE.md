# Farm Game (placeholder name)

**Every session: read `docs/DIRECTION.md`, `docs/DESIGN.md` and `docs/PROGRESS.md` first, before doing anything else.**

`docs/DIRECTION.md` is the owner's newer direction from 2026-12-17, word for word. Where it and the brief disagree, it wins. It is built phase by phase, and `docs/PHASE1.md` says how the current phase is built. Don't edit the direction.

`docs/HANDOFF.md` says where the work stands and what to do next, step by step. Read it right after those three, and follow it.

`docs/LONGTERM.md` is the owner's guide for long-term play, word for word, and `docs/ROADMAP.md` says which phase builds each part of it. Don't edit the guide.

`docs/DESIGN.md` is the original build brief, saved unchanged. Don't edit it. Decisions made since then go in `docs/PROGRESS.md`.

## Working rules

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
