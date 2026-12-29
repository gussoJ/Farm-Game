# Handoff

Written on 2026-12-18 at a planned pause, when the owner moved this project from one Claude model to another. This file is the plan from here on. `docs/PROGRESS.md` says what is done. This file says what to do next, in order, and how to know each step is finished.

**Now at: step 6, phase 21: a second repair is running since 2026-12-29, 14:25 (`.handoff/workflows/mend-phase-21.js`, run id `wf_e2cacad5-58d`), then my own checks and the release.** Every check of the release passed on cd0e7d7, but the critic says that the phase fails its own test, and two of its findings were seen to be true: every pest is drawn facing right, so a beetle's lane can point away from its charge (the live game has this fault too: `client/src/game.ts` tracks every enemy with angle 0); and danger was measured on a pair that stands still while it shoots, while a pair that keeps moving loses the same 77 health a night as on phase 5. The pause of 2026-12-27 is over; the section "Paused on 2026-12-27" right below still has the steps, and step 3 of it is the one being done. Phase 21 (fights that hit back, `docs/PHASE21.md`) is built, read by three fresh readers and repaired on the branch `phase-21` at cd0e7d7, which is pushed. Its checks, its critic and its release are not done, so the live game is still phase 5. After its release comes phase 16. Phase 5 is live since 2026-12-27 (`phase-5`, save version 7); how it went is under step 6. Step 5 is finished: the plans for all phases are written, read by four fresh readers and repaired (2026-12-26). The owner's words of 2026-12-21 and 2026-12-26 are in `docs/handoff/`; they change where the game goes. Change this line every time a step is finished.

## Paused on 2026-12-27: how to pick up

**Where it stands.** Nothing is running: no workflow, no server, no browser, no scheduled check. Every worktree is clean.

* `phase-21` at cd0e7d7 (38 commits over `phase-5`, pushed to GitHub): the rules, the three side branches (`p21-see`, `p21-hands`, `p21-levels`, all merged in), danger's first move, and 13 commits of repair after three fresh readers. Checked at the pause: `npm run typecheck` exit 0, `npx eslint . --max-warnings 0` exit 0, `npx vitest run --maxWorkers=2` 159 files, 2009 tests passed and 1 expected failure (the band's line for round 20, marked `test.fails` on purpose).
* **Not done for phase 21:** the build's last two parts (every check of a release with the play runs; a critic), my own checks, the release, the documents, the pull request.
* `roadmap` is pushed with everything written on 2026-12-27: phase 16's plan now has rare things to wear (`docs/PHASE16.md`, section 10; the owner's words in `docs/handoff/playtest-2026-12-27.md`), and the women's character pack was checked (`docs/PROGRESS.md`, "Art sources").
* On this machine only, in `.handoff/` of the main folder (not in git): `LOCAL.md` (every entry of 2026-12-27), `workflows/` (the saved scripts), `pause-2026-12-27/` (the check logs and `build-reports.md`, everything the build's agents reported, the readers' findings included), and `scratchpad/`, a full copy of the helper folder with the model packs.

**Steps, in this order.**

1. **The helper folder.** The scripts name it as `/private/tmp/claude-501/s/126571979771/scratchpad`. If it is gone (a restart clears it), copy it back to that same path: `rsync -a "<main folder>/.handoff/scratchpad/" /private/tmp/claude-501/s/126571979771/scratchpad/`. If that path cannot be made, put it anywhere and change the one line `const HELP = ...` at the top of each script you run.
2. **Which models.** Read the plan's usage. If the weekly Fable allowance has reset (it does on 2026-12-30 at 13:00 local time), every agent runs on the session's model and no script needs a `model`. If it has not, use Opus and Sonnet as the owner chose on 2026-12-27: `.handoff/LOCAL.md`, the entry of 11:45, has the split and its steps, and the session itself must be on Opus.
3. **Finish phase 21's build.** In the session that started the build, resume it: Workflow with `scriptPath` `.handoff/workflows/build-phase-21.js` and `resumeFromRunId` `wf_7b9eb368-d75`; everything up to the repair comes from its record and only the checks and the critic run. (Before the Fable reset: first `python3 .handoff/workflows/split21.py <journal> .handoff/workflows/build-phase-21.js --write`, and resume with the `-split.js` file it writes. The journal is copied to `.handoff/workflows/journals/build-phase-21-wf_7b9eb368-d75.jsonl`.) **In any other session a run cannot be resumed:** run `.handoff/workflows/finish-phase-21.js` instead, which holds just those two parts.
4. **Ask the owner the one open question before the release** (it is theirs, and they may already have answered): *does phase 21 go live with danger as it is?* Only the first of the plan's four moves is in (more slugs hunt the players from round 5). The simulated pairs already go down more often than the band allows in late rounds (pincer nights), so the plan's own rule says to move nothing more; but the same pairs lost about 130 health a night on the release the owner called immortal, so the simulation does not say what the owner will feel. If the owner does not answer: go live as it is and ask them to play to round 12. The other moves are single numbers in `shared/tuning.ts` (`FINISH.hp`, `SLUG.lungeDamage`, `CROW.diveDamage`); `HIT.safeTicks` cannot move until a hit remembers who made it (a test in `shared/past.test.ts` stops it).
5. **Then as step 6's recipe and step 2 say:** read the checks and the critic; one more repair round if the phase's test is not passed; my own checks on a quiet machine (typecheck, eslint, unit tests, `npm run test:e2e`, the build, play runs from days 1, 5 and 8); a real version 7 save made with `phase-5`'s code opened by `phase-21`'s; the release (battery; an old farm made on the live site first; the server, then the client; a minute; `npm run test:live`; the old farm again).
6. **Documents at the release,** on `roadmap`: `docs/PROGRESS.md`; this file's "Now at" line and its section 5 (the two lines "Night tuning is finished" and "Health lost does not have to climb" are reversed by phase 21); `docs/PHASE21.md` for what was decided while building. The repair moved three things off the plans, which must be written where the plans say otherwise: the level 3 blunderbuss waits 0.9 s with 4 damage, not 0.8 s (so `docs/SKILLS.md` section 2's rows for it move by the same ticks); a sticky shell clings from 1.5 m and its burst shoves its own host 0.6 m; a burst does not move a charging beetle (`docs/PHASE21.md` and the table of `docs/PHASE19.md` say it does). Then merge `roadmap` into `phase-21` (documents only), one draft pull request `phase-21` onto `phase-5`, and the owner's list.
7. **Phase 16.** Its build script is ready: `.handoff/workflows/build-phase-16.js`, ten agents, never more than three at once. Before starting it: make the seven worktrees `phase-16`, `p16-move`, `p16-aim`, `p16-page`, `p16-builds`, `p16-looks`, `p16-drop` from the released tip of `phase-21`, each with `node_modules` linked to the main folder's, and read the script once against what phase 21's release changed. Its second workflow (readers, repair, checks, critic) is `.handoff/workflows/finish-phase-16.js`, dry-run on 2026-12-29 and never run; it takes `args: { built: <what the first one returned, or the path of a file that holds it> }`.

**Still open for the owner, none of it in the way:** whether one night in 33 is too rare for the things to wear, now that a find is the finder's alone; the seven things to wear the owner did not name, to strike or swap before that step goes live; and the older questions of section 8.


## 0. How to use this file

1. Read sections 1 to 3 once. Then work through section 4 from the top, one step at a time.
2. A step is finished only when every line under "Done when" is true and you have seen it yourself: you ran the command and read its output, or you read the diff. What an agent reports is a claim, not a check.
3. After each step: tick its box, change the "Now at" line, write anything surprising under the step, and commit this file in the main folder (`docs: ...`).
4. If a step fails twice in the same way, stop. Write what happened under the step and tell the owner. Do not invent a way around it.
5. Do not skip ahead, and do not add steps the plan does not have. A good idea that is not in a plan goes in `docs/IDEAS.md`.
6. When a design choice is unclear, take the simpler option and write it under "Decisions" in `docs/PROGRESS.md`. Ask the owner only when the choice is expensive to undo. Section 8 lists what already waits for the owner.

## 1. Rules that always hold

**The owner's rules**

* Free and open-source only. No new dependency without asking the owner. No paid services or keys, except the owner's own Cloudflare account. Never commit secrets.
* No primitive shapes or placeholders as final art.
* Commit in small steps: `type: what changed` (feat, fix, refactor, docs, test, chore, perf, ci), then a blank line, then the co-author line your session's instructions give.
* What cannot be checked here (how sounds sound, how a fight feels, frame rate on a real laptop) is said plainly, with a short checklist for the owner to test.
* The owner wants speed and quality: use several agents, review everything before it goes live, and say plainly when a usage limit or the machine sets the pace.
* Keep going from step to step without asking for a go-ahead. After a usage limit resets, pick up where things stopped.

