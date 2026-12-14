# Worktree checkpoint

Run `node "<absolute path to xp-run/scripts/state.cjs>" <command>` in the target worktree. Locate the [helper](../scripts/state.cjs) relative to this installed skill, not the target repo. Pass its path to workers. Node and Git are required. The helper atomically replaces `xp/run-state.json` under `git rev-parse --absolute-git-dir`. This stays out of commits, survives branch changes and isolates linked worktrees. One writer at a time; don't run two coordinators here.

- `status` → `null` or only repo, scope, next role, active work and kickoff. `start owner/repo 'milestone:7'` (or `epic:12`, `ready`) initializes an empty run. On `done`, read `report` and resolve any numbered replies against its ordered gates **before** starting a new run. Don't restart just because context changed. Match the repository and scope; never silently replace a different unfinished run.
- `save` takes one JSON object on stdin. Use a quoted heredoc or a JSON encoder, never interpolate issue text into shell syntax. Supply only changed fields. `next`, `active`, `kickoff`, `retro` (record link) and `gates` (ordered decision references) replace their previous values. `result` replaces one issue's outcome, `event` updates one worker attempt. No transcripts, prompts, diffs, log output, secrets or approval flags.
- In the final save at each boundary, include the last `result` (including epic/release IDs) or `kickoff` with `merged:true` after confirmed cleanup, plus `active:null` and `next` (`select` or `retro`). After the atomic write, `save` emits `compact:true`, `next` and a fixed `handoff` pointing to `status`. A final `next:done` emits the same signal with `handoff:null`. Other successful writes are silent. This is a request for the coordinator, not proof of a context switch. See [OMP rollover](rollover.md).
- `report` → cursor plus results, gates and retro link. `retro` → review counts, exceptions and measured token totals by issue and worker, with coverage. Only the respective workers need these views.

## Save protocol

Before dispatch, save `next` and `active` with available issue/PR, branch, head, fix round, failed-check counts, red-branch repair flag, outstanding findings link and a fresh attempt ID. Give workers that ID and the issue number. Keep kickoff PR, epic IDs and packet links in `kickoff` until the run ends. For example, each line below is a separate `save` input:

```jsonl
{"next":"review","active":{"issue":12,"pr":31,"head":"<sha>","round":0,"attempt":"12-review-1"}}
{"event":{"id":"12-review-1","worker":"review","issue":12,"gap":"Missing expiry test, PR #31 review"}}
{"event":{"id":"12-review-1","worker":"review","issue":12,"tokens":1850},"next":"fix","active":{"issue":12,"pr":31,"round":1,"attempt":"12-fix-1","findings":"<review link>"}}
{"result":{"issue":12,"status":"merged","pr":31,"epicClosed":8,"release":7},"active":null,"next":"select"}
```

Workers save a short `event` only for exceptions: `failedChecks`, `gap`, `decision`, `scopeChange` or `correction`, each with a count or one line and evidence link. Before returning, persist outstanding questions on GitHub. Coordinator: include an `event` for **every** completed worker in the next save, even without exceptions. Use the same id and role, add `issue` if applicable and `tokens` only for host-reported usage of that invocation (input + output, never a session total or an estimate). Reuse IDs only when replaying the same observation, not for fresh attempts. Do not have a worker and coordinator count the same usage twice.

Write `merged`, `closed` (e.g. spike) or `parked` with issue number, PR if any, reason/question link and any epic/release IDs. For multiple affected issues save each separately before clearing `active`. A merged kickoff updates `kickoff`, not the issue counts. Keep non-issue gates on the milestone, kickoff or retro record. Save `next:wait` before presenting a kickoff, `next:retro` when no work remains, `next:report` with the retro link, and `next:done` with `active:null` at report delivery, preserving the ordered gates saved by the report worker. On a write/read failure don't compact or advance. Recover from GitHub and the last valid checkpoint; never guess missing approvals, review evidence or retry counts.
