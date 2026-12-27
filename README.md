# frank-skills

Personal skills, plugins and agents that work in **OMP**, **Claude Code**, **OpenAI Codex CLI** and **GitHub Copilot CLI**.

## Plugins

| Plugin | What it does |
|---|---|
| [memento](plugins/memento/skills/memento/SKILL.md) | Agents keep short project memos in `.memento/`. At the start of every new session they get the memo index and are reminded to write memos for anything worth remembering across sessions. |
| [xp](plugins/xp/README.md) | Issue-driven XP workflow: one refinement up front, then autonomous issue-by-issue implementation and independent review, requirements traceability, and a run report. |

## Install

### OMP

```bash
omp plugin marketplace add frankherchet/skills
omp plugin install memento@frank-skills
omp plugin install xp@frank-skills
```

To update installed plugins:

```bash
omp plugin marketplace update frank-skills
omp plugin upgrade
```

### Claude Code

```
/plugin marketplace add frankherchet/skills
/plugin install memento@frank-skills
/plugin install xp@frank-skills
```

### Codex CLI

```bash
codex plugin marketplace add https://github.com/frankherchet/skills.git
```

Then enable `memento` and `xp` via `/plugins`. Codex only runs plugin hooks after you trust them: open `/hooks` once and approve the memento SessionStart hook.

### GitHub Copilot CLI

```bash
copilot plugin marketplace add frankherchet/skills
```

```bash
copilot plugin install memento@frank-skills
```

```bash
copilot plugin install xp@frank-skills
```

### Skills only (any agent, no hooks)

```bash
npx skills add frankherchet/skills
```

This installs just the skills, without session-start hooks. memento still works: when it writes its first memo, it adds a pointer line to the project's `AGENTS.md` so later sessions find `.memento/`.

## memento in short

```
.memento/
  INDEX.md             # one line per memo, injected at session start
  some-decision.md     # one memo per file: frontmatter + fact + Why + How to apply
```

- Memos are committed with the project, so never put secrets in them.
- Memos are clues, not truth. Agents verify them before acting on them and fix stale ones.

## xp in short