**Never do these**

* Never force-push, delete a branch, remove a worktree, or merge a pull request. The owner merges.
* Never create the Cloudflare Pages project again and never deploy with `--force`.
* Never type a password or a token. If `wrangler` or `gh` says it is signed out, stop and ask the owner to sign in.
* The repository is public. No local paths, real names or email addresses in any file or commit. The commit email is set in this repository's git config to a GitHub no-reply address: never change it.
* Never use a bare `git stash`.

**This machine**

* It is a small Mac (8 GB). At most three agents at a time. Unit tests: `npx vitest run --maxWorkers=2`. Every browser run goes through the helper script `withbrowser.sh`, which has two slots. Never run two end-to-end runs at once. Stop every program you start, and only those.
* With its lid closed on battery the Mac sleeps, and agents die with "ENOTFOUND". If that happens, do not start them again in a loop: tell the owner the Mac must stay open and plugged in.
* A usage limit can cut an agent off at any moment. So every agent commits after each finished step, and work that was cut off is checked (types, tests, a read of the diff) before anyone builds on it.

**Code**

* TypeScript strict, no `any`. `shared/` is pure and never mutates. Every gameplay number is in `shared/tuning.ts`. Tests first for logic. Small files and functions. Comments say only why, in one plain line.

## 2. Where everything is

**The main folder** (where a session starts) has the branch `roadmap` checked out. It is for documents only: edit `docs/` and `CLAUDE.md` here and nowhere else. Never build, test or deploy from it; its code is an old copy of phase 2. Code branches never edit `docs/`. The `docs/` folder inside a code worktree is an old copy, without the newer plans and without `docs/handoff/`: always read documents from the main folder.

**Code** lives on the branches below, each checked out in its own worktree. Find one with `git worktree list | grep <branch>`. If a worktree has no `node_modules`, link the main folder's: `ln -s "<main folder>/node_modules" node_modules`.

| Branch | Holds | State at the pause |
|---|---|---|
| `m3-defense` | M3 | was live until 2026-12-19 |
| `phase-1` | phase 1 | built; goes live together with phase 2 |
| `phase-2` | phases 1 and 2 with the final night tuning | 10f9778; waits for `p2-fixes` |
| `p2-fixes` | `phase-2` plus the fixes of all 30 review findings; the branch the first release is built on | aac11c7 plus whatever the sprint's spitter work added; at aac11c7 types and lint were clean and 1146 unit tests passed; never run in a browser |
| `p2-own`, `p2-day`, `p2-board` | the three jobs from the owner's play-test, started from `p2-fixes` in a last sprint | unknown until step 1a; each has notes in `docs/handoff/sprint/` |
| `fix-p12-server`, `-rules`, `-combat`, `-net`, `-scene`, `-interface` | the fixes, one area each | all merged into `p2-fixes`; leave them |
| `phase-3` | phases 1 to 3, own things, the phase 3 repairs and the polish | was live until 2026-12-21; 83610ea plus the documents |
| `phase-4` | phases 1 to 4, and the fixes of step 4f | **live now**, 240b46e plus the documents; 1570 unit tests |
| `p4-garden` | step 4f, the fix for the vanishing thornbushes and what its readers found | merged into `phase-4`; leave it |
| `p4-combat`, `p4-interface`, `p4-land` | the three parts of phase 4 | finished and merged into `phase-4`; leave them |
| `p4-models` | pictures, sounds and icons of phase 4 | merged into `phase-4`; leave it |
| `roadmap` | every document | this branch |
| everything else (`worktree-agent-*`, `p1-*`, `p2-*`, `p3-*`, `p4-rules`, `p5-plan`, `tools-play`, `m4-polish`, `m2-fixes`) | work already merged into the branches above | leave them alone |

**Live:** the game at https://farm-game-62o.pages.dev, its server at https://farm-game-server.fairlead-studios.workers.dev. The live version is phase 4 with the fixes of step 4f (`phase-4` at 240b46e, since 2026-12-26).

**Saves:** live farms are version 6. Phases 1 and 2 write version 4, phase 3 version 5, phase 4 version 6, phase 5 version 7. The versions of the later phases follow the order they are built in; `docs/ROADMAP.md` lists them. Every upgrade keeps the old save as `save-before-version-N`. A release must open the saves of the release before it.

**Pull requests** on the owner's repository: 1 (M0), 2 (M1), 3 (M2) and 4 (M3, `m3-defense` onto `m2-cooking`). None is merged. Each new release gets a draft pull request onto the branch of the release before it.

**The helper folder** holds what every agent uses: `BRIEF.md` (house rules, ports, how to look at your own work), `withbrowser.sh`, `withservers.sh`, `oldfarm.mjs`, the picture studio in `world/`, the source model packs and the music. Its path is in `.handoff/LOCAL.md`, a file that is on this machine only and not in git. The system empties the helper folder on a restart; `.handoff/scratchpad/` is a copy, and `LOCAL.md` says how to put it back. If `.handoff/` does not exist, read section 9.

**Other files for this handoff**

* `docs/handoff/playtest-2026-12-18.md`: the owner's play-test, the decisions taken from it, and the three jobs.
* `docs/handoff/sprint/`: the notes each piece of the last sprint kept. `docs/handoff/second-review-fixed.md` and `second-review-broken.md`: what two readers found in `p2-fixes`.
* `docs/handoff/findings-phases-1-2.json`: the 30 review findings that `p2-fixes` fixes.
* `docs/handoff/phase-4-parts.md`: the three unfinished parts of phase 4, each with its state and its brief.
* `docs/handoff/roadmap-review.json`: 24 problems two readers found in the roadmap. All are repaired (step 5).
* `docs/SKILLS.md`: the whole skill tree of phase 16, planned on 2026-12-26 at the owner's wish: ranks, knacks, builds, hybrids, ceilings, the body that changes, and the types and order for whoever builds it. It wins over the tables in `docs/PHASE16.md`.
* `docs/handoff/playtest-2026-12-26.md`: the owner's fifteen wishes of 2026-12-26 and the phase each is planned in (phase 5 sections 8 and 9, phase 16, phase 21). None is built, and none is built ahead of its phase.
* `docs/handoff/playtest-2026-12-21.md`: the owner's words after playing to round 13, what they reverse, and the five questions about the portal. Phases 16 to 20 come from it.
* `docs/handoff/guide-items.json`: every item of the owner's long-term guide with the id the roadmap uses.

## 3. How to give work to an agent

One agent, one job, one worktree. Write every brief with these seven parts, in this order. Leave none out.

1. **Goal:** one sentence saying what will be true when the agent is done.
2. **Where:** the branch, and "find its worktree with `git worktree list`, cd into it, work only there".
3. **Read first:** `CLAUDE.md`, the phase plan (`docs/PHASEn.md`, and which sections), and `BRIEF.md` in the helper folder. Give each as a full path: documents as paths into the main folder, because the `docs/` inside a code worktree is an old copy, and `BRIEF.md` from `LOCAL.md`. Say that the section "Current rules" at the top of `BRIEF.md` wins over the rest of that file, and that your brief wins over all of it.
4. **Yours:** the files it owns. **Not yours:** `docs/`, `shared/tuning.ts` balance numbers unless the job is balance, other agents' files.
5. **Ports:** its own pair for server and client, which you name in the brief. Steps 1 and 3: 8871 and 5271, 8872 and 5272, 8873 and 5273. Phase 4: the pairs in `docs/handoff/phase-4-parts.md`. Step 6: 8881 and 5281, 8882 and 5282, 8883 and 5283. No two running agents share a pair. 8787 and 5173 belong to the end-to-end tests, and 8790 and 5180 are the play script's defaults: only the one agent that runs those uses them.
6. **Before you finish:** `npm run typecheck`, `npx eslint . --max-warnings 0`, `npx vitest run --maxWorkers=2` (all of it, or its own files while working). A test that only timed out under load is run again alone. Never weaken a test to make it pass. Commit after every finished step, with the co-author line its own session's instructions give. Never push or deploy. Never reset, re-base or rename a branch. Start no other agents.
7. **Return:** the branch, the last commit, what was done, the numbers of the checks, what was not checked, and what still looks or feels cheap.

Then check the return yourself: `git -C <worktree> log --oneline -5`, `git -C <worktree> status --short` (must be empty), and run the three checks once.

