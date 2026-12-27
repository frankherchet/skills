---
name: xp-ship
description: Check, review, merge and close finished work. Runs tests, traceability, scope and Definition of Done checks, opens the pull request, gets an independent review, merges, writes release notes. Use for "ship it", "open a PR", "is this done", "release the milestone", or after xp-implement or xp-bugfix.
metadata:
  version: "0.10.0"
  source: frankherchet/skills
---

# xp-ship

Work counts as done when it is checked, merged and closed, not when the code compiles.

**Loop:** setup → issues → refine → implement | bugfix → **ship** → retro

## Before you start

1. Follow `## XP Workflow` in `AGENTS.md`. Most hosts have loaded the file already; read it only if the section is not in your context. If the section does not exist, run `xp-setup` first.
2. Load only the reference for the current phase. When driven by `xp-run`, perform only the assigned role and return its short reply. Otherwise proceed in order, stopping when parked.

## Ship

1. [Check and open the PR](references/checks.md). In a run the build worker stops here.
2. [Independent review](references/review.md) for agent merges. Fix findings, repeat checks and obtain fresh review. For human policy skip agent review.
3. [Merge and follow-up](references/merge.md). Never bypass CI, protected paths (beyond a human pre-approval) or human gates. Fix failed checks under the same retry limits; a changed head needs new checks and review.
4. [Release notes and approvals](references/release.md) only for the last open issue of a milestone.

## Hand-over

End with the hand-over from `## XP Workflow` in AGENTS.md. **Next:** `xp-retro` after a milestone, an epic or a bug with a process gap; otherwise `xp-issues` for the next issue. When `xp-run` drives, it runs the retro once at the end of the run.
