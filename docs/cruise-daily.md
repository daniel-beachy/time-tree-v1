# Cruise daily

Newest first. One section per day, written by the daily manager run from the logs, queues, commits and check results of the ten projects.

## 2026-12-28 (16:33 UTC, covers the 24 hours before)

**In short:** 128 items done in seven projects. Nothing blocked, no stale locks, no failing checks on `main`. Two runs are working now: Fly Brain Sim (C9) and Genome Hub (G5). Only Game Pass Companion hasn't been started.

"Items left" leaves out the extra bug hunt (Z1 and Z2) in each queue, which none has started. Time worked is the sum of lock to done in the logs, and counts work still open up to its last log line.

| Project | Done in 24 hours | Items left | Blocked | Time worked |
|---|---|---|---|---|
| Deep Roots (`time-tree-v1`) | 0, finished the day before | 0 | 0 | none |
| NFL Hub | 20: B1 to B10, L1 to L5, S1 to S5 | 0 | 0 | about 2 h 25 min |
| Gospels Explorer | 0, finished the day before | 0 | 0 | none |
| Finance Hub | 36: B1 to B22, R1 to R3, F2 to F12 | 0 | 0 | about 2 h 30 min |
| Travel Hub | 36: T1 to T15, B1 to B21 | 0 | 0 | about 2 h 10 min |
| Portfolio site | 3: W1 to W3 | 0 | 0 | about 10 min |
| Claude Hub | 19: Q1 to Q14 and Q-FIXGEN | 0 | 0 | about 1 h |
| Fly Brain Sim | 8: C1 to C8 | 4: C9 (in progress) to C12 | 0 | about 2 h 50 min |
| Genome Hub | 6: G1 to G4, B6, B7 | 6: G5 (in progress), B1 to B5 | 0 | about 1 h 10 min |
| Game Pass Companion | 0 | 5: G1 to G5 | 0 | none |

Split items (Q2a, Q2b and so on) count once for each part done.

### Choices waiting under "For the owner"

Most lines there record a choice already made and how to reverse it. These ask for something:

- **Finance Hub:** from January 1 the withholding and contribution-room findings for 2027 stay quiet until `packages/core/src/tax/params/2027.json` exists. No queue item covers that file.
- **Finance Hub, R3:** three retirement defaults that might change (bond return, spending in retirement, number of simulated lives). None was changed.
- **Finance Hub, F6:** ESPP sales need four figures from Form 3922 before the hub can work them out.
- **Travel Hub, T9 and T10:** two design drafts, `docs/drafts/activities.md` and `docs/drafts/discovery.md`, each with six questions. One is whether the repo gets a licence; MIT is suggested.
- **Travel Hub, T11:** the draft advises against building a price tracker.
- **Travel Hub, T12, T15, B10 and B14:** run instructions kept outside the repo may need a few lines changed; the log says which.
- **Travel Hub, T14:** the hub now asks Open-Meteo for the weather, sending town names, positions and dates. The log says how to turn it off. The Packing tab needs a `packing.md` first.
- **Claude Hub, Q13:** two paths have to be set in `config.json` before the Setup page compares notes and instructions.
- **Genome Hub, B6:** the next `wgs run` redoes several stages and may score the polygenic scores again, which can take hours.
- **Still open from yesterday:** NFL Hub P11 (does `#/live` show today's games in a normal browser, and a minimum number of plays early in a season), Deep Roots D10a, Gospels Explorer O7.
- **Most projects:** merged `claude/wip-` branches can't be deleted by the runs. They can be deleted on GitHub's branches page.

### Checks

- The latest finished runs on `main` are green in all nine projects that have a workflow. Travel Hub has one now.
- CI failed once in NFL Hub (01:32 UTC) and once in Travel Hub (09:10 UTC). The next run was green in both.
- Fly Brain Sim has no workflow yet, so there is no result to read. C11 adds one.
- Today's first scheduled runs of NFL Hub's odds capture and Game Pass Companion's data refresh hadn't appeared by 16:32 UTC. GitHub usually starts both hours late (15:00 to 16:40 UTC on recent days), so this may only be a longer delay. NFL Hub's capture did run after a push at 02:49 UTC.

### What couldn't be told

- Whether the C9 run in Fly Brain Sim is still going. Its last log line and commit are from 15:58 UTC, well inside the 3-hour limit, so its lock was left alone.
- Whether a run started and stopped before pushing a lock.
- Time spent before a lock or after the last log line, so the times above are a little low.
- The quality of the work: this summary repeats what the logs say and re-checked none of it.

## 2026-12-27 (16:35 UTC, covers the 24 hours before)

**In short:** 54 items done in three projects. Nothing blocked, no stale locks, no failing checks on `main`. Seven projects not started by these runs.

"Items left" leaves out the extra bug hunt (Z1 and Z2) in each queue. Time worked is the sum of lock to done in the logs.

| Project | Done in 24 hours | Items left | Blocked | Time worked |
|---|---|---|---|---|
| Deep Roots (`time-tree-v1`) | 30: D1 to D13, H1 to H5, B1 to B4 | 0 | 0 | about 4 h 5 min |
| NFL Hub | 11: P1 to P11 | 20: L1 to L5, S1 to S5, B1 to B10 | 0 | about 2 h 30 min |
| Gospels Explorer | 13: O1 to O8, B1 to B5 | 0 | 0 | about 1 h 20 min |
| Finance Hub | 0 by these runs (B23 was logged as done outside them) | 36 | 0 | none |
| Travel Hub | 0 | 36 | 0 | none |
| Portfolio site | 0 | 3 | 0 | none |
| Claude Hub | 0 | 15 | 0 | none |
| Fly Brain Sim | 0 | 12: C1 to C12 | 0 | none |
| Genome Hub | 0 | 12 | 0 | none |
| Game Pass Companion | 0 | 5 | 0 | none |

Split items (D5a, D5b and so on) count once for each part done.

### Choices waiting under "For the owner"

Most lines there record a choice already made and how to reverse it. These ask for something:

- **NFL Hub, P11:** check once in a normal browser that `#/live` shows today's games. ESPN refused the cloud's automated browser, and the run couldn't tell whether real visitors are affected.
- **NFL Hub, P11:** should EPA per target and similar leaders have a minimum number of plays early in a season? It would change the rule in plan 10.1.
- **Deep Roots, D10a:** `first-world-war` doesn't mention the Armenian genocide. The fact-check rules forbid adding subjects, so it was left.
- **Gospels Explorer, O7:** the balance of the Jewish and Christian readings is an AI's judgment. The log names four passages worth showing to a reader from each side. The O2 log line adds that nobody who reads Hebrew has checked the line-ups.
- **All three:** merged `claude/wip-` branches can't be deleted by the runs. They can be deleted on GitHub's branches page.

### Checks

- Latest runs on `main` are green in Deep Roots, NFL Hub, Gospels Explorer, Finance Hub, the portfolio site, Claude Hub, Genome Hub and Game Pass Companion.
- Travel Hub and Fly Brain Sim have no workflow, so there is no result to read. Travel Hub's T1 adds one.

### What couldn't be told

- Whether a run started and stopped before pushing a lock. Only pushed lines and commits are visible.
- Time spent before a lock or after the last log line, so the times above are a little low.
- The quality of the work: this summary repeats what the logs say and re-checked none of it.