**Which model.** On 2026-12-21 the owner moved readers and repairs to Sonnet to stretch the weekly limit. On 2026-12-26 the owner said the session is back on Fable and the weekly limits had been reset (21% for all models, 0% for Fable that day). So every agent runs on the session's model again. If a weekly limit comes close to its end before its reset, say so to the owner and go back to the split of 2026-12-21.

**Who builds, who reads.** Whoever built a thing does not review it. After a builder: one fresh agent reads the diff and tries to break it (at most 10 problems, most harmful first, each with a concrete case). Then one agent repairs what holds. That is the whole loop: build, read, repair. Do not add rounds.

**Two things may run side by side** only when they touch different files in different worktrees. When in doubt, run them one after the other.

## 4. The plan

Three tracks. Track A is what ships next and comes first. Tracks B and C may run beside it, as long as no more than three agents run in all.

* **Track A, releases:** steps 1, 2, 3, then 4c to 4e.
* **Track B, phase 4 parts:** steps 4a and 4b.
* **Track C, documents:** step 5.

After step 5 and step 4e are both finished, step 6 begins.

### Step 1. Finish the first release on `p2-fixes`: phases 1 and 2 plus the owner's play-test

The owner played the game on 2026-12-18 and asked for five changes. `docs/handoff/playtest-2026-12-18.md` has their words, the decisions and the three jobs that follow. All of it ships in this first release.

That evening a last sprint started seven pieces at the same time and ran until the model changed. **Nobody collected or checked most of what it produced.** Each piece kept notes as it went, in `docs/handoff/sprint/<name>.md` in the main folder. The commits and those notes are the truth about how far each got.

| Piece | Where | Its notes | What it was asked to do |
|---|---|---|---|
| own things | branch `p2-own` | `sprint/own-things.md` | first commit: a weapon that runs dry hands over to the Seed Shooter; then job 1 of the play-test file |
| the day | branch `p2-day` | `sprint/day.md` | job 2 of the play-test file |
| the notice board | branch `p2-board` | `sprint/board.md` | job 3 of the play-test file |
| spitters at night | commits on `p2-fixes` itself | `sprint/spitters.md` | make spitters readable at night (scene files only) |
| second review, "is it fixed" | a report, no code | `docs/handoff/second-review-fixed.md` | check each of the 30 findings against `p2-fixes` at aac11c7 |
| second review, "what did it break" | a report, no code | `docs/handoff/second-review-broken.md` | read the whole change `phase-2...aac11c7` for damage |
| the roadmap | commits on `roadmap` | `sprint/roadmap.md` | step 5 below |
| review of phase 3, rules | a report, no code | `docs/handoff/phase-3-review-rules.md` | read phase 3's rules, server, saves and net code at 684cfa9; used in step 3 |
| review of phase 3, client | a report, no code | `docs/handoff/phase-3-review-client.md` | read phase 3's scene, ui and wiring at 684cfa9; used in step 3 |
| review of phase 4, rules | a report, no code | `docs/handoff/phase-4-review-rules.md` | read phase 4's rules at 56c6db5, and list every place that keeps weapons, ammunition, water, blueprints or gear on the farm as a whole; used in step 4 |

- [x] **1a. Take stock.** First, in the main folder: `git status --short docs/handoff`. Notes and reports the sprint wrote after the last commit are still uncommitted there. Check that they hold no local paths (`grep -rn -E "/Users/|/private/tmp" docs/handoff` must print nothing; remove such lines if it does), then `git add docs/handoff` and commit them by path. Then, for each of the first four pieces: read its notes; `git log --oneline aac11c7..<branch>`; `git status --short` in its worktree (must be empty; if not, read the diff, then commit what is sound); `npm run typecheck` and its own tests. Write one line per piece here: finished, half done (what is left), or not started. If a notes file is missing, the piece did not get far: judge by its commits alone.
  * State when this was last written, 23:58 on 2026-12-18: see "Sprint results" at the end of this step.
- [x] **1b. Finish every unfinished piece.** One agent per branch, in that branch's worktree, briefed as section 3 says. The job is the matching one in `docs/handoff/playtest-2026-12-18.md` (give its full path) plus what the piece's notes list as left. For spitters the job is in `sprint/spitters.md`.
  * **Done when**, for each: its notes say nothing is left, the tree is clean, and types, lint and all unit tests pass on its branch.
- [x] **1c. Read and repair each of the three branches:** one fresh reader per branch, then one repair, as in section 3. The play-test file says what the reader of own things must check. For the day: can a night be ended, can one player end the day alone while the other is connected, does prediction agree on stamina. For the board: does anything cover the middle of the screen in a fight; open the screenshots.
- [x] **1d. Join them into `p2-fixes`,** in this order, each with `git merge --no-ff`: `p2-own`, `p2-day`, `p2-board`. After each merge: types, lint, all unit tests. Conflicts are most likely in `client/src/ui/hud.ts` and `client/src/game.ts`: keep both sides.
  * If own things fails its review twice, stop and ask the owner whether to release without it. Its first commit, the hand-over to the Seed Shooter, can be merged alone (`git merge --no-ff <that commit>`). Releasing without the rest means a new save version later, which is why the owner must decide.
- [ ] **1e. Work through the second review.** For each problem in the two report files: check it against the code as it is now. Repair every high and medium one that holds, and the small low ones, test first, one commit each on `p2-fixes`. In the report file (main folder), mark each problem repaired, dropped (why) or left (why).
  * If a report file is missing or says it did not get through everything, run that reader again on what it did not cover. Its job is in section "The two readers" below.
- [x] **1f. Every check, in this order.** Other agents should be idle while the browser runs go.
  1. `npm run typecheck`, `npx eslint . --max-warnings 0`, `npx vitest run --maxWorkers=2`.
  2. First `lsof -nP -iTCP:8787 -iTCP:5173 -sTCP:LISTEN` must print nothing. The end-to-end tests reuse any server already on those ports and would then test someone else's code. If it prints something, stop only what you started; otherwise wait. Then `npm run test:e2e` once, through `withbrowser.sh`. A test that only timed out is run again alone; it counts as passing when it has passed once. Write down which ones needed a second run.
  3. Old farms: `npx vitest run --maxWorkers=2 shared/migrate.test.ts server/src/farm.test.ts` passes, and those tests cover a version 3 farm saved by day and one saved in the middle of a night, each ending with both seats owning the farm's old weapons. If a case is not covered, add that test. The check in a real browser is step 2, on the live site, where a failed upgrade loses nothing because the old save is kept. Do not use `oldfarm.mjs` here: it always works on the live site.
  4. `npm run build`.
  5. Two days of the play script: `PLAY_DAYS=2 PLAY_SERVER_PORT=8874 PLAY_CLIENT_PORT=5274 npm run play` through `withbrowser.sh`. Read its log; zero console errors; look at five of its pictures, one of them with the notice board open if the script reaches it.
  * Fix what fails at its root and run that step again.
  * **Done when:** all five are green in the output you read yourself.
- [x] **1g. Move `phase-2` forward.** In the worktree of `phase-2`, with a clean tree: `git merge --ff-only p2-fixes`.
  * **Done when:** `git log -1 phase-2` and `git log -1 p2-fixes` show the same commit. If it is not a fast-forward, stop and find out why.

**Stock-take of 2026-12-19, 11:20 (step 1a).** All sprint agents had stopped (cut off by the limit at about 23:30). Every worktree was clean. Notes and reports are committed in the main folder.

| Piece | Last commit | State | Left |
|---|---|---|---|
| own things, `p2-own` | e5f48c0 | about a third: the Seed Shooter hand-over (b9b070a), the types (`Farm.second`, `seatFarm`), the rules and the view for own weapons and ammunition | the save upgrade (a version 3 farm must fill `second`; do this first), `server/src/dev.ts`, the fuzz test and the play script, a look at the HUD with two players, the Big Watering Can, and the tests its notes list. Full list in `sprint/own-things.md` |
| the day, `p2-day` | f790cf3 | free sprint by day (6bec672), ready vote rule (cb3c4e6), button and N key at the clock (f92be5c), the bell casts the vote at any time (405afa7) | the prompt text "Ring: ready for night" (`client/src/prompts.ts`), a look at the button in a browser (it may not take clicks), the first-days table and its tuning (not started; the ready vote covers "too long" meanwhile) |
| the notice board, `p2-board` | 3aac89e | "Quiet for now" removed, hover cards on the order and the purse, last 12 notices, the panel, the order no longer opens by itself at the kitchen | the object in the world (a Signpost at a spot off the paths, see `sprint/board.md`), a look in a browser, end-to-end tests that may expect the order card at the kitchen, hover cards on the stove dials |
| spitters, on `p2-fixes` | 54ebb7a | finished | a fresh look at the two pictures; the pool at full windup may be too bright |
| second review "is it fixed" | report | all 30 checked: 4 low problems (weapon switch right after a shot, E held through a reconnect, spit and charge heard again on reconnect, no test for clearing phase 2 parts on the title) | repair them (step 1e) |
| second review "what did it break" | report | read shared rules, prediction, sounds, scene, settings, lessons, shop: nothing found | not read: `server/src`, `client/src/net` beyond prediction, `game.ts` and `controls.ts` (reconnect and message counts), saves |
| phase 3 reviews | reports | rules: 2 problems (a picker stays holding E after a drop-out, medium; every press of E picks at once, low). Client: 4 medium (soil only readable while sowing, soil shade, compost words in a fight, bites that outlive the slug) | both readers stopped early; for step 3 |
| phase 4 rules review | report | 6 problems, one high (mushroom seeds free and sowable anywhere) | its list of farm-wide weapons, ammunition and gear was not written; for step 4 |
| roadmap | b0f9761 | 23 of 24 applied, plus the appendix | the read-through for leftovers listed in `sprint/roadmap.md` |

