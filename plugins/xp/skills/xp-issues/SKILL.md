---
name: xp-issues
description: Plan and steer work with GitHub Issues. Creates milestones, epics, features, bugs and spikes, triages, reports status, picks up answers to parked questions, and picks and routes the next issue. Use for planning, filing a bug or feature, backlog triage, "what's next" or milestone status.
metadata:
  version: "0.10.0"
  source: frankherchet/skills
---

# xp-issues

Keep the plan in GitHub Issues tidy and decide what happens next.

**Loop:** setup → **issues** → refine → implement | bugfix → ship → retro

## Before you start

1. Follow `## XP Workflow` in `AGENTS.md`. Most hosts have loaded the file already; read it only if the section is not in your context. If the section does not exist, run `xp-setup` first.
2. Use `gh` for all GitHub operations; if it is unavailable, use the host's GitHub MCP tools.

## Choose the goal level

Before you create an issue, decide how big its goal is:

| goal level | how to recognize it | becomes |
|---|---|---|
| epic goal | needs several work sessions, or covers a whole lifecycle | milestone or `type:epic` |
| feature goal | one actor gets one useful result in one go | `type:feature` |
| step | part of a feature goal | no issue; a criterion or task inside the feature. Only reused or complex steps get their own issue |

A feature whose main flow needs much more than ten steps is either described too finely (merge steps) or is two features (split it).

## Create

- **Duplicates first:** `gh issue list --state all --search "<keywords>"`. If one exists, link to it instead.
- **Milestone:** `gh api repos/{owner}/{repo}/milestones -f title="<title>" -f description="<goal>" [-f due_on=<ISO date>]`. The description states the goal in one or two sentences.
- **Epic:** `type:epic`, `status:triage`, a `prio:*` label, exactly one milestone. Body: goal, scope, out of scope.
- **Feature, bug, spike:** its `type:*`, `status:triage` and a `prio:*` label, attached to its epic as a sub-issue:
  ```bash
  child_id=$(gh api repos/{owner}/{repo}/issues/<child> --jq .id)
  gh api repos/{owner}/{repo}/issues/<epic>/sub_issues -F sub_issue_id=$child_id
  ```
  Without sub-issues, add `- [ ] #<child>` to the epic body.
- **Bug body:** steps to reproduce, expected behavior, actual behavior, environment, logs if any.

Breaking epics into issues happens here; criteria are written in `xp-refine`.

## Triage

For every issue in `status:triage`, or missing a `type:*`, `status:*` or `prio:*` label:
1. Close it as a duplicate (with a link) or as invalid (with a reason), or keep it.
2. Set one `type:*` and one `prio:*`. `prio:p0` is only for broken production or data loss.
3. Attach it to an epic and milestone if one fits.
4. Move it to `status:refining`, or straight to `status:ready` if it already meets the Definition of Ready.

## Status

Per milestone, report: open and closed counts, issues per `status:*`, every question under the decision label, and `status:in-progress` issues without activity for more than 7 days.
```bash
gh issue list --milestone "<title>" --state all --json number,title,state,labels,updatedAt
```

## Parked issues

At session start or on new replies, [apply trusted answers](references/parked.md) before selecting work.

## Next issue

Follow [Next issue](references/next.md) to check the default branch, scope the [GitHub collection](references/collection.md), rank work and verify the winning issue and PR before claiming. Route `build` to `xp-implement` or `xp-bugfix`, `check` to `xp-ship` and `refine` to `xp-refine`. On `triage` or `repair` use the steps above and reselect. Report the reason for `end`. Use [custom selector input](references/input.md) for nonstandard labels or MCP.

Before proposing kickoff approval, run the [dependency preflight](references/graph.md) over the whole proposed scope. Resolve blockers and recheck after changes; never treat `ok` as human consent.

## Rules

- Close a milestone only as in [release](../xp-ship/references/release.md). Moving an epic to `status:ready` approves its kickoff and follows the project's [kickoff policy](../xp-run/references/options.md#kickoff-policy).

## Hand-over

End with the hand-over from `## XP Workflow` in AGENTS.md. **Next:** the skill and issue chosen above, or `xp-run` for a newly planned epic or milestone.
