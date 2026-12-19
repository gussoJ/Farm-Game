# Sprint notes: the day (branch `p2-day`, based on `p2-fixes`)

Three jobs, each its own commit, test first. Status is updated at every commit.
This file lives on the branch itself (the tools would not let the agent write outside its own worktree); copy it to the main documents folder when merging.

## 1. Sprinting is free by day. DONE in commit 6bec672.

- Rule: `isCalm(farm)` in shared/movement.ts is true in every phase but "night". While calm, `stepTick` spends no stamina for sprinting, so the bar even refills while running. The dodge costs as before.
- How it is threaded: a fourth, optional argument `calm` (default false) on `stepTick`, `advance` and `stepPlayer`. The server passes `isCalm(world.farm)` in `moveOnce` and `startLate`.
- Client: `prediction.calm(boolean)` and `walker.calm(boolean)`, called every frame in client/src/game.ts right after `walker.wet(...)` with `isCalm(view)`.
- Tests: shared/daySprint.test.ts (rule), client/src/net/daySprint.test.ts (prediction equals server by day and at night). client/src/net/roll.test.ts: its play helper now tells the walkers `calm` every frame as the game does, and the "breath runs out" test runs in a night.
- Decision: "by day" means phase is not "night" (morning, day, dusk). A night whose enemies are all dead still counts as night until dawn; simpler, and it lasts five seconds.
- Not checked: how it feels in a browser. For one snapshot at nightfall the client may still think it is day; the usual correction blends that away.

## 2. Ready for night from anywhere. NOT STARTED.

## 3. The first days table and tuning. NOT STARTED.