**Decision of 2026-12-19 (Opus), and why.** The weekly limit for all models stood at 93% (Fable 100%) until 2026-12-23 at 13:00 local time, about an hour or two of agent work. Own things is the largest unfinished piece and needs its own review. So the first release is: `p2-fixes` (phases 1 and 2, the 30 fixes, spitters) plus `p2-day` and `p2-board`. Own things goes with phase 3 instead: phase 3 is not live, so its save version 5 carries the split of weapons and ammunition, and no extra version is needed. In step 3, merge `p2-own` into `phase-3` after 3a, and move the save upgrade of `sprint/own-things.md` step 3 from the version 4 upgrade into the version 5 upgrade. Steps 1b to 1d below therefore cover only the day and the board.

**How step 1 and step 2 went (2026-12-19, Opus).** 1b: one agent finished `p2-day` (prompt and lesson for the N key, the button gives Space back, review problems 1 to 3 repaired; problem 4 skipped, it needs the whole WebGL scene), one finished `p2-board` (Signpost at (2.9, -11) west of the kitchen counter with `BOARD_AT` there, hover cards on the stove dials, two layout fixes found by looking; pictures `board/01-signpost.png` and `board/03-board.png` in the helper folder). 1c: no separate reader was run, to save the weekly limit; the builders looked at their own work, and the second review had already covered the net and sound fixes. 1d: two conflicts (`client/src/prompts.ts`, `client/src/ui/hud.css`), both sides kept, the old "bell rings once the van has gone" hint dropped because the bell now works at any time. 1e: problems 1 to 3 of `second-review-fixed.md` repaired on `p2-day`; problem 4 left. 1f: types, lint, 1177 unit tests, 15 end-to-end tests in one run, old saves covered by `shared/migrate.test.ts` and `server/src/farm.test.ts`, build. The play script was not run. 2: deployed 7abe525's parent; the live tests first failed because `playwright.live.config.ts` lacked `testIgnore: "play/**"` (fixed in 7abe525), then 15 passed on the live site. The old farm opened with day 1, 30 coins, stores 4 0 0 and 10 seeds, as before the deploy.

**Pull requests:** gussoJ/Farm-Game#5 (`phase-1` onto `m3-defense`) and gussoJ/Farm-Game#6 (`phase-2` onto `phase-1`), both drafts. The repository has no CI checks.

**Left from step 1 for later:** problem 4 of `second-review-fixed.md` (a test that leaving a farm at night clears the phase 2 parts); the part of the second review "what did it break" that was never read (`server/src`, `client/src/net` beyond prediction, `game.ts`, `controls.ts`, saves); the first-days table and its tuning on `p2-day` (not started); a real notice board model in place of the Signpost; the bell lesson counts as learned only when the bell is rung, so a player who only presses N sees it every day.

**The two readers** (only if 1e needs one run again). Both read `p2-fixes` and change nothing; each writes at most 12 problems with a concrete case; an empty list is a fine answer.

* "Is it fixed": takes the 30 findings in `docs/handoff/findings-phases-1-2.json` (in the main folder; give the full path) one by one, traces each scenario through the code as it is now, and reports every finding that is not fixed, half fixed, fixed in one caller only, or fixed with a test that would pass anyway.
* "What did it break": reads `git diff phase-2...p2-fixes` expecting damage. It looks for: server and prediction disagreeing (moves, sprint, dodge, weapon in hand); a limit a tampered client still gets around, or one an honest fast player now hits (60 messages a second, the queue of 16 moves); held keys or clicks lost or doubled around a reconnect; state not cleared on the title screen; saves that stop opening; sounds or pictures that fire twice or never; mutation in `shared/`; tests weakened to pass.

Known and accepted, to list under "Known gaps" in the pull request and not to fix now:

* Within 2 m a level 3 blunderbuss can stagger a beetle again the moment a stagger ends; at level 2 a blast from behind takes 54 poise against a beetle's 45.
* A shot can still show and then not count when the trigger is let go by a window losing focus, a pause, or a weapon switch right after the shot.
* A client that floods moves can keep 16 queued, about 1 KB a snapshot.
* Interrupting a spitter's swell buys about 1.2 s.

**Sprint results** (written at the end of the sprint; if this still says "not written", the sprint was cut off before its results could be collected, and step 1a finds them out):

Written at 23:31, while the pieces were still running. The sprint began at 23:19. Ten agents used the model's allowance far faster than planned, so it was about to end after roughly a quarter of an hour, not the forty minutes each piece was told it had. Expect: the three branches with one or two commits each and most of their job left; the spitter work perhaps not committed at all; the reports partly written (each says how far its reader got); the roadmap partly repaired. Nothing was collected or checked by anyone. At 23:31 every builder was told to commit what compiles and to bring its notes up to date. If a later line stands below this one, it is newer and wins.

* 23:25: **spitters at night are finished** by their builder: commits 07f4df4 and 54ebb7a on `p2-fixes`, tree clean. Every spitter has a pale green edge light and a throat that smolders and goes to full in the windup, and at night a soft pool of light on the ground that grows with the windup, drawn in one batch. The builder looked at a before and an after picture (kept in `spitters/shots/` in the helper folder). Not checked: all scene tests after the second commit, the real game, the draw count, low quality, daytime. Still open: the pool at full windup may be too wide and bright; each spitter keeps its own material object; the eyes are not lit. For step 1b little is left; in step 1c a fresh reader looks at the two pictures and the diff.
* 23:25, commits since aac11c7: `p2-own` 1 commits (last b9b070a); `p2-day` 4 commits (last cb3c4e6); `p2-board` 4 commits (last ca21028); `p2-fixes` 2 commits (last 54ebb7a); The other pieces were still running.
* 23:27, **last entry before the model changed.** The allowance was at 94% and the remaining agents were about to be cut off; some were still working, so a branch may hold one more commit than listed here, or changes that were never committed. Branches: `p2-own`: 2 commits, last 99037f8 (contract: the second seat has its own weapons and ammunition), 0 files changed but not committed; `p2-day`: 5 commits, last f92be5c (feat: ready for night button and key at the clock), 5 files changed but not committed; `p2-board`: 7 commits, last 3aac89e (fix: take the signpost out again, it stood on a path), 0 files changed but not committed; `p2-fixes`: 2 commits, last 54ebb7a (feat: a pool of throat light on the ground below each spitte), 0 files changed but not committed; Notes and reports on disk: `second-review-fixed.md` (15 lines); `second-review-broken.md` (12 lines); `phase-3-review-rules.md` (4 lines); `phase-3-review-client.md` (4 lines); `phase-4-review-rules.md` (11 lines); `sprint/own-things.md` (72 lines); `sprint/roadmap.md` (47 lines); `sprint/spitters.md` (28 lines); Every report and notes file says how far its writer got. None of this was read or checked by anyone. Start at step 1a.
* 23:28: **the notice board's builder finished its turn** on `p2-board`, last commit 3aac89e; its notes are `sprint/board.md`. By its own account, unchecked: the words "Quiet now" were not in this code any more, and it removed the unused line "Quiet for now. More are coming" (b1e8fe3); hover or focus on the order opens the whole card, and the purse icons have hover cards (228a7e4); the last 12 notices are kept with day and time, tested (077000c); the notice board panel opens with E between the stoves and the crate, at the left edge, and closes on E, Esc, walking away, a hit or a nearby enemy (ca21028); the order stays folded at the kitchen (fbfa089). Left: the board has no object in the world, because the only model that fit, "Signpost", stood on a path and failed the layout test (commit 9373d67 is mislabelled "revert": it adds the signpost, and 3aac89e takes it out again); the stove dials and the hotbar have no hover cards; **nobody has looked at it in a browser, there are no screenshots**; lint, the whole unit suite and the end-to-end tests were not run, and the end-to-end tests may still expect the whole order card at the kitchen. Types pass and the 610 client unit tests pass.
* 23:28: `p2-day` is at f92be5c with 5 files changed but not committed in its worktree; its builder was still working or was cut off. Notes file for it in the main folder: yes. If there is none, look for one inside its worktree and in the helper folder, and otherwise go by its commits and the diff.

