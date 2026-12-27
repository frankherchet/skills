# Worktree checkpoint

Run `node "<installed xp-run>/scripts/state.cjs" <command>` in the target worktree. Use the [installed helper](../scripts/state.cjs), not a copy from a PR. Git and Node are required. Only the coordinator writes. Pass `finish` and `recover` one JSON object on stdin using a JSON encoder or a quoted heredoc. Never interpolate issue text into shell syntax. The private directory is `xp/` under `git rev-parse --absolute-git-dir`.

## Start and dispatch

- `status` → `null` or the run ID, revision, repository, scope, next role, active work, kickoff and busy flag. Match the repo and requested scope. Never resume on the strength of a note alone. For an existing 0.5 checkpoint without an ID, first stop the old coordinator, verify GitHub and use `adopt owner/repo 'milestone:7'` with the exact saved repo and scope. Check pending work before any dispatch.
- `start owner/repo 'milestone:7'` (or `epic:12`, `issue:12,13`, `ready`) → a new run ID and revision. Optional final argument: the project's [run options](options.md) as JSON. No new run before `done`. Resolve numbered replies using `report` before starting another run; completed state is archived as `<runId>.json`.
- `claim <runId> <revision> [host]` → the only live worker ticket, worker, tier and [routing preference](routing.md) (`modelRole` or `model`, both null for host defaults). Use **the revision just received**, never guess it. Only a successful claim permits dispatch. Stop a competing coordinator on a busy, stale or locked result. Never launch another worker on a rejected command. Neither `wait` nor `done` permits dispatch.
- `finish <runId> <ticket>` → the next role and revision, possibly a context signal. Use the exact worker outcome below. One ticket completes once. A failed validation writes nothing: correct the input, don't rerun the worker. After an uncertain response inspect `status` before acting. Never replay a retained signal.

## Outcomes

Every reply is a JSON object with `route`. Keep issue/PR numbers numeric. Attach only applicable `failedChecks`, `gap`, `decision`, `scopeChange` or `correction` (short evidence references). Only the coordinator adds [measured deltas](metrics.md) and, at boundaries, host-reported `contextPercent` on a 0–100 scale. Never estimate usage or pass transcripts, raw logs, secrets or approval flags.

| Worker | `finish` input |
|---|---|
| select | `{"route":"build","issue":12}` or `refine`, `check` or `cleanup` (include `pr` for the latter two); add `repair:true` for the red-branch repair. `select` after triage or filing the repair. `end` when blocked or exhausted. For kickoff name one representative epic as `issue`; `kickoff` to prepare, `wait` or `answers` for existing packets with `pr` and `kickoff:{epics,packets}`. |
| kickoff / answers | `wait` with `pr` and `kickoff:{epics,packets}` (IDs and links). Answers may instead return `check` after applying trusted decisions. Kickoff may return `check` with the same fields only under the kickoff policy `questions`; the helper rejects it otherwise. |
| refine | `ready` to reselect, `closed` for a completed spike. |
| build / check / fix | `{"route":"checked","pr":31,"head":"<sha>"}` after checks; include `human:true` under human merge policy. |
| review | `approve` with the reviewed `head`, `fix` with `head` and a `findings` link, or `check` on drift. Two fix rounds maximum; further findings route to `park`. |
| merge | `check` on stale evidence, `fix` with the `check` name and `findings` link on CI failure (third failure of that check parks), `park` with a reason at a gate, or `merged` with the exact `head` after confirmed merge. This always routes to a separate cleanup. |
| cleanup | `merged` after confirmed follow-up; include `epicClosed` and `release` IDs when applicable. A kickoff updates the packet record, not issue totals. |
| park | `parked` with `reason` and `link` to the question on GitHub. A worker that already parked an issue returns this directly. A parked red repair ends selection. |
| retro / report | `report` with the retro `link`, then `done` with `gates` (ordered strings containing links and proposal numbers). Use `[]` for none. |

`report` reads outcomes, gate references and the retro link. `retro` aggregates counts, review attempts, exceptions and measured usage. Only the respective workers need these views. Each attempt is recorded once; decisions are retained with their evidence, not overwritten on resume.

## Kickoff preflight

For `answers → check` and `kickoff → check` the coordinator must attach the **input** to the [dependency preflight](../../xp-issues/references/graph.md), not a worker's verdict. Collect it fresh for the correct `repo` with `graph:true`, including the representative epic and all packet epics and children. Use the run's numeric `scope.milestone` alone for a milestone, or `scope.issues` including the epic itself for an epic. Include `dependencies` arrays even when empty. Reconcile plan-only edges first. Keep both JSON files private and outside the checkout. From the worktree, use absolute paths to the outcome, snapshot and installed helper:

```bash
node -e 'const fs=require("node:fs"), read=p=>JSON.parse(fs.readFileSync(p)); console.log(JSON.stringify({...read(process.argv[1]),preflight:read(process.argv[2])}))' "$outcome" "$snapshot" | node "$helper" finish "$runId" "$ticket"
```

The helper evaluates the graph without persisting the snapshot. Findings or missing evidence leave the ticket live: keep work gated, reconcile and submit `wait` with follow-up questions if needed. Do not replay actions. Old runs already past answers must recheck the graph before continuing a kickoff. No graph grants approval.

## Recovery

On interruption, verify the old worker has stopped **before** releasing its claim. Have select reconcile read-only with [GitHub](select.md). If still running or uncertain, stop; no timeout steals a live ticket. `recover <runId> <revision>` requires `evidence` (a short verified reference) and a route:

- `cleanup` with `pr` for an already merged active PR, never another merge. `check` with `pr` if an interrupted build already opened a PR. `parked` with `link` and `reason` for an already posted question.
- `answers` only for an outstanding `wait` with verified approval. Otherwise keep waiting. Record session decisions against their packet before recovery.
- `resume` only for work still needed. Review and merge go back through checks. Reuse existing branches, comments and artifacts. Never repeat a side effect solely because its worker didn't return. If the interrupted action was completed, submit its verified outcome with the original ticket when available.

Recovery fences out old tickets; it cannot cancel GitHub operations. The short-lived `run-state.json.lock` contains the writing helper's PID. If a crash leaves it behind, stop and have the operator confirm the writer is gone before removing just that lock. Never bypass it automatically. After a successful boundary write only `compact:true` requests a switch. Follow [rollover](rollover.md) on OMP; `handoff:null` means no continuation.
