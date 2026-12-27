# Cruise daily

Newest first. One section per day, written by the daily manager run from the logs, queues, commits and check results of the ten projects.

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