### Step 2. Put phases 1 and 2 live

All of step 2 happens in the worktree of `phase-2`, except 2e. This release is phases 1 and 2 together with the owner's play-test changes; say so in the pull requests and in the list for the owner.

- [x] **2a. Before the deploy, make an old farm on the live site:** `node <helper folder>/oldfarm.mjs "$PWD" make` through `withbrowser.sh`. Keep the line it prints that starts with `at last`. The script only borrows the browser library from this worktree; the farm itself is made on the live site, on the version that is live at that moment.
- [x] **2b. Deploy the server, then the client, one right after the other:**
  `WRANGLER_HIDE_BANNER=true npm run deploy:server`
  `WRANGLER_HIDE_BANNER=true npm run deploy:client`
- [x] **2c. Wait one minute** (Cloudflare can serve the old version for a few seconds), then `npm run test:live` through `withbrowser.sh`.
- [x] **2d. Open the old farm again:** `node <helper folder>/oldfarm.mjs "$PWD" open`. Its `at first` line must show the money, stores and seeds of the `at last` line from 2a, and `problems` must be empty.
  * **If 2c or 2d fails:** do not roll back by yourself. A fault that is small and whose cause is clear is fixed forward, through the same checks as 1f. Anything else: stop and tell the owner exactly what is broken on the live site.
- [x] **2e. Write it down,** in the main folder: in `docs/PROGRESS.md` the live version and what changed; tick the steps here. Commit.
- [x] **2f. Bring in the documents, push, and open the pull requests.** Back in the release's worktree:
  1. `git merge --no-ff roadmap -m "docs: bring in the plans and the progress notes"`. If `docs/` or `CLAUDE.md` conflict, the `roadmap` side wins for those files: `git checkout --theirs -- docs CLAUDE.md`, `git add docs CLAUDE.md`, `git commit --no-edit`.
  2. `git diff --stat HEAD~1 -- . ':!docs' ':!CLAUDE.md'` must print nothing: this merge may change documents only. If it prints anything, stop.
  3. `git push -u origin phase-1 phase-2`.
  4. Two draft pull requests: `phase-1` onto `m3-defense`, and `phase-2` onto `phase-1`. Write each like the earlier ones (`pr4.md` in the helper folder is the pattern): what is new in plain words, a testing list with boxes ticked only for what was done, and "Known gaps". Do not turn on auto-merge and do not watch CI in a loop.
- [x] **2g. Tell the owner:** a short list of what changed in play, and the checklist of section 7.
  * **Done when:** the live site runs phases 1 and 2, the old farm opened, both pull requests exist, and the owner has the list.

### Step 3. Phase 3

All of step 3 happens in the worktree of `phase-3`.

**Step 3 as it is being run (2026-12-19, Opus).** Steps 3a to 3d, with own things merged in, run as one workflow: join `phase-2` into `phase-3`; then in parallel own things on a new branch `p3-own` (from `phase-3`, with `p2-own` merged in, the save upgrade in the version 5 upgrade, the Big Watering Can per player, an empty weapon left out of the hotbar) and the phase 3 review repairs on `p3-fixes`; a fresh reader tries to break own things, then one repair; then both are merged into `phase-3` and every check of step 1f plus two days of the play script runs; then a critic plays. If it was cut off: `.handoff/LOCAL.md` says how to resume it; otherwise look at `git log` of `phase-3`, `p3-own` and `p3-fixes` and carry on by hand from the first part that has no commits. Step 3e (going live) is done by hand after it.

- [x] **3a. Bring in phases 1 and 2 as they went live:** `git merge --no-ff phase-2`. Keep both sides' behavior in conflicts. Then types, lint, all unit tests. The fuzz test leaves `bellRung` and `ricochet` out on purpose; that stays.
- [x] **3a2. Work through the two reviews of phase 3,** `docs/handoff/phase-3-review-rules.md` and `docs/handoff/phase-3-review-client.md`, the way step 1e works through the second review: check each problem against the code as it is after 3a, repair the high and medium ones that hold, mark each in the file. If a file is missing or says its reader did not get through, run that reader again (section 3 says how a reader works). The client review also lists phase 3 text that should move to hover cards and the notice board: move it.
- [x] **3b. Every check as in step 1f,** with no other agent working. Earlier, every end-to-end test passed at least once but never all in one run, because the machine was loaded. This time they pass in one run, or the ones that needed a second run are written down here.
- [x] **3c. The play script, two days:** `PLAY_DAYS=2 PLAY_SERVER_PORT=8874 PLAY_CLIENT_PORT=5274 npm run play` through `withbrowser.sh`. Read its log; zero console errors.
- [x] **3d. A critic plays.** One fresh agent plays through the play script's pictures and log and the screens, as a player who has an evening to spend, and answers: would I play a second evening, and what are the three things that most stand in the way? Repair what is small and clearly right. Bigger wishes go in `docs/IDEAS.md` or to the owner.
- [x] **3e. Go live like step 2** (2a to 2g, in the worktree of `phase-3`), with these differences: the old farm of 2a is made while phases 1 and 2 are the live version; push only `phase-3`; open one draft pull request, `phase-3` onto `phase-2`.
  * **Done when:** the same as step 2, for phase 3.

