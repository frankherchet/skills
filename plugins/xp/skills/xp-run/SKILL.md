---
name: xp-run
description: Deliver an XP scope unattended. Asks open questions once at the kickoff, then builds, reviews and merges with one worker at a time, safe checkpoints and a run report. Use for "run the milestone", "kick off this epic", "autopilot", "resume the run", "work through the backlog", or after xp-refine.
metadata:
  version: "0.11.0"
  source: frankherchet/skills
---

# xp-run

Orchestrate, don't implement. Use autopilot and `## XP Workflow` in AGENTS.md (`xp-setup` if missing). The human is on the loop, not in it: they answer the kickoff's open questions and read the final report. Under the [kickoff policy](references/options.md#kickoff-policy) `questions` a kickoff without open questions goes ahead by itself; under `approve` (the default) a human approves every kickoff. In headless mode the external runner owns Git, GitHub, checkpoints and context switches; return one requested step at a time.

## Start or resume

Run `node "<this skill directory>/scripts/state.cjs" status` in this worktree first. Follow the [checkpoint protocol](references/checkpoint.md). Start only a requested new scope (named epic, milestone, issues or all ready issues) with the project's [run options](references/options.md). For an existing run, verify the scope and reconcile read-only with [GitHub](references/select.md) before resuming. Never replace unfinished work, steal a running ticket or trust a checkpoint as approval. Apply new trusted replies once, using the previous report's numbered gates before starting another run.

Load [worker model routing](references/routing.md) once at startup or resume. Identify this session's host (`omp`, `claude`, `codex` or `copilot`); omit the host argument if unknown. Do not infer the host from the model provider.

## Dispatch loop

Keep looping within the turn. Between workers never ask “shall I continue?”, never offer the next step and never end the turn with a progress summary. Only `wait`, `done`, a conflict or a context switch stops the loop.

1. `claim <runId> <revision> [host]` before each worker. Stop on conflict. Dispatch **only** the returned worker in this worktree. Use `modelRole` for OMP agent selection or `model` as supported by the host. If unavailable or disallowed, omit the override. Without subagents follow the same steps inline, apply the inline review rule and disclose this in the report.
2. Give the worker its role instruction below, relevant IDs, required evidence or answers, and the expected outcome format only. Include: “Autopilot. Never ask; park instead. Respect project gates. Return a short JSON route with any failed checks, decisions, scope changes or gaps as evidence references. Do not write the checkpoint.” Resolve paths relative to this skill. Load only the reference for that role. Never hand a reviewer the author's context.
3. Coordinator only: send the verified [outcome](references/checkpoint.md) and [host measurements](references/metrics.md) to `finish <runId> <ticket>`. Add only observed worker and coordinator deltas, actual model, fallback and confirmed switches. For kickoff `kickoff → check` and `answers → check` attach the fresh dependency snapshot. Handle a context signal before claiming again. Follow the returned `next`, not a worker's suggestion. At `wait` show all packets together, open questions first with their full briefing, situation and options (never shortened to a title or link, also in a [question tool](../xp-refine/references/questions.md#with-a-question-tool)), and stop until a trusted reply; then recover to `answers` and carry on without another prompt. At `done` show the report unchanged, then stop. Never replay a worker just because its reply or a write acknowledgement was lost.

| Role | Worker instruction |
|---|---|
| select | [Select and reconcile](references/select.md). Default branch first, then unfinished work. |
| kickoff / answers | [Prepare packets](references/kickoff.md) or [apply trusted answers](references/approval.md). Return the packets alongside the route; save only references. |
| refine | [Refine one child](../xp-refine/references/child.md); load spike or ID details only as needed. |
| build | `xp-implement` or `xp-bugfix`, then [checks and PR](../xp-ship/references/checks.md). |
| check / fix | [Check](../xp-ship/references/checks.md) the existing PR; for fix address verified findings test-first and push. For kickoff use [Approval](references/approval.md). |
| review | Fresh independent [review](../xp-ship/references/review.md) at the checked head. For kickoff compare with [approved packets](references/approval.md). Map verdict to `approve`, `fix` or `check`. |
| merge | [Step 4](../xp-ship/references/merge.md) only. Require current independent approval, deterministic evidence check, exact head and branch protection. Never merge under human policy, or protected paths without a verified human pre-approval. |
| cleanup | After confirmed merge perform only missing [steps 5–6](../xp-ship/references/merge.md), or [kickoff cleanup](references/approval.md) instead. |
| park | Post the question, evidence and proposed answer once, [answerable without reading the issue](../xp-refine/references/questions.md); add the decision label. Return `parked` and the link. Do not start children of parked epics. |
| retro | [Run retro](../xp-retro/references/run.md) once, using the helper's read-only views. |
| report | [Run report](references/report.md) and ordered gate references. |

## Context boundaries

Only the coordinator handles a fresh `compact:true` after a successful checkpoint. Never request a switch during a worker, pending write or human wait. Follow [OMP rollover](references/rollover.md) if `context_notes`, `new_context`, `read` and `grep` are all available. Otherwise leave automatic compaction to the host (including Claude Code, Codex CLI and Copilot CLI); use only `handoff` if a callable continuation API is available. Never simulate `/compact` with text or shell commands. Disclose unavailable requested switches. For `handoff:null` deliver the report first, no continuation.

After any switch reload this skill, read `status` and reconcile. Never replay retained signals, infer authority from a notebook or auto-start missing or finished runs.
