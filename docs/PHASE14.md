# Phase 14: the year

Built on phases 6, 7, 8 and 9: winter's fog is phase 6's and autumn's harvester pests are phase 8's. The greenhouse exists only here, so a no to seasons is a no to the greenhouse too. All of it comes from `docs/LONGTERM.md`; the earlier phase 5 plan left seasons out on purpose. A farm that has lived a winter cannot have its seasons quietly taken away, so this phase waits for the owner's yes after phase 13 has been played (question 3 in `docs/ROADMAP.md`). Numbers are starting values in `shared/tuning.ts`.

**The test for this phase:** in the three days before a season turns, the pair plants differently. And the play script's average pair earns in winter at least 80% of what it earns in autumn; without that, summer and winter do not go live.

## 1. The calendar

The season follows from the farm's day number. Nothing is saved for it.

* Days 1 to 42 have no season. The first building's sign is up from day 24, and seasons come after it.
* From day 43: spring, summer, autumn, winter, 7 farm days each, then round again. A year is 28 days, about four and a half hours of play.
* It counts farm days, never the real date. Nothing happens to a farm nobody opens.
* A season is told three mornings ahead: "Summer in three days. Crops will want water every day."

## 2. One thing that helps and one that hurts

| Season | Helps | Hurts |
|---|---|---|
| **Spring** | one more find lies on the farm each morning | swarm nights are twice as likely |
| **Summer** | a crop watered every day gets 2 quality points for it, not 1 | a crop not watered on a day drops one quality step; raid nights are twice as likely |
| **Autumn** | the van pays 20% more | every night brings harvester pests |
| **Winter** | an empty tile gains 2 soil overnight, not 1 | crops outdoors take one day longer; fog is twice as likely |

* A season changes which nights come, never how big they are.
* Orders never shrink, and nothing dies of a season.

## 3. Greenhouse

A project (phase 9's rule) over one home plot of the pair's choosing. Its sign goes up at all four home plots on the first day of the first autumn, day 57. The plot is fixed when stage 1 is finished, not at the first coin: until then what was paid can be moved to another plot's sign, so one player's click does not decide for both.

| Stage | Money | Crops | Days of work | Also | Gives |
|---|---|---|---|---|---|
| 1 | 400 | 20 | 3 | | glass over half the plot, 6 tiles |
| 2 | 800 | 30 | 4 | 3 slime | the whole plot, 12 tiles |

Under glass no season helps or hurts. No rain falls there, so it is watered by hand or by sprinkler. No wind blows, and crows cannot dive in. Slugs, moles and harvester pests still come. It is 12 tiles of 48 to 120, so winter is felt, and softened where the pair chose.

## 4. A contract for the season

In each season, one of the three contracts offered (phase 7) can be a long one: 7 days, to the season's end, paying double.

## 5. What the player sees

* Four palettes: ground, leaves and light are tinted. No snow models and no new trees. Winter is pale ground, bare-colored leaves and breath in the air.
* A small leaf in the season's color sits on the clock.
* The greenhouse is a frame of posts and panes from kit pieces. The panes are drawn dotted instead of see-through, because integrated graphics pay for real glass. This needs a look on such a machine.

## 6. Over the network and in the save

* Both sides work the season out from the day. Nothing is sent.
* The greenhouse is in `projects`. Version 22, or the next free number when it is built.

## 7. Order, each step can go live alone

1. **The calendar, the palettes, spring and autumn.** Their hurt is only a kind of night.
2. **The greenhouse.** It is worth having before the first winter.
3. **Summer and winter,** once the play script shows the 80%.
4. **The season's contract.**

## 8. Not in phase 14

* The guide's five 20-day "progression seasons". What arrives when is the unlock table's job (phase 5), not a second calendar.
* Snow, ice, a frozen pond, crops of one season only, heat-resistant varieties.
* Greenhouse heating or temperature controls.
* An orchard.
* Seasons tied to the real date, or anything lost while away.
