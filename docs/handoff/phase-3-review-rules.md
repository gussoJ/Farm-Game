# Phase 3 review: rules, server, saves and net code

A cold reading of the phase-3 branch at commit 684cfa9, looking only at the shared rules, the server, saves and the net code (not the scene or the ui). Findings are added as they are confirmed, most harmful first once sorted.

## Problems

### A. A picker stays "holding E" after the player drops out, and the server never checks that E is still down
* Where: `shared/harvest.ts` `stepPickers` (line 91 on) and `stopPicking`; `shared/simulation.ts` line 31 (the early return with one player); `server/src/farm.ts` `remove` (line 253 on).
* Severity: medium.
* Case 1 (honest players): one player holds E over ripe crops and the connection drops. `remove` takes the player out but leaves `farm.pickers` with `holding: true`. With one player left `stepWorld` returns before `stepPickers`, so nothing clears it. The player rejoins without touching E: every ripe crop they walk past is picked, one every 0.3 s, until they press and let go of E once. If both leave, the stuck picker is also written into the save.
* Case 2 (tampered client): send `interact down` on a ripe crop once and never send `interact up`. The slot now picks everything in reach for the rest of the session, also while chopping, carrying a dish or shooting, because `stepPickers` checks only that the player is standing.
* Smallest fix: in `remove`, pass the world through `stopPicking(world, slot)` before saving; in `stepPickers`, also stop holding when the player is `carrying` or `chopping`.

### B. Every press of E picks at once, so the 0.3 s between picks is only kept by a held key
* Where: `shared/harvest.ts` `startPicking` (line 78) calls `harvestAt` without looking at `picker.wait`.
* Severity: low.
* Case: a client sends `interact down` twenty times in one tick while standing among ripe crops (the server applies each message as it arrives, up to the message limit per second). Each one picks a crop or a whole row at once and adds to the streak, so a field in reach is empty in one tick, where holding E takes 0.3 s a crop. An honest player gets the same by tapping E fast instead of holding it.
* Smallest fix: in `startPicking`, when the slot's picker has `wait > 0`, only set `holding: true` and let `stepPickers` do the pick.

