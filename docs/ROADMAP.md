# Roadmap

All phases on one page: what each adds, where every part of the owner's long-term guide (`docs/LONGTERM.md`) went, and the decisions that are hard to undo. How a phase is built is in its own file, `docs/PHASE1.md` to `docs/PHASE15.md`.

The guide is blended into phase 5 onward instead of being built after it, because five things would otherwise be built twice: the farm book (now the guide's journal, with counters), daily challenges (now one goal rule shared with contracts), automation as shop rows (now building stages), modifiers and events in the header (now cards in a slow part of the snapshot), and a farmhand that is fed (now it is not). So the fifth phase of `docs/DIRECTION.md` is built as phases 5 to 12 here.

## Phases

| Phase | What it adds | Needs | State |
|---|---|---|---|
| 1 | Make the existing game fun: the bigger world, movement, the dodge, attacks seen coming, five kinds of night | | built, going live with phase 2 |
| 2 | Combat depth: stagger, finishing, perfect dodge, four weapons, beetle, spitter, squads, two elites | 1 | built, about to go live |
| 3 | Farming with decisions: soil, compost, quality, neighbors, defensive plants, morning finds | 2 | built, being joined |
| 4 | The farm that grows: land, special orders, six dishes, blueprints, boots and belts, three materials | 3 | rules half written; treated as fixed |
| 5 | The farm remembers: counters, three stars for a night, the book, the slow part of the snapshot | 4 | planned |
| 8 | Pests with a point: mole, harvester pest, the gold sack, bloated slug, crossfire | 5 | planned |
| 11 | Nests and kings: nest builder, Mole King, Nest Mother, wandering elite | 8 | planned |
| 6 | Nights that differ: rain, fog, wind, lantern, barrel, night tasks, easing after a bad night | 5 | planned |
| 7 | Something to aim for: daily challenges, contracts from four regulars, lifetime goals | 5, 6 | planned |
| 9 | Built over days: the project rule, water tower, workshop, kitchen | 5, 7 | planned |
| 10 | Machines with a catch: saboteur, harvest carts, farmhand | 8, 9 | planned |
| 12 | Visitors and rare things: day cards, the trader, sports, giant pumpkin | 5, 7 | planned |
| 13 | A farm of your own: decor to place, earned pieces, trophies | 12 | planned |
| 14 | The year: four seasons, the greenhouse | 6, 7, 8, 9 | planned, waits for the owner's yes |
| 15 | The long nights: rungs with twists, never more health | 6, 11, 13 | planned |

**The rows are in the order they are built: 5, 8, 11, 6, 7, 9, 10, 12, 13, 14, 15.** The files keep their numbers. Pests and elites come before weather, as both the direction's list and the guide's section 26 have it, so a farm has new enemies even if the work stops early. Save versions follow the build order: phase 5 is version 7, then 8 is 8, 11 is 9, 6 is 10, 7 is 11, 9 is 12, 10 is 13, and 12 to 15 are 14 to 17.

Each phase is about a day of agent work in three or four steps, and each step can go live alone. Phases 9 and 12 are two days each.

**Five rules carry it.** The *book* (what the farm counts and has met), the *goal* (a counter, a target, a last day, a reward), the *project* (a site paid over days in three stages), the *card* (one thing told ahead for the day or the night) and the *calendar* (the season follows from the day). Most later content is rows for one of them.

**What every phase keeps.**

* New state goes in a named part of the slow part of the snapshot (`book`, `goals`, `projects`, `cards`, `decor`, `stock`) and in the welcome view, never in the header. Each part is sent alone when it changed; the book only at dawn and dusk.
* The dusk forecast stays one line; nights do not grow in bodies; health stops at day 20.
* Nothing is paid in dishes, nothing built needs upkeep, no star is about walls.
* No player sends a new kind of message more than a few times a day.
* **The notice board** (the owner's decision after a play-test). A board by the kitchen stands from the release of phases 1 and 2. It holds today's order in full, tonight's forecast, the shop's wares and the last 12 messages that went away on their own. The screen keeps icons; words live on hover cards and on the board. Phase 5's book and its board are pages of this same board, not a second one, and every later phase puts what a player does not need to see all the time on the board, not on the screen.
* **Own things** (the owner's decision). Money, seeds, crops and materials in the stores, buildings and farm upgrades are shared by both players. Weapons, weapon levels, ammunition, the water in a can, and anything a player buys or crafts to carry belong to that player only. So whatever a later phase lets a player buy or earn to carry (a belt, a blueprint for a weapon) goes to that player, and things for the farm (a building stage, a turret or field blueprint) are shared.
* **Ready for night** (the owner's decision). Either player can say "ready for night" from anywhere; when both are ready the day ends at once. Sprinting costs no stamina by day.
* Draw calls: about 170 today, under 220 with every phase in. This is a budget, not a measurement.

**Three checks.**

1. The unlock table (phase 5) fails if six farm days in a row bring nothing new, and also if any three days in a row bring more than two new things (shop stock not counted).
2. The play script's average and clumsy pairs stay inside the three bands of `docs/PHASE1.md` section 5 (crops lost, health lost, someone down). It is run for every new pest, card and rung (phase 8 onward).
3. The average pair earns in winter at least 80% of what it earns in autumn (phase 14).

**What a pair should be able to say.** A farm day is about ten minutes.

| Hour (day) | Looks forward to | Argues about | Shows the other |
|---|---|---|---|
| 1 (6) | the mole on day 9 and the first night card | regular order or special | three stars, a first golden crop |
| 3 (18) | the water tower's sign on day 24 | which contract to take | a harvester pest stopped at the fence |
| 5 (30) | the Mole King tonight | open the valve tonight, or water tomorrow | the water tower going up |
| 7 (42) | the first spring, tomorrow | the builder or the nest | trophies on the notice board |
| 10 (60) | the first long night, and winter in four days | which plot goes under glass | the farm they laid out |
| 15 and on | beating their best rung, the trader's next crate | a golden crop: the oven or the grindstone | the farm itself |

**The calendar.** First days are spread over days 6 to 60, about one new thing every three days, so that nothing arrives on top of phases 3 and 4: 6 daily challenges; 9 mole; 12 night cards; 15 contracts; 18 harvester pest; 20 night tasks; 22 dig night; 24 water tower; 26 gold sack; 28 bloated slug; 30 day cards and the Mole King; 32 workshop; 34 saboteur; 36 old chest; 38 nest builder; 40 kitchen and decor; 42 nesting night; 43 the first spring, after the first building; 45 the Nest Mother; 46 the trader, then every sixth day to day 82; 50 wandering elite; 53 infestation night; 57 the first autumn and the greenhouse; 60 the long nights, not before. Several are also opened by a first (phase 5). Each phase file carries its own days; `shared/unlocks.ts` is where they live.

New rules end near day 60, about hour 10, and the trader's list and the first winter carry on to about day 82. After that seasons, contracts, cards and the long nights recombine what is there. Nobody has played that, so count on about 15 good hours, not the guide's 30, until a play-test says otherwise.

## Where the guide went

Every part of the guide that was not yet built or planned. The id is the guide's section, then the item within it. A number under "Where" is the phase that covers it.

| Id | The guide wants | Where |
|---|---|---|
| 1.1 | exploring and gathering among the day's jobs | 12: better finds on far land, the old chest. 9: sites compete with the van for crops |
| 1.2 | rewards by how the night went | 5: three stars. 13: trophies. Money from fighting stays small |
| 2.3 | land unlocked by more than money | **Left out** for land: phase 4 sells all four pieces and none is added. Sites (9, 10, 14) are paid in crops and work too |
| 2.4 | greenhouse district, orchard, research garden, livestock | 14: a greenhouse over one plot. **Left out:** the other three (whole new systems, look-alike crops, upkeep) |
| 2.5 | an industrial area | 9: workshop. 10: machine shed. **Left out:** laboratory and storage |
| 2.6 | places to explore | 11: nests on the farm. 12: the old chest on far land. **Left out:** anything beyond the fence |
| 2.7 | freedom of layout | 13: decor. 14: which plot goes under glass. 10: where carts stand. Plots and stations stay fixed |
| 2.8 | personal touches, trophies, lighting | 13 |
| 3.1 | industrial crops | **Left out:** there is no fuel or power to grow them for |
| 3.4 | five quality levels | **Left out:** three stay, each readable on the plant (the direction, section 8) |
| 3.5 | quality improves crafting and defense | 9: a golden crop at the grindstone. 12: the hard pumpkin |
| 3.6 | mutations that change a crop | 12: three sports |
| 3.7 | soil types | **Left out:** soil decides quality only (phase 3). 12: the fertile plot is the light form |
| 3.10 | dispensers, storage, greenhouse controls, processing | **Left out:** nothing is capped, there is no climate to control, and the windmill already makes compost |
| 3.11 | farming events | 12: fertile plot, market day, seed swap, trader. **Left out:** crop disease (a chore) |
| 4.2 | delivery contracts over days | 7 |
| 4.3 | a kitchen that visibly develops | 9: the kitchen project |
| 4.5 | different customers | 7: four regulars, a bulk buyer among them |
| 4.6 | special merchants | 12: the trader, money only |
| 5.4 | rifle | **Left out:** the crossbow and slug shot cover it; few, distinct weapons (the direction, section 16) |
| 5.5 | freeze, poison, electric, ground effects | 12: frost bolt, stink shell. **Left out:** electric (no power) |
| 5.8 | magazines and reloads | **Left out:** phase 2 took ammo off the screen, and a reload key adds counted messages |
| 6.3 | resource carrier | 8: the loaded harvester |
| 6.4 | explosive pest | 8: the bloated slug |
| 6.7 | buildings and machines as targets | 10: the saboteur's targets. **Left out:** raids on storage |
| 7.2 | underground and nesting nights | 8: dig night. 11: nesting night. Heavy assault is phase 2's ram |
| 7.3 | infestation night with poison ground | 6: the infestation night, from day 53. 15: stinging ground, from rung 15 |
| 7.5 | night-wide modifiers | 6: rain, fog, wind. 10: saboteur. 15: twists. **Left out:** nights of faster or angrier pests (numbers) |
| 7.6 | more enemy resistance | **Left out:** health stays modest, and the guide's own section 25 says so |
| 7.7 | a threat budget that reads performance | 8: a worth per new kind. 6: 15% fewer after a bad night |
| 7.9 | a director that adapts | 8: a worth per kind. 6: the easing after a bad night. **Left out:** the lean, which rounded to nothing and was never announced |
| 8.1 | turret damage upgrades | **Left out:** its poise is 0 so it never wins alone; phase 4 gives it two blueprints |
| 8.2 | mortar turret | **Left out:** a structure that fights alone. 6: the barrel, set off by a player |
| 8.4 | a scarecrow that draws pests | 6: the guarded plot. 12: the giant pumpkin draws harvesters. **Left out:** a decoy to build, because it would draw pests with no player involved |
| 8.6 | electric fence, sprinkler turret | 9: the valve, wet tiles slow pests. **Left out:** the fence (power) |
| 8.7 | drones, artillery, anti-air | **Left out:** turrets never win alone; crows stay what turrets cannot hit |
| 8.8 | healing and repair stations | **Left out:** the lantern's revive (6), mushrooms and the builder belt do it with a player |
| 8.9 | paths for every structure | 9: sprinklers get the valve. 12: hard pumpkin walls. **Left out:** more; the turret has its two |
| 8.10 | structures that need fuel or ammo | **Left out:** no upkeep (the guide's own section 20) |
| 9.3 | six equipment slots | **Left out:** phase 4 chose two; the direction asks only for a small number. Question 5 |
| 9.5 | jacket and goggles | **Left out:** plain number bonuses, and no slot for them |
| 9.6 | equipment sets | **Left out** while phase 4's two slots stand: a set of two is a pair bonus, which decides nothing. 7 adds two belts. Question 5 |
| 10.1 | projects over several days | 9: the project rule |
| 10.2 | greenhouse | 14 |
| 10.3 | orchard | **Left out:** new fruit, dishes and tree art, and upkeep |
| 10.4 | water tower | 9 |
| 10.5 | workshop | 9 |
| 10.6 | research laboratory | **Left out** as a building. 5: a first opens the thing, and phase 4's shop sells it |
| 10.8 | reinforced perimeter, gates | **Left out:** the farm must not be sealable; the shell wall exists |
| 10.9 | storage facility | **Left out:** there is no cap to raise |
| 10.10 | buildings that grow in stages | 9, 10, 14 |
| 11.1 | research that turns finds into unlocks | 5: firsts. 7: lifetime goals. No tree |
| 11.2 | research materials | **Left out:** three materials and golden seeds |
| 11.3 | unlocks gated by a find | 5: firsts. They open the lantern, the barrel and the long nights, and about eight more rows of the unlock table (the book shows "opened by") |
| 12.2 | contracts over days | 7 |
| 12.3 | major achievements | 7: lifetime goals |
| 12.4 | achievements that unlock content | 7: belts, blueprints. 13: statues, paint |
| 13.1 | five 20-day progression seasons | **Left out** as a system. 5: the unlock table paces what arrives, about one new thing every three days from day 6 to day 60 |
| 13.2 | spring to winter | 14 |
| 13.3 | preparing for the next season | 14: told three mornings ahead; the greenhouse |
| 14.1 | optional endless mode | 15 |
| 14.3 | pay by performance, records | 5: stars and bests. 15: the best rung |
| 14.4 | endless rewards | 15: trophies, banners, sport seeds. **Left out:** titles and prestige, because they decide nothing and the farm is never reset |
| 15.1 | traveling merchant | 12 |
| 15.2 | day troubles | **Left out:** chores and upkeep |
| 15.3 | fertile soil | 12 |
| 15.4 | wandering animal | **Left out:** it implies livestock |
| 15.7 | wandering elite | 11 |
| 15.8 | stolen equipment, outbreak | 11: a nest is the outbreak. **Left out:** theft of what was built |
| 15.9 | resource carrier | 8 |
| 15.10 | emergency objective | 6: the night's task |
| 16.1 | areas beyond the farm | **Left out:** the world stays 64 by 56 m. 12: far land is worth the walk |
| 16.2 | finds only exploring gives | 12: the old chest. 10: the broken cart becomes a machine |
| 16.3 | minerals and components | **Left out:** three materials |
| 16.4 | elites in exploration areas | **Left out:** no fights by day. 11: the wandering elite, at night |
| 17.1 | journal with blanks | 5 |
| 17.2 | pages for crops, recipes, gear | 5 |
| 17.3 | pest pages with totals | 5 |
| 17.4 | rare discoveries | 12: sports, the chest. 9: the golden roast. 8: the gold sack |
| 18.1 | swappable specializations | 7: hunter and botanist belts. 9: a blueprint each |
| 18.3 | stated co-op goals | 7: standing nights. 6: guard |
| 18.4 | shared farm record | 5 |
| 18.5 | trophy display | 13: the board's shelf |
| 19.1 | lifetime statistics and bests | 5, with structures built and wrecked and the dearest crop or dish |
| 19.2 | a board on the farm | 5 |
| 20.1 | three tiers of resources | **Left out:** money and three materials (the direction, section 44; the guide, section 25) |
| 20.3 | lasting sinks | 9, 10, 14: buildings. 12: the trader, and sport seeds on sale at every visit. 13: decor |
| 20.4 | no upkeep | 10: the farmhand's feed is gone. This overrules the direction's section 10 |
| 21.1 | rewards on three time scales | 5, 7, 9 |
| 21.2 | several goals open at once | 7: the morning's three |
| 22.1 | new things through 30 hours | Partly: new rules to day 60, the trader's last new thing on day 82, the first winter on day 64. After that 14 and 15 recombine them |
| 23.2 | goals and farm state within reach | 7: one goal line. 5: stars |
| 23.3 | overview, building and quest screens | 7: the book's goal list. 9: signs. **Left out:** an overview map and a building menu, because the signs, the notice board and the book are the interface |
| 23.4 | pest, craft and statistics screens | 5: one book, three tabs |
| 24.3 | key resources by more than one way | 5: three stars. 8: the loaded harvester. 12: the trader |
| 26.2 | priority 4 | 9, 10. **Left out:** research, sets |
| 26.3 | priority 5 | 5, 6, 10, 12 |
| 26.4 | priority 6 | 14, 15 |
| 27.1 | every system feeds another | 9: full orders build, golden crops arm. 12: far finds |

Ids marked planned that pointed at the earlier phase 5 plan have moved: 3.9 to 9 and 10; 6.2 to 8, 10 and 11; 7.4 and 24.1 to 6; 12.1 to 7; 14.2 to 11 and 15; 15.5 to 12; 18.2 to 8; 25.2 to 9 and 10.

## Hard to undo

1. **What the save counts, and from when.** A day that was not counted never comes back, and the nineteen counter names stay in every save. Phase 5 freezes the list. It would be cheapest to let them ride in phase 4's save, version 6, before that goes live.
2. **Automation is built, not bought, and nothing built is fed.** The sprinkler line, carts and farmhand are stages at fixed spots: the well, the workbench, the kitchen, the broken cart, one home plot. Once farms own stages, going back means refunds and moving saves. Dropping the farmhand's feed follows the guide (section 20) against the direction (section 10).
3. **The slow part of the snapshot.** Every phase from 5 on puts its state there, each in a named part of its own. Changing that later means touching each of them.
4. **Seasons.** A farm that has lived a winter cannot have its seasons quietly taken away, and every balance number shifts with them. They are phase 14, behind the income check, and can still be refused until then.
5. **The world stays 64 by 56 m and the materials stay three.** Exploring happens inside the fence. A bigger world later means new routes, camera, snapshots and saves.

## Questions for the owner

1. May the nineteen counters go into phase 4's save (version 6) before it goes live? It adds fields to a phase that was to stay fixed and changes no rule. Without a yes, counting starts with phase 5.
2. Is it right that automation becomes building stages on fixed spots, and that the farmhand is never fed?
3. Seasons: build them as phase 14 and decide for good after phase 13 has been played, or rule them out now? The greenhouse goes with the seasons: it exists only in phase 14, so a no to seasons is a no to the greenhouse too.
4. The world stays as it is and exploring stays inside the fence. Three answers: accept that; or keep room for a second area now; or the middle one, one standing discovery on each piece of phase 4 land, made from what already lies there (the old plough, the woodland, the barn), opened once, recorded as a first, paying a blueprint or sport seeds, and listed under a Discoveries heading in the book's farm tab. The middle answer adds no ground. How long the game stays new is a separate matter of the calendar, which now runs to day 60 and beyond (see above).
5. Equipment slots: phase 4 chose two. The direction asks only for a small number, and the guide asks for six and for sets. Keep two, or add a third later (it can be added without touching phase 4) so that a three-piece set is a real choice?

Not checked: no number in this roadmap was simulated or measured. Phases 3 and 4 were read from their documents and from the rules of phase 4 (land, prices, save version), not played.