[XP user guide](plugins/xp/README.md) · [Workflow diagrams](plugins/xp/README.md#workflow-overview) · [Configuration](plugins/xp/README.md#model-routing) · [Troubleshooting](plugins/xp/README.md#troubleshooting)

**The principle:** you refine once at the start and answer what only you can know. The agent then builds, reviews, merges and reports without further prompts. [Read how it works](plugins/xp/README.md#the-principle) or follow [one feature from start to finish](plugins/xp/README.md#one-feature-from-start-to-finish).

Follow a milestone from planning to release, see where a human decides, and learn how to resume an interrupted run.

| Skill | Job |
|---|---|
| `xp-setup` | Once per project: configures the `## XP Workflow` section in AGENTS.md, creates labels, and adds the requirements file and its schema |
| `xp-run` | Delivers a scope unattended after one round of questions at the start, with fresh workers, local checkpoints, independent review and a run report |
| `xp-issues` | Plans milestones, epics and issues at the right goal level, triages, reports status, picks the next issue (a red default branch always comes first) |
| `xp-refine` | Makes an issue ready and, in autopilot, has it delivered: interests, failure conditions, then criteria; goal maps for epics; spikes that dry-run their criteria first and end in an ADR with measurements, verdict and uncertainty kept apart |
| `xp-implement` | Builds a feature test-first: an acceptance test per criterion, optional small unit-test steps, and reuse before new code |
| `xp-bugfix` | Reproduces a bug with a test, fixes the cause, looks for the same mistake elsewhere, names the process gap |
| `xp-ship` | Checks readiness to merge, opens the PR, obtains an independent review for agent merges, verifies CI on the exact PR head (skipped checks only under an explicit project policy), and handles protected paths and release notes |
| `xp-retro` | Evidence-based look back; up to three improvements become AGENTS.md rules, memos, issues, or issues against these skills |

Standalone skills share the `## XP Workflow` section and hand-over (result, waiting on a human, next skill). During `xp-run`, [selection](plugins/xp/skills/xp-run/references/select.md), [child refinement](plugins/xp/skills/xp-refine/references/child.md) and [run retro](plugins/xp/skills/xp-retro/references/run.md) use focused instructions instead of loading the complete standalone skills. Workers return short outcomes. The run ends with one report.

Requirements live in `docs/requirements.yaml` (JSON Schema validated), so scripts can read them. Progress is never stored there: issues link criteria with a `Requirements:` line, and tests name the criterion ID.

### Resuming an XP run

Ask for `xp-run` again in the same Git worktree. With Node and Git, it keeps a private [checkpoint](plugins/xp/skills/xp-run/references/checkpoint.md) under the worktree's Git directory, not in the checkout. It rechecks GitHub before continuing. Finish one run before starting a different scope in that worktree.

A run ID, a revision check and one active worker ticket prevent competing dispatches in the same worktree. A ticket cannot be completed twice. If a worker stops after merging, verify the PR on GitHub and resume cleanup, not another merge. Never take over an active worker. See [recovery and upgrades from 0.5](plugins/xp/skills/xp-run/references/checkpoint.md).

The XP skills use dependency-free Node helpers to [rank eligible issues](plugins/xp/skills/xp-issues/SKILL.md#next-issue), [allocate requirement IDs](plugins/xp/skills/xp-refine/SKILL.md), check branch collisions, [evaluate current CI and protected paths](plugins/xp/skills/xp-ship/references/merge.md), and [prepare release notes](plugins/xp/skills/xp-ship/references/release.md). These helpers do not write to GitHub or grant approval. The retro counts outcomes, review rounds and measured token usage by issue and worker, including coverage when measurements are incomplete.

### Selection and kickoff

[Issue collection](plugins/xp/skills/xp-issues/references/collection.md) limits reads to a milestone or explicit issue numbers, plus a red-default-branch repair even outside scope. It revalidates local metadata against GitHub and discovers open PRs via closing references. A single linked PR routes to checks rather than a duplicate build; competing PRs stop selection. Plain mentions do not establish ownership. Verify the winner live before claiming. The cache never provides merge evidence.

Before a kickoff goes ahead, [check the dependency graph](plugins/xp/skills/xp-issues/references/graph.md). The packet lists independent ready work, cycles, unknown or out-of-scope blockers, priority inversions and work waiting on human decisions. Resolve findings and recheck after changes. For external runners, the [answers-to-check transition](plugins/xp/skills/xp-run/references/checkpoint.md#kickoff-preflight) and the kickoff-to-check transition require a fresh dependency snapshot. A clear graph alone never lets a kickoff proceed: it also needs human approval or, under `"kickoff":"questions"`, a packet with nothing left to decide. Work remains sequential.

### Measuring a run

Run `node <installed-xp-run>/scripts/state.cjs retro` in the worktree to inspect [run measurements](plugins/xp/skills/xp-run/references/metrics.md). XP records claim-to-finish time by issue and worker, model preferences and context switch requests. When the host supplies evidence, the coordinator adds actual model IDs, fallbacks, confirmed switches and separate worker and coordinator input, output and cache counts. Missing measurements stay unknown; compare coverage before comparing totals. These counters stay in the local checkpoint. No host configuration change is needed.

### Context management in `xp-run`

XP checkpoints after the kickoff merges, after each completed or parked issue, when an epic finishes and at the final report. Overlapping boundaries count once. The checkpoint is written **before** requesting a context change. XP never requests one in the middle of a build or review.

Set `Run options:` in the project's `## XP Workflow` section in AGENTS.md. Keep the `kickoff` key when changing other options; without it every kickoff waits for approval. Example:

```text
Run options: `{"kickoff":"questions","strategy":"adaptive","threshold":70,"workers":{"fix":"strong"}}`
```

- `always` (default): request a switch at each boundary.
- `adaptive`: request one at or above the measured context percentage (default 70), and always for milestone releases and milestone reports. Without a measurement, rely on the host between milestones.
- `native`: checkpoint but leave all context switches to the host.

**OMP (optional, experimental):** open `/settings` → **Context** → **Compaction** → **Notes-backed context windows (experimental)**. The equivalent setting is `compaction.experimentalContextManagement: true`. It is off by default. Enabling it changes OMP's automatic context management for the session, not just XP. XP never changes this setting.

With `context_notes`, `new_context`, `read` and `grep` available, the coordinator saves a one-line pointer to the worktree checkpoint and requests a fresh context window. OMP keeps the notebook, latest request and recent tool calls without generating another summary. The coordinator reads the saved status and checks GitHub before continuing. On completion it clears only its own pointer; the report never starts another run. See the [XP rollover procedure](plugins/xp/skills/xp-run/references/rollover.md) and [OMP context window documentation](https://github.com/can1357/oh-my-pi/blob/main/docs/compaction.md#experimental-notes-backed-context-windows).

**Claude Code, Codex CLI, Copilot CLI and OMP without these tools:** `xp-run` keeps using fresh workers and leaves automatic compaction to the host. It does the same if OMP's notebook already contains unrelated notes or a rollover request fails. A checkpoint does not force `/compact` after each issue. If interrupted, ask `xp-run` to resume in the same worktree.

### Worker model routing

`xp-run` reads the [routing reference](plugins/xp/skills/xp-run/references/routing.md) once at startup or resume. One set of skills works across hosts. No agent installation or global configuration change is required.

| Worker tier | Default workers | OMP role | Claude Code alias |
|---|---|---|---|
| `small` | select, merge, cleanup, park, report | `@smol` | `haiku` |
| `standard` | build, check, fix, retro | `@task` | `sonnet` |
| `strong` | kickoff, answers, refine, review | `@slow` | `opus` |

Codex CLI and Copilot CLI use their normal subagent settings unless configured. OMP roles select suitable agents, not arbitrary models: a read-only scout cannot merge. All preferences depend on available agents, permissions and host policy. If a preference cannot be used, the host chooses the model.

To route fixes as `strong` and request Sonnet for that tier only on Claude Code, set this line under `## XP Workflow` in `AGENTS.md`:

```text
Run options: `{"kickoff":"questions","workers":{"fix":"strong"},"hostModels":{"claude":{"strong":"sonnet"}}}`
```

For each tier, `hostModels` (`omp`, `claude`, `codex`, `copilot`) takes precedence over shared `models`, then host defaults. Combine these keys with any [existing run options](plugins/xp/skills/xp-run/references/options.md) in one JSON object. A resumed run keeps its options but resolves the host again.

## Development

```bash
npm test
```

See [AGENTS.md](AGENTS.md) for repo conventions.

## Acknowledgements

The xp plugin is written from scratch. Some of its ideas were inspired by:

- Kent Beck, Cynthia Andres: *Extreme Programming Explained* (fixing the default branch first, test-first work, tracing bugs back to the process)
- Alistair Cockburn: *Writing Effective Use Cases* (stakeholder interests, failure conditions before solutions, goal levels)
- [ponytail](https://github.com/DietrichGebert/ponytail) by Dietrich Gebert (reuse before new code, reviewing the code around a diff)

## License

[MIT](LICENSE)