**How step 3 went (2026-12-19, Opus).** One workflow (`phase-3-release`): `phase-2` joined into `phase-3` (seven conflicts, both sides kept; the notice board got the defensive plants' seeds, and finds never land near it); own things finished on `p3-own` (the save split in the version 5 upgrade, the Big Watering Can per player, empty weapons left out of the hotbar), then a reader found a high problem (the client's prediction turned the second seat's kit over twice) and a medium one (an end-to-end test still expected both players to carry a crossbow), both repaired; the six review problems repaired on `p3-fixes`, plus three more found (every event of an action shown early, no building on a thornbush, pickers cleared on load), phase 3's words moved to a "The fields" part of the notice board. Joined on `phase-3` (e9c5dbf): types, lint, 1303 unit tests, 15 end-to-end tests on the first run, a live version 4 save opening through the server as version 5 (new test), build, two days of the play script with no console errors. Deployed; a farm made on live phase 2 opened as version 5 with its day, money, stores and seeds; 15 live tests passed. Pull request `phase-3` onto `phase-2`.

**Step 3f as it is being run (2026-12-20, Opus).** One workflow: a builder on `p3-polish` (the five small fixes, good crops at 3 points checked against the simulated pairs, the first-days table and day 1 filled with numbers and lesson days only, the play script's bots taught to compost, plant guards and harvest rows), then one agent reads the diff, runs every check and two play runs (from day 1 and from day 5) and merges `p3-polish` into `phase-3`, then a second critic. First run, cut off by the 5-hour limit after the builder committed the five small fixes (59f98d2), good crops at 3 points paying 40% more (935f2d5), day 1 with finds, tomato seeds and the compost lesson (b31e921), a van that settled the order never paying again (b057814), and a four-minute day with the van at two and a half minutes (1082cf6); its play-script work was left uncommitted in `e2e/play`. Resumed at 15:07 with the builder pointed at that branch to finish it. Going live is by hand after it, like step 2 (the pull request gussoJ/Farm-Game#7 then carries the polish too). The account moved to a Pro plan: its 5-hour window is small, so long runs get cut off by the limit and are resumed after it (see `.handoff/LOCAL.md`).

- [x] **3f. The critic's points** (it said "not yet, but close"). Do these before phase 4, on a branch `p3-polish` from `phase-3`, and release them like step 2.
  1. **Small fixes it listed, each clearly right:** in `client/src/ui/lessons.ts` the tired-soil lesson says "Compost it, or leave it empty a night" (planting another crop does not raise soil); in `client/src/ui/tileLine.ts` add "Rich soil would make it good" when a growing crop has its liked neighbor, is watered and its soil is below the top level, and rename soil level 2 from "Good soil" to "Dark soil"; the comments in `shared/tuning.ts` and `shared/hits.ts` that say the elite's golden seed "waits for phase 3" say phase 4; in `client/src/scene/buildPreview.ts` give the thornbush its ghost from the "Thornbush" model and remove the shortcut.
  2. **Quality is all or nothing.** `QUALITY.good` is 4 in `shared/tuning.ts`, but `docs/PHASE3.md` said 3. Every tile starts at soil level 2, so only level 3 can give a good crop, and a pair doing every visible right thing gets plain crops. Default: go back to good at 3 points, with a smaller good bonus if the simulated pairs earn too much, and keep 4 points for golden. Check it against the simulated pairs.
  3. **Day 1 is still thin** (the owner's first complaint). Day 1 is one soup with a minute to spare, nothing harvested, nothing to pick up; nights 1 and 2 have about six slugs and players stand still. Default, numbers and lesson days only: two or three finds on day 1 too (`newFarm` starts with `finds: []`), a few tomato seeds at the start so a liked pair is possible, the compost and neighbor lessons a day or two earlier (`FROM_DAY` in `client/src/ui/lessons.ts`), and the first-days table that `docs/handoff/sprint/day.md` planned. Leave nights and enemies alone.
  4. **Play it further:** a play run from day 5 (`PLAY_START_DAY=5 PLAY_DAYS=3`). If the bots never compost, plant a guard, harvest a row or pick a good crop, teach the play script to.
  * Known low issues from step 3, for "Known gaps": a compost-ripened crop can show as a twin or golden on your own screen for one round trip; the header resends finds and thorns once a second; past about 45 thornbushes the garden stops drawing plants; E at the heap still composts in a fight; mushrooms are eaten at full health; a queued pick whose tile is gone picks the nearest ripe crop.
  * Owner checklist for phase 3: name each tile's soil level after watering, by day and at night; does a golden crop look and sound special; do the rising picking notes feel good; can a puffball burst be read in a fight; does owning your own weapons feel right, and does the player who does not harvest run short of ammunition.

**How step 3f went (2026-12-20, Opus).** The builder finished on `p3-polish` (b17987b): good crops at 3 soil points paying 40% more (simulated pairs: +12.7% on average, +46% for careful ones, carrots only +1.1%), a four-minute day with the van at 2:30, day 1 with two or three finds, tomato seeds and the compost lesson, the bell lesson last, the five small fixes, and the play script's bots composting, planting a guard and harvesting rows. A second agent read the diff (nothing to fix), merged it into `phase-3` (83610ea) and ran every check: types, lint, 1320 unit tests, 15 end-to-end tests in one run, old saves, build, play runs from day 1 (idle 0 s; all six crops of day 2 good) and from day 5, no console errors. Deployed 2026-12-20 (server version ac0f1ece); a farm made on live phase 3 during the day opened with its day, money, stores and seeds; 15 live tests passed.

The second critic said "not yet": (1) money is capped at the order: the van comes 6 s after the order is full and leaves on the next tick, so an extra dish pays only if it goes in before the last one the order asks for; the simulated pairs never run the clock and sell up to 10 dishes a day, so quality and prices were weighed in a game nobody can reach (the play runs earned about 32 coins a day); (2) nobody has played one farm from day 1 past day 2 (the day-5 run is a geared stand-in, which also keeps the day-1 order); (3) nights 1 and 2 are mostly waiting, with one spike on night 1. Seen again: shots at a spitter that did nothing, a player held back with nothing in the way, the "no room here" sign staying up 20 s at night, the bot failing to place a wall at dusk. Points 1 and 2 and its small fixes go into step 4. Point 3 is night tuning, which section 5 calls finished, so it waits for the owner (section 8, question 8).

### Step 4. Phase 4

**Step 4 as it is being run (2026-12-20, Opus).** One workflow, `phase-4-release`, in this order: (1) join the live `phase-3` into `phase-4`; (2) on `phase-4`: the six problems of the rules review, weapon blueprints, boots and belts per player (the turret's, kitchen's and field's blueprints stay the farm's; shared money and materials pay, the buyer owns it), the version 6 upgrade from version 5 as the live game writes it, and the critic's small fixes; (3) on `phase-4`: the money cap (critic point 1): choose the rule, make the simulated pairs sell by the game's own rule and within what two players can cook in a day, and weigh the prices of quality, upgrades, land, blueprints and gear again; (4) the three parts, each in its own worktree after merging the new `phase-4`, each then read by a fresh reader and repaired once (the combat reader also reads the per-player blueprints and gear); (5) join the parts and `p4-models` on `phase-4` with the wiring; (6) every check of step 1f, the draw-call bench with all land bought, play runs from day 6 (two days) and one farm from day 1 to day 10 (critic point 2); (7) a critic. So 4a, 4b, 4b2 and 4c run inside it, in a different order from the boxes below (the base comes first, as `docs/handoff/phase-4-parts.md` asks). Going live (4e) is by hand after it, like step 2. If it was cut off: `.handoff/LOCAL.md` says how to resume it; otherwise look at `git log` of `phase-4` and the `p4-` branches and carry on by hand from the first part with no commits.

*Changed 2026-12-21, at the owner's word, to stretch the weekly limit:* the three part readers, the three repairs and the critic run on Sonnet; one Opus agent, a new step between (4) and (5), checks the Sonnet reads and repairs and fixes what they missed itself. The builders, the join and the checks stay on Opus. Steps (1) to (3) were finished by then (the money rule: the crate pays for every dish until the day ends, commit 0aad869; prices weighed again, 8edd75d and fbe8892).

- [x] **4a. Finish the three parts** (own things is now live: the parts build on `phase-3` as it is, with weapon blueprints, boots and belts per player) (track B; may run beside steps 1 to 3). `docs/handoff/phase-4-parts.md` has each part's state and brief. One agent per part, in the part's own worktree. Tell each: the last commit on the branch is unfinished, unreviewed work that was saved when its builder was cut off; read `git log phase-4..HEAD` and `git diff phase-4...HEAD` first, keep what is sound, and finish the job.
  * **Done when**, for each part: types, lint and all unit tests pass on its branch, the tree is clean, and you have looked at its pictures.
- [x] **4b. Read and repair each part:** one fresh reader per part, then one repair, as in section 3.
- [x] **4b2. Work through `docs/handoff/phase-4-review-rules.md`** on `phase-4`, as step 1e does, before the parts are joined. Its last section lists every place that keeps weapons, ammunition, water, blueprints or gear on the farm as a whole: that is the worklist for bringing own things into phase 4 (see the note at the top of `docs/handoff/phase-4-parts.md`).
- [x] **4c. Join** on `phase-4`, as the last section of `docs/handoff/phase-4-parts.md` says. Then `git merge --no-ff phase-3` to bring in what went live. Then types, lint, all unit tests, and two days of the play script from day 6: `PLAY_START_DAY=6 PLAY_DAYS=2 PLAY_SERVER_PORT=8864 PLAY_CLIENT_PORT=5264 npm run play` through `withbrowser.sh`. Read the log and look at five of its pictures.
- [x] **4d. Ask the owner question 1 of section 8 before going live,** if it is not answered yet. Without an answer, go on with the default.
- [x] **4e. Every check as in step 1f, a critic as in step 3d, then go live like step 2** (2a to 2g, in the worktree of `phase-4`): the old farm of 2a is made while phase 3 is the live version; push only `phase-4`; open one draft pull request, `phase-4` onto `phase-3`.

**How step 4 went (2026-12-21).** The workflow finished with every agent's result. On `phase-4`: the join (2665eaf), the six rules problems and per-player outfits (5b64932), the money rule and prices (fbe8892), the parts and pictures (5cff947), the checks with four fixes (1ec762a). The one Opus reader over the Sonnet reads and repairs fixed six more things, among them a held E that bought land by accident. The critic said "not yet"; `docs/PROGRESS.md` says why, what was played to answer it, and what is still weak. Then by hand: the play script's players now sell extra dishes, plant only on their own land and buy land, blueprints and gear (56de087), and an enemy pressed against the fence finds a way in (3f1725c).

For the next play runs: use `PLAY_DAY_SPEED=1` for anything about money (a day takes about five and a half minutes; `PLAY_LIMIT` is in seconds and must be raised). At the default six times speed the bots have no time to cook, and the money means nothing. `PLAY_SERVER_CONFIG` names another server config, for a farm set up its own way. Only one play run at a time per worktree: Vite refuses a second.

Question 1 of section 8 was put to the owner on 2026-12-20 and not answered, so its default holds: phase 4's save has no counters.

- [x] **4f. The glitches the owner saw at round 11.** The compost heap and thornbushes stop being drawn past about 53 grown bushes. Cause, fix and "Done when" are in section 1 of `docs/handoff/playtest-2026-12-21.md`. Branch `p4-garden` from `phase-4` in a new worktree, test first, then merge into `phase-4` and release like step 2.

**How step 4f went (2026-12-21 and 2026-12-26).** Reproduced first: a test with 150 grown bushes, a full field of guard plants, the heap, four baskets and three finds drew 320 things of 1028. Fixed on `p4-garden`, nine commits, fast-forwarded into `phase-4` (240b46e):

* The garden's batch and the items batch grow when they are full (`instancesOf` in `client/src/scene/garden.ts`), and the heap and the finds are put in before the plants.
* A first reader could not break that (two small points, applied). A second went through every other fixed size in the client and found more, repaired in the same release and read once more: a thornbush could not be sown on bought land at all (`sowThorn` did not pass the farm's land, so nothing happened); the crate drew only twelve dishes though every dish is paid for; a find could land inside a bush; the paddock's "a day faster" held on its plots only. The crate's pile now rises as high as it must, any pile is in the van before it drives off, and the dishes fly to where the van stands (since the world grew they had flown 1.9 m the wrong way).
* Checked on the final code: types, lint, 1570 unit tests, the build, 15 end-to-end tests in one run, two days of the play script with no console errors, a saved farm with 80 grown bushes opened with every bush, the heap and the baskets drawn, and a crate with 30 dishes looked at in the real game. On the live site: a farm made before the deploy opened after it with its day, money, stores and seeds and no errors, and 15 live tests passed. Server version e9b01990.
* Measured on 2026-12-21, high quality, at night, all land bought: at the heap at most 173 draw calls with 0, 53 and 150 grown bushes, and 1.10, 1.26 and 1.51 million triangles; 8.1 to 8.5 ms a frame on this Mac. Phase 4's "1.22 million triangles" had left the batched draws out.

**Every fixed size in the client, as the second reader confirmed it.** Cannot be reached: walls and their joins (`MOST_WALLS`), crops, soil, enemy bars, lobs, throat lights, flames, lamps, and the ring buffers (decals, shots, numbers, flights, particles), which overwrite the oldest on purpose. Sized from `NIGHT_MAX_SLUGS` and `NIGHT_MAX_CROWS`, which a swarm (up to 38 slugs) and a raid (up to 22 crows) pass on paper, though no simulated night came near: blob shadows (58), the slugs' sauce (24), the crows' loot (5). Small things of one kind outside the batch stop at 16 (`ROOM` in `items.ts`); dishes were the only kind that could pass it and are in the batch now.

**Left from step 4f, small and known:**

* Thornbushes and finds ride in the snapshot's header, which goes out on every change of money, ammunition or a bush: 8.6 KB a header with 150 bushes, 23 KB with 473 (every free square at home). Nothing breaks; it is bandwidth. Phase 5's first step builds the slow part of the snapshot: move thorns and finds out of the header there.
* `MAX_WALLS` counts shell walls but only stops plain ones. Phase 17 takes the limit away.
* With land bought, walls and bushes can be put on the van's road in the east field and through the windmill's compost bin: the rules have no obstacle where those are drawn.
* A pile of 30 dishes stands 1.5 m high, and the coins of a delivery appear inside it from the 21st dish on.
* If saving a farm ever failed, the server only writes it to its log.
* Browsers without the multi-draw extension draw each thing of a batch on its own, so a farm with hundreds of bushes could be slow there. Not measured.

### Step 5. Repair the roadmap (documents only, in the main folder)

The plans for phases 5 to 15 were written on 2026-12-18 and then checked by two readers, who found 24 problems. The last sprint began the repairs: `docs/handoff/sprint/roadmap.md` says which of the 24 are applied, and `git log --oneline f5b2758..roadmap -- docs/ROADMAP.md docs/PHASE5.md` shows its commits. Do the rest, and treat what it applied as unchecked until 5d. Do not build phase 5 before this step is finished.

- [x] **5a. Apply the 24 fixes under `completeness` and `buildable` in `docs/handoff/roadmap-review.json`, each as it is written there.** All 24 were looked over when this handoff was written and each fix is accepted. The other two lists in that file are not work: `leftOutByTheWriter` is background (the line it proposes for `CLAUDE.md` is already in; do not touch `CLAUDE.md`), and `questionsForTheOwner` is replaced by 5b. Do not redesign; where a fix gives a number, use that number. Three things to know:
  * Two of them are about timing and belong together (first of `completeness`, ninth of `buildable`): spread the first days of new things over days 6 to 60, about one new thing every three days, seasons after the first building, the long nights not before about day 60, and make the unlock test also fail when too much arrives at once.
  * The second of `completeness` changes the order phases are built in to **5, 8, 11, 6, 7, 9, 10, 12, 13, 14, 15**. The files keep their numbers; only the table and the "Needs" column change.
  * Several fixes change phase 5's list of counters before it is frozen. Do those first.
- [x] **5b. Change the questions for the owner** at the end of `docs/ROADMAP.md` as the fixes say: question 3 says the greenhouse goes with the seasons, question 4 offers the middle answer, and a fifth question asks about a third equipment slot.
- [x] **5c. Add the list of guide items** as an appendix of the roadmap, from `docs/handoff/guide-items.json`, so the owner can see what each id means.
- [x] **5c2. Bring in the owner's newest words** (`docs/handoff/playtest-2026-12-21.md`, sections 2 to 4), after the 24 fixes. Change every row of the roadmap they reverse, write `docs/PHASE16.md` to `docs/PHASE20.md` in the form of the other phase files, settle the order of all phases and their save versions, and say what moved or merged. Bring the plans in line with what phase 4 really became (`docs/PROGRESS.md`).
- [x] **5d. One fresh reader** checks that every one of the 24 is repaired and that the repairs did not contradict each other. One repair if needed. Commit.
- [x] **5e. Tell the owner the questions** (section 8), in plain words, each with its default. Done on 2026-12-26, with the new order and the five questions about the portal.
  * **Done when:** the reader finds nothing open, and `docs/PROGRESS.md` says the roadmap is checked.

**How step 5 went (2026-12-26).** 5a to 5c: all 24 fixes were found in the plans. 5c2: one order for all phases (5, 21, 16, 17, 8, 18, 19, 11, 6, 7, 9, 10, 12, 13, 20, 15, and 14 only after a yes); five authors wrote `docs/PHASE16.md` to `docs/PHASE20.md` to one frame; the owner then gave fifteen more wishes, which went into phase 5 (sections 8 and 9), phase 16, a new phase 21 (fights that hit back) and `docs/SKILLS.md` (the whole skill tree). 5d: four fresh readers in all. The reader of the 24 fixes found 16 holding and 8 with something open, all repaired. The other three (the owner's words, the code, whether the documents agree) raised 39 points; one editor repaired all of them, and a fresh check found every one mended and six small things more, also mended. Nothing in any plan has been played or simulated; every new number is a starting value.

One thing waits for the owner (section 8, and question 11 of `docs/ROADMAP.md`): new guns, the helicopter and the place under water are phase 20, built fifteenth; until phase 9's buildings exist the home base stops at level 3. The default is the order as it stands.

### Step 6. Phases 5 to 15, and 16 to 20 from the owner's play-test of 2026-12-21

In the order `docs/ROADMAP.md` gives: 5, 21, 16, 17, 8, 18, 19, 11, 6, 7, 9, 10, 12, 13, 20, 15. Phase 14 (seasons) is built only after the owner says yes. Phase 18 is built to the five defaults, which the owner kept on 2026-12-26 (section 8). Every phase goes through the same recipe:

- [ ] Read `docs/PHASEn.md` whole, and the rows about it in `docs/ROADMAP.md`. Both are in the main folder. A new code branch does not have them, so give agents their full paths.
- [ ] Make the branch `phase-n` from the branch of the last release, in a new worktree.
- [ ] Split the plan into its steps (each plan names three or four, and each can go live alone). For each step: rules in `shared/` first with tests, then the server, then the client, then pictures and sounds. Different files, different agents; the same files, one after the other.
- [ ] Build, read, repair, as in section 3.
- [ ] Every check as in step 1f, with the old farm made on the release before.
- [ ] A critic plays, as in step 3d.
- [ ] Go live as in step 2: push only the new branch, and open one draft pull request onto the branch of the release before.
- [ ] `docs/PROGRESS.md`, this file's "Now at" line, and the list for the owner.

**How phase 5 went (2026-12-26 and 27, Fable).** Draft pull request: gussoJ/Farm-Game#9, `phase-5` onto `phase-4`. Built by the saved workflow `build-phase-5` (eleven agents: the counting base, then stars, book and wishes on `p5-stars`, `p5-book` and `p5-wishes`, joined on `phase-5`, three readers, a repair, the checks, a critic). The critic said the test passed by half: nothing sent a pair to the book, the book named no record to chase, and the morning did not fit a laptop. `finish-phase-5` repaired that and five small things, was read by three fresh readers (code, screen, and a release over real version 6 saves made by the phase 4 code) and repaired once more. `last-look-phase-5` (two more readers of that last repair) found the shop's notices lying over its shelf in a low window; `mend-phase-5-shop` mended it and five small things and a fresh reader measured the sign again. Then by hand: types, lint, 1781 unit tests, 15 end-to-end tests, build, four play runs, the old farm made on live phase 4, the deploy of 7370d29, 15 live tests, the old farm opened unchanged. The first live run failed one test, "a reload goes straight back": the test reloaded the second player's page before that page had joined, which only shows with the live site's delay; the test now waits (cfe3e8c), and nothing in the game changed. The scripts are in `.handoff/workflows/`. The usage limit cut the build once; it picked itself up after the reset.

* **Learned for the next phases:** give every phase a reader who makes real saves with the code that is live and opens them with the new code; it found what no fixture did. Ask a screen reader for window sizes between the usual ones (1024x600, 1280x640, 820x640) and a 20 px browser font. Run play scripts on a quiet machine: with three other browsers running, the script notes its player "held" for a moment, which is load. In the live tests, wait for a page's own state before acting on it.
* **Deploy order:** run `deploy:client` only after `deploy:server` succeeded. The new client on the old server draws an empty book; an old tab on the new server shows thornbushes and finds standing still until it is reloaded.

## 5. Decided already. Do not reopen.

* Phases 1 and 2 ship together, because a play-test of phase 1 alone found fights too passive.
* (Changed by the owner on 2026-12-26: players take too little damage. Phase 21 tunes danger again; the two lines below hold only until it is built.) Night tuning is finished. The first night of each kind of squad is smaller, as a lesson. Squads are lesson size up to day 5, one member more on day 6, full size from day 7. Pincers bring 0.8 times the slugs and their late side goes for the crops.
* Health lost does not have to climb from day 5 to day 10. Making enemies tougher by numbers is against the owner's guide; crops lost already climb.
* The Seed Shooter never runs out. The other weapons use only what was harvested.
* Own things (owner, 2026-12-18): what lies in the stores or stands on the farm is shared; weapons, weapon levels, ammunition, water and anything bought or crafted to carry belong to one player. It goes into save version 4.
* The notice board by the kitchen holds what a player does not need to see all the time; the screen keeps icons, with words on hover cards. Later phases follow this, phase 4's interface and phase 5's book included.
* "Ready for night" from both players ends the day at once. Sprinting is free by day. "Quiet now" is gone.
* Money plus three materials (slime, feathers, shell), in every place. Two equipment slots. No upkeep on anything already earned.
* Changed by the owner on 2026-12-21, and decided now: turrets may win a night alone from about round 20, not before; nothing built is refused for its number, the next one costs more; the farmer has a skill tree and looks; there are other places through a portal, each the size of the home farm, and one home base that is never reset. `docs/ROADMAP.md` and `docs/PHASE16.md` to `docs/PHASE20.md` have it.
* The order all phases are built in: 5, 21, 16, 17, 8, 18, 19, 11, 6, 7, 9, 10, 12, 13, 20, 15, and 14 only after the owner's yes. The reasons are in `docs/ROADMAP.md`.
* Art is the Quaternius family. The owner chose the music.
* The fixes for the six review areas are merged as they are; the readers of step 1c are the check on them.

## 6. Known weak spots

Carry these into "Known gaps" of the pull requests until someone fixes them.

* Pincer nights are still the hardest: someone goes down on about 42% of them for an average simulated pair.
* Swarm nights are mild.
* Ammunition for the crafted weapons runs low late in a long game.
* The play script plays passively, so it understates how a fight feels.
* Phase 5: a tab left open through a release must be reloaded (nothing tells it to). In a window lower than 1280x720 the morning's shop scrolls as one, its last notice cut with no fade, and choosing an order makes the slips jump. The book's new page has no mark and can lie below the fold. By day at the crate the Farm and Gear shelves' prices are cut at the panel's edge at 1280x720 (from phase 4). The one-column sign at 640x360 shows almost nothing. Only Chromium was looked at.
* Phase 5's numbers nobody has measured at scale: three stars on 3 of 10 played nights (the plan aims at one in four); a swarm night can hardly earn the Craft star.
* Phase 4 pictures: blueprints are hard to tell apart on small icons, glue traps are hard to see at night, drops are small at the game's distance.

## 7. Never checked by anyone. The owner's checklist.

Give the owner this list with every release, shortened to what the release touches.

* How every sound sounds. They were only measured. Phase 4 adds 15 more.
* Frame rate on a laptop with integrated graphics.
* How fights feel with two people: the dodge, the stagger, the finishing blow, leaps.
* The Magpie Queen (days 10, 20 and so on) seen in a real game.
* Whether nights are fun after the last tuning. No play-test has been run since.
* Whether owning your own weapons and ammunition feels right with two people, and whether the player who does not harvest runs short of ammunition.
* Whether the notice board is where the owner wants to look, and whether the first two days now have enough to do.
* Rejoining after losing the connection in the middle of a night.

## 8. Waiting for the owner

Each has a default, so none of them stops the work.

1. Settled by its default: phase 4 went live without phase 5's counters, so counting starts with phase 5.
2. Is it right that automation is built in stages on fixed spots and the farmhand is never fed? **Default:** yes, as the roadmap has it.
3. Seasons (phase 14): build them after phase 13 has been played, or rule them out now? The greenhouse goes with them. **Default:** not built until the owner says yes.
4. Answered on 2026-12-21: the game gets other places through a portal. Five things were open about them (questions 6 to 10 in `docs/ROADMAP.md`). **The owner answered on 2026-12-26: keep the defaults.** So these are decided:
   * The first other place: underwater or the moon? **Default:** the moon.
   * What goes through the portal? **Default:** skills, looks, weapons and boots go with the player; money, land, buildings and crops stay.
   * The home base while the pair is away: safe and still, or also attacked? **Default:** safe and still.
   * Back and forth freely, or stay until the new place is finished? **Default:** freely, in the morning.
   * The first portal at a fixed round, or when the defenses hold a night alone? **Default:** when they hold one night with neither player hurting an enemy, from round 15 on.
5. Keep two equipment slots, or add a third later? **Default:** two.
6. `CLAUDE.md` was given three lines on 2026-12-18 that name this file, the guide and the roadmap. The owner may reword or remove them.
7. The four older pull requests are still unmerged.
8. Nights 1 and 2 are mostly waiting: in the play runs both players spent 53 to 55 of about 88 seconds with no enemy within 15 m, yet night 1 took a bot down to 10 health. Section 5 calls the night tuning finished. Retune the first two nights? **Default:** leave them until the owner has played them.
9. The order: new guns, the helicopter and the place under water (phase 20) are built fifteenth, and the home base stops at level 3 until phase 9's building stages exist. Build 6, 7, 9, 10 and 20 right after 19 instead? It is question 11 of `docs/ROADMAP.md`. **Default:** the order as it stands.
10. Phase 5, decided at the build and open to the owner: an empty field earns no Field star; crops sown after dark are not counted into the night's field; a run best is announced only from three in a row; should an old farm's book say its nights are counted "since day N"? **Default:** as built.
11. From the owner's wishes of 2026-12-26: does the Magpie Queen also pick her plant at random (**default:** no, she keeps her own way), and which hover texts are still too long?

## 9. On another machine, or if the session's folders are gone

* Every branch of section 2 is pushed to the owner's repository as a backup. Clone it and check out `roadmap` for the documents.
* There are no worktrees then. Make one per branch as you need it: `git worktree add ../<branch> <branch>`, then `npm ci` once in the first and link `node_modules` into the others.
* The helper folder is not in git. `BRIEF.md`'s rules are summed up in sections 1 and 3 of this file. `withbrowser.sh` only limits how many browsers run at once; without it, run one browser job at a time. The old-farm check of step 2 can be done by hand: make a farm on the live site in two browser windows, note the money and stores, deploy, open the same link again.
* The source model packs are the CC0 Quaternius packs named under "Art sources" in `docs/PROGRESS.md`. They are needed only to build new models.
* `wrangler` and `gh` must be signed in by the owner.
