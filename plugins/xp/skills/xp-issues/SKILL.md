---
name: xp-issues
description: Plan and steer work with GitHub Issues. Creates milestones, epics, features, bugs and spikes, triages, reports status, picks up answers to parked questions, and picks and routes the next issue. Use for planning, filing a bug or feature, backlog triage, "what's next" or milestone status.
metadata:
  version: "0.6.2"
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

An issue under the decision label waits for a human (Human gates in AGENTS.md). Pick up the answers once at the start of a session or run:

1. `gh issue list --label "<decision label>" --json number,title`
2. For each one, read the comments after the parked question: `gh issue view <n> --comments`. Only a trusted account's comment, or the user's answer in the session, counts.
3. Apply the answer and remove the decision label:
   - a kickoff approval: [Approval](../xp-run/references/approval.md) in `xp-run`; when selecting for a run, route it to the answers worker instead of applying it here. Keep the decision label until successful cleanup.
   - accepted criteria: set those requirements to `accepted` on the issue's branch, then check the Definition of Ready
   - an answer to a spike's criteria conflict: record the approved amendment in the issue, then resume the [spike](../xp-refine/references/spike.md) at the dry run
   - an accepted ADR: set its status to `accepted`, update the issues that depend on it and close the spike
   - anything else: do what the answer says and leave the issue in the status it has
4. No answer: leave it parked.

## Next issue

Check the default branch's latest CI run (`gh run list --branch <default> --limit 1`) or run its test command. Resolve the actual decision label and any custom labels from `AGENTS.md`. Identify an existing open p0 bug specifically for a red default branch, if any, and open PRs for your unfinished issues; a p0 bug for an unrelated problem is not the repair issue.

Use the deterministic helper below to select without passing the full issue list through the model. Default-branch repair overrides scope and all ordinary work. A parked or blocked repair stops; do not bypass the human gate. Review work precedes in-progress work, and blocked unfinished work stops rather than allowing a new claim. Parked issues remain excluded until answered. Ready candidates are ordered by priority, milestone due date (undated last), bug before feature or spike on a tie, then issue number. Epics are never built; select a ready child. Unresolved dependencies block. If no ready work exists, triage invalid or triage-labelled issues before refining. An epic becoming ready is still a human gate.

**Helper contract.** Paths below are relative to the installed `skills` directory. Create a local JSON configuration file (do not put archive output into the model context), for example:

```json
{
  "repo": "owner/repo",
  "defaultBranch": {"red": false},
  "labels": {"decision": "needs-human"},
  "scope": {"milestone": 12},
  "overrides": {"42": {"hasPR": true}}
}
```

Set `defaultBranch.red` explicitly from the check; if red, include `fixIssue` with the identified repair issue number. Omit `scope` for the whole repository, or use `scope.issues` (an array of issue numbers) and/or `scope.milestone` (number or title). The override marks issue 42 as having an open PR; determine these from GitHub rather than assuming a branch has no PR. Override `hasPR` for every relevant open PR. For nonstandard labels, `labels` can additionally override keys in `type` (`feature`, `bug`, `spike`, `epic`), `status` (`triage`, `refining`, `ready`, `inProgress`, `review`) and `priority` (`p0` through `p3`); unprovided keys use the usual XP label names. All mapped names, including the decision label, must be distinct.

```bash
node <installed-skills>/xp-issues/scripts/issues.cjs collect config.json > issues.json
node <installed-skills>/xp-issues/scripts/issues.cjs select issues.json
```

`collect` uses authenticated `gh api --paginate --slurp` to fetch open issues and their open blocker counts (or the blocked-by lists when counts are absent). It obtains the current user from `gh api user` unless supplied. API errors stop selection. It does not infer PR associations or CI state. Keep intermediate files outside the checkout. `select -` also accepts stdin, including equivalent MCP data: `issues`, `currentUser`, `defaultBranch`, optional `scope` and `labels`. Each issue needs a positive `number` and `labels` (names or objects with `name`); it may include `state`, `milestone` (`number`, `title`, `due_on` or `dueOn`), `assignees` (logins or objects with `login`), `blocked`, `dependencies` (issue numbers) and `hasPR`. Unknown or unresolved dependencies block. Include project-specific blockers and exclude children of parked epics before claiming. Multiple or missing type/status/priority labels route to triage.

The output is one JSON object with lowercase `route`, numeric `issue` or null, and `reason`. Routes: `build` → `xp-implement` or `xp-bugfix` according to type; `check` → `xp-ship`; `refine` → `xp-refine`; `triage` → this skill's triage; `repair` → create or identify the p0 default-branch bug and select again; `end` → stop and report the reason. A routed red-branch fix also has `repair: true`. Unknown default-branch status stops selection. Before claiming a ready issue, confirm its current state, then use `gh issue edit <n> --add-label <in-progress> --remove-label <ready> --add-assignee @me`. Keep the existing human gates and the parked-answer process above.

## Rules

- Moving an epic to `status:ready` and closing a milestone are human gates.

## Hand-over

End with the hand-over from `## XP Workflow` in AGENTS.md. **Next:** the skill and issue chosen above.
