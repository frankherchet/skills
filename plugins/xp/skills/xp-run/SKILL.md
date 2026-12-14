---
name: xp-run
description: Run or resume the xp loop unattended. One kickoff for an epic or milestone, fresh workers for each issue, checkpoints and context compaction between issues, then one run report. Use for "run the milestone", "kick off this epic", "autopilot", "resume the run", "work through the backlog".
metadata:
  version: "0.5.1"
  source: frankherchet/skills
---

# xp-run

Orchestrate, don't implement. Keep only the scope, current step and short replies. A human approves the kickoff and answers the final report. Use autopilot and the project's `## XP Workflow` in AGENTS.md (if missing, run `xp-setup` first). In headless mode the external runner owns Git, GitHub, checkpoints and context switches; return one requested step at a time.

## Start or resume

Run `node "<this skill directory>/scripts/state.cjs" status` in this worktree first. Use the [checkpoint protocol](references/checkpoint.md) at startup or when needed. Start a new run for the named epic or milestone, otherwise all ready issues. Never replace an unfinished run. On resume, give a select worker the saved scope and cursor to reconcile with GitHub **before** dispatching the next step. A checkpoint cannot authorize a merge, approval or skip. On a new run or new human answers, have select pick up trusted decisions once, including replies to the previous report. Do not replay answers on every context switch.

## Dispatch

Use fresh subagents, sequentially in the same worktree. Give each only its role, relevant IDs, its instruction below, helper path, attempt ID and required input (answers, findings or evidence links). Include: “Autopilot. Never ask; park instead. Follow project gates. Record any failed checks, process gaps, decisions or scope changes via `save` with `event:{id,worker,issue,failedChecks?,gap?,decision?,scopeChange?}`. Return only the specified reply.” Resolve paths relative to this skill. Load only the named reference for that role. Without subagents follow the same steps inline, apply the inline review rule and disclose this in the report.

| Role | Worker instruction | Reply |
|---|---|---|
| select | [Select and reconcile](references/select.md) | next role and IDs, `WAIT`, or `END` |
| kickoff / answers | [Kickoff](references/kickoff.md) / [Approval](references/approval.md) | packets or `CHECK PR #p` |
| refine | `xp-refine` on the selected issue or spike | `READY #n`, `CLOSED #n` or parked |
| build | `xp-implement` or `xp-bugfix`, then [checks and PR](../xp-ship/references/checks.md) | `CHECKED #n PR #p <head>` or parked |
| check / fix | [Checks](../xp-ship/references/checks.md) on the PR branch; for fix, address findings test-first and push. For kickoff use [Approval](references/approval.md) instead | `CHECKED #n PR #p <head>` or parked |
| review | Independent [review](../xp-ship/references/review.md) of issue and PR at that head; for kickoff compare to [approved packets](references/approval.md), never the author's rationale | `APPROVE <head>`, `RECHECK` or blocking findings |
| merge / cleanup | [Merge and follow-up](../xp-ship/references/merge.md); cleanup only after a confirmed merge. For kickoff follow [Approval](references/approval.md) instead of closing issues | `MERGED #n PR #p` with closed epic / release IDs, `RECHECK`, `FIX` or parked |
| retro | `xp-retro` once for the run, using the checkpoint | record link and proposal references |
| report | [Run report](references/report.md) | final report only |

## Loop

1. Start with select. Save the next role and active IDs before dispatch. Record the outcome and available usage after each worker. `WAIT` shows the outstanding kickoff packet and stops. A new kickoff also stops after presenting all packets together. Resume with answers only on trusted approval, then check → review → merge under project policy.
2. Select → refine → select, or select → build (check for an existing PR). After checks, send agent-policy PRs to review; human policy goes straight to the merge worker to park for human review. Review findings → fix → fresh review, at most two fix rounds, then park. Preserve attempt counts across resumes. Only merge the exact checked and approved head. `RECHECK` invalidates stale evidence; `FIX` follows the failed-check limit in `xp-ship` and requires fresh checks and review after a push.
3. On `MERGED`, `CLOSED` or `PARKED #n — <reason/link>`, save the result and clear active work. Continue with select, **except** a parked repair of the red default branch goes straight to retro. Never start children of a parked kickoff. `END` → retro → report even with parked issues. Save the report's ordered decision references and show the report unchanged. No second summary.

## Context boundaries

After a merged kickoff, a completed or parked issue, a completed epic or the final report, **checkpoint first**. Coalesce coincident boundaries. Finish cleanup and persist decision/release references before `save`. Only the coordinator handles `compact:true`, once per boundary. Never request a switch mid-build, during review/fix, while waiting for approval or after a failed write.

- **OMP:** when `context_notes`, `new_context`, `read` and `grep` are all available, follow [notes-backed rollover](references/rollover.md). For an unfinished run save only `handoff` in the notebook, then request `new_context` separately. On `done`, clear only the XP pointer and deliver the report first.
- **Fallback:** without these tools (including ordinary Claude Code, Codex CLI and Copilot CLI sessions), leave native automatic compaction to the host. Continue with short replies and fresh workers. If the host explicitly exposes a callable compaction or continuation API, pass only `handoff`; never simulate `/compact` with text or shell commands. Report when no per-issue switch was possible.
- **After any switch:** reload this skill and run `status` in the same worktree. Reconcile before resuming the saved step. Do not replay a retained signal or reconstruct the run from chat. Missing or finished state never starts a run automatically. For `next:done`, deliver the report before switching; `handoff:null` means no continuation.