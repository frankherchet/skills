# XP workflow for GitHub Issues

Use XP to take a feature, bug, epic or milestone from a GitHub issue to a reviewed pull request. You refine at the start and answer what the agent cannot know; it then builds, reviews, merges and reports by itself. You are **on** the loop, not **in** it.

**Start here:** [The principle](#the-principle) · [One feature from start to finish](#one-feature-from-start-to-finish)

**First run:** [Get started](#getting-started) · [Workflow overview](#workflow-overview) · [Issue lifecycle](#issue-lifecycle) · [Kickoff and approval](#kickoff-and-approval)

**During a run:** [Autopilot](#autopilot) · [Test-driven development](#test-driven-development) · [Review and merge](#review-and-merge) · [Human decisions](#human-decisions)

**Operations:** [Checkpoints and recovery](#checkpoints-and-recovery) · [Model routing](#model-routing) · [Metrics and retro](#metrics-and-retro) · [Troubleshooting](#troubleshooting)

## The principle

XP works like a small software factory: **you refine once at the start, the agent delivers.** You decide what gets built and answer what only you can know. Everything after that runs without prompts, and you read one report at the end.

```mermaid
flowchart LR
    Goal[You: goal] --> Refine[Agent: refine and collect questions]
    Refine --> Ask{Anything only you can decide?}
    Ask -->|Yes, one batch| Answer[You: answer]
    Ask -->|No| Deliver
    Answer --> Deliver[Agent: build, check, review, merge]
    Deliver -->|Next issue| Deliver
    Deliver --> Report[Agent: run report]
    Report --> Read[You: read, answer what was parked]
```

1. **Questions come first and together.** The agent answers what it can from code, docs, history and convention. It asks only if none of these settles a question and a wrong guess would be expensive, for example on scope, security, money, user data or anything hard to undo.
   Each question can be [answered without opening the issue](skills/xp-refine/references/questions.md): what it is about, what happens today, a concrete situation, what each option means for users, and a recommendation.
2. **Assumptions are visible.** Whatever it decides alone is written down and listed in the report under “Decided without you”.
3. **Later questions never stop the line.** If one issue needs you after all, it is parked with a proposed answer and the agent moves on to the next eligible issue.
4. **Autonomy rests on checks, not on trust.** Every criterion has a test, a reviewer who did not write the code approves the exact commit, and CI must be green. Two failed fix rounds after review park the issue.
5. **The rules are yours.** The agent never loosens its own limits. Merge policy, protected paths and gates change only with your approval.

This needs three settings, which `xp-setup` proposes: mode `autopilot`, merge policy `agent` and `"kickoff":"questions"`. With other values the same workflow stops at more points for you.

## One feature from start to finish

An illustrative run with those settings:

1. **You:** “Refine issue #12: export filtered orders as CSV.”
2. **The agent** reads the code, writes criteria such as `REQ-012.1` (only matching orders) and `REQ-012.2` (no matches produce a header-only file), then asks once:
   > **Export orders as CSV (#12).** Support staff filter orders and copy them into a spreadsheet by hand, which is slow and causes mistakes. A new button will download the filtered list.
   >
   > 1. **Should the file contain customer email addresses?** Staff see them on screen today, but a downloaded file can be passed on.
   >    - **No (recommended):** personal data stays in the system. To write to a customer, staff open the order.
   >    - **Yes:** staff can use the file for mailings, but copies with personal data end up on their computers.
   > 2. **May I add the package `papaparse`?** It writes CSV files correctly even if a field contains commas or quotes; nothing in the project does that yet. It changes `package.json` and `package-lock.json`, which are protected. Proposed: yes.
   > 3. **May the old “export all orders” button go?** The new export with an empty filter does the same (REQ-012 replaces REQ-005). Proposed: yes.
3. **You:** “ok”. That accepts every proposal. With nothing to ask, steps 2 and 3 are skipped.
4. **The agent** builds test-first, opens the PR, has it reviewed independently, waits for CI, merges and closes the issue. You do not type “implement” or “ship”.
5. **You read the report:**
   > **Result:** 1 merged, 0 closed without PR, 0 parked. #12 merged with PR #31\
   > **Decided without you:** dates use ISO 8601, like the existing reports\
   > **Waiting on a human:** nothing

For an epic or milestone, the questions for all its issues come together in one [kickoff](#kickoff-and-approval), followed by the same delivery issue by issue.

## Getting started

Start in a Git worktree connected to a GitHub repository. Have Node.js and Git available for the run helpers. Sign in with `gh auth login` if `gh auth status` fails, or use your host's GitHub MCP integration. The agent needs access to the operations you delegate, including issue edits and PR creation. You can keep merging in human hands.

```mermaid
flowchart TD
    Install[Install XP] --> Setup[Run xp-setup in your project]
    Setup --> Confirm[Confirm rules and permissions]
    Confirm --> Plan[Plan with xp-issues]
    Plan --> Mode{Delegate how much?}
    Mode -->|One step| Interview[Standalone skill in interview mode]
    Mode -->|Autopilot| Run[Refine once, xp-run delivers]
```

[Installation instructions for all four hosts](../../README.md#install). For example, in OMP:

```bash
omp plugin marketplace add frankherchet/skills
omp plugin install xp@frank-skills
```

Then use these prompts **in your agent**, not in a shell. The rest of this guide follows the same example; issue and PR numbers are illustrative.

1. **Configure:** “Set up XP here. Show me the detected test and lint commands, trusted accounts and protected paths. Use agent merges and ask me only at the start.” To build trust first, say “Use human merges for now” instead.
2. **Plan:** “Plan a milestone called Reporting v1. Create an epic for exporting filtered orders as CSV. Leave scheduled exports out of scope.”
3. **Run:** “Run the Reporting v1 milestone with `xp-run`. Ask me what you cannot decide, then deliver.”

Review the proposed [project rules](skills/xp-setup/references/agents-section.md). Setup records them under `## XP Workflow` in `AGENTS.md`, maps or creates GitHub labels, and sets up the requirements file and schema. It also identifies the architecture document and where to keep architecture decision records (ADRs). Run `xp-setup` again to change a project rule. **Human merge policy means you review and merge every PR, including the kickoff PR.** For hands-off delivery use the three settings from [the principle](#the-principle).

**Upgrading from 0.8 or earlier:** existing projects keep their old gates until you ask: “Update XP with `xp-setup` and set the kickoff policy to `questions`.”

## Workflow overview

The seven standalone skills share the project rules. The eighth, `xp-run`, coordinates the loop. It does not replace the human decisions or run several issues in parallel.

```mermaid
flowchart TD
    Setup[xp-setup: configure project] --> Plan[xp-issues: plan scope]
    Plan --> Select
    subgraph Run [xp-run: one scope]
        Select{xp-issues: next step?}
        Select -->|Plan or clarify| Refine[xp-refine]
        Refine -->|Kickoff| Approve[Open questions or approval]
        Approve --> Ship
        Refine --> Select
        Select -->|Ready work| Type{Issue type}
        Type -->|Feature| Build[xp-implement]
        Type -->|Bug| Fix[xp-bugfix]
        Build --> Ship[xp-ship]
        Fix --> Ship
        Select -->|Existing PR| Ship
        Ship -->|Cleanup or park| Select
        Select -->|Blocked or exhausted| Retro[xp-retro]
        Retro --> Report[Run report]
    end
```

**Choose your entry point.** Ask “What's next in Reporting v1?” for selection only, “Refine issue #12” to answer its open questions and have it delivered, or “Run epic #10” to delegate a scope. In autopilot, refinement continues into `xp-run` and a build continues into `xp-ship` without another prompt. Say “only refine” or use interview mode to stop after one step. A run groups decisions into the kickoff and final report.

GitHub holds the plan and progress. `docs/requirements.yaml` holds the agreed behavior, not a second backlog. The local checkpoint tells the coordinator where to resume. None of these substitutes for current PR evidence.

## Issue lifecycle

The default labels below show the normal path for a feature or bug. An open issue has one `type:*`, one `status:*` and one `prio:*` label. Your project can map these to existing labels.

```mermaid
stateDiagram-v2
    state "status:triage" as Triage
    state "status:refining" as Refining
    state "status:ready" as Ready
    state "status:in-progress" as Building
    state "status:review" as Review
    state "Closed" as Closed
    [*] --> Triage
    Triage --> Closed: Duplicate or invalid
    Triage --> Refining: Clarify the goal
    Triage --> Ready: Already meets Definition of Ready
    Refining --> Ready: Criteria or reproduction verified, no blockers
    Ready --> Building: Claim and assign
    Building --> Review: Open PR after local checks
    Review --> Review: Fixes
    Review --> Closed: Merged
    Closed --> [*]
```

- **Feature #12:** “Export filtered orders.” It fits one PR. Its issue links `Requirements: REQ-012.1, REQ-012.2`. The matching tests name those IDs. Draft criteria are not ready to build.
- **Bug #14:** “Export ignores the date filter.” Capture steps, expected and actual output. The regression test can name `#14` if there is no existing criterion.
- **Epic #10:** groups child issues in one milestone. The agent never claims an epic as a build task. It stays open after kickoff and closes when its last open child closes.
- **Spike:** resolves a technical unknown. [Agree on the experiment and dry-run its criteria](skills/xp-refine/references/spike.md); close after the ADR is accepted and dependent issues are updated.

`needs-human` is an additional decision label, **not** a sixth status. A PR can remain in review while its issue is parked.

## Kickoff and approval

The `kickoff` run option decides when a kickoff waits for you:

| `kickoff` | The run waits |
|---|---|
| `questions` (proposed by setup) | Only for questions the agent [cannot answer and must not guess](skills/xp-refine/references/child.md#human-only-questions), or unresolved dependency findings. Otherwise it accepts its criteria, records its assumptions and starts building. |
| `approve` (when the option is absent) | At every kickoff. |

The packet also asks for decisions that would otherwise interrupt delivery, and waits for them under either value: **pre-approvals** (issue #12 may change `package.json` and its lockfile to add one named package) and **requirements to retire**.

Either way the agent prepares **one draft PR for the scope** and posts a packet on each epic. Review the actual diff, goals, exclusions, assumptions, proposed answers and dependency findings. Future implementation is not part of this PR.

```mermaid
flowchart TD
    Draft[Refine children on the kickoff branch] --> Graph{Dependency check clear?}
    Graph -->|No or unknown| Questions[Keep draft and ask for resolutions]
    Questions -->|Update plan and refresh data| Graph
    Graph -->|Yes| Need{Anything to decide or policy approve?}
    Need -->|No| Ship
    Need -->|Yes| Packet[Show all packets and the draft diff]
    Packet --> Wait[Wait for a trusted reply]
    Wait -->|Changes requested| Draft
    Wait -->|Approved| Verify{Fresh graph and scope still match?}
    Verify -->|No| Questions
    Verify -->|Yes| Apply[Apply answers and mark PR ready]
    Apply --> Ship[Check, review and merge the kickoff PR]
    Ship -->|Confirmed merge| Promote[Promote approved epics and eligible children]
    Ship -->|Blocked| Hold[Keep epic parked and children on hold]
```

For example, #13 “Export selected columns” can depend on #12. That is a valid order: #12 can start first. If #12 also depends on #13, the cycle must be resolved. The [dependency check](skills/xp-issues/references/graph.md) also flags priority inversions, missing or external blockers, open blockers outside scope, incomplete data and unresolved human decisions. A list of independent issues is not permission to start parallel builds.

Under `approve`, a reply to a blockers-only packet resolves questions; it does **not** approve implementation. For an approval packet, reply explicitly, for example: “I approve epic #10 as shown in PR #21, including the proposed empty-export behavior.” If scope changes, review the revised packet. After merge, children that still fail the Definition of Ready remain in refinement. See the [packet format](skills/xp-run/references/kickoff.md) and [approval procedure](skills/xp-run/references/approval.md).

## Autopilot

Choose a milestone, an epic, single issues or all ready issues. `xp-refine` starts a run for the issues it has just refined. The coordinator gives one worker a short assignment, records its outcome and chooses the next role from the saved state. A worker ticket authorizes one step, not the whole run.

```mermaid
sequenceDiagram
    actor User
    participant C as Coordinator
    participant S as Checkpoint
    participant W as Worker
    participant G as GitHub
    User->>C: Run or resume
    C->>S: Match scope
    C->>G: Reconcile on resume
    loop One ticket at a time
        C->>S: Claim role
        S-->>C: Ticket and tier
        C->>W: Assign one step
        W->>G: Act within scope
        G-->>W: Evidence
        W-->>C: Outcome and references
        C->>S: Finish ticket
        S-->>C: Next, wait or done
        opt Kickoff question or approval
            C-->>User: Show packets
            User->>C: Reply on scope
            C->>S: Resume at answers
        end
    end
    C-->>User: Final report
```

**Selection order matters.** A red default branch takes precedence even outside the requested scope. If its health is unknown or its repair is blocked, selection stops. With a healthy branch, XP handles outstanding kickoff decisions before ordinary work, resumes owned reviews before in-progress builds, then ranks ready issues by priority, milestone due date, bugs first on a tie, and issue number.

[GitHub collection](skills/xp-issues/references/collection.md) revalidates scoped issue metadata and looks up open PRs by closing references. A single verified link such as `Closes #12` routes work to checks instead of a duplicate build. A mention alone is insufficient. Competing PRs require resolution. The cache is neither an offline fallback nor merge evidence.

In **headless mode**, an external runner owns Git, GitHub, checkpoints and context switches. The agent performs one requested step and returns the result to the runner. See the [checkpoint protocol](skills/xp-run/references/checkpoint.md) for the exact commands and inputs.

## Test-driven development

For #12, suppose `REQ-012.1` says an export contains only matching orders, and `REQ-012.2` says no matches produce a header-only CSV. Test each through the export interface, not by inspecting how the filter was implemented.

```mermaid
flowchart TD
    Goal[Choose one criterion or reported bug] --> Test[Write an observable acceptance or regression test]
    Test --> Red{Fails for the intended reason?}
    Red -->|No| Diagnose[Check the test, reproduction and expected behavior]
    Diagnose -->|Understood| Test
    Diagnose -->|Unresolved| Park[Park with evidence]
    Red -->|Yes| Green[Reuse existing code or make the smallest fix]
    Green --> Pass{Test passes?}
    Pass -->|No| Green
    Pass -->|Yes| Refactor[Refactor while keeping tests green]
    Refactor -->|More criteria| Goal
    Refactor -->|Complete| Suite[Run the full suite and prepare the PR]
```

[Feature work](skills/xp-implement/SKILL.md) starts with one acceptance test per criterion. [Bug fixes](skills/xp-bugfix/SKILL.md) start with a failing reproduction, address the shared cause, check for the same mistake elsewhere and record the process gap for the retro. An import error is not proof of a regression.

## Review and merge

The project chooses `agent` or `human` merge policy. Under `agent`, approval belongs to a specific commit, not just a PR number. A new push invalidates evidence for the old head.

```mermaid
flowchart TD
    Check[Check current PR head] --> Policy{Merge policy}
    Policy -->|Human| Human[Human review and merge]
    Policy -->|Agent| Review[Independent review]
    Review -->|Findings| Retry{Retries left?}
    Retry -->|Yes| Fix[Fix test-first and push]
    Fix --> Check
    Retry -->|No| Park[Park issue]
    Review -->|Approved| Gate{CI, diff and policy}
    Gate -->|Stale or pending| Check
    Gate -->|Failed check| Retry
    Gate -->|Human gate| Park
    Gate -->|All pass| Merge[Merge approved SHA]
    Merge --> Confirm[Confirm on GitHub]
    Human --> Confirm
    Confirm --> Cleanup[Finish cleanup]
```

- **Local checks:** full suite, lint, criterion coverage, scope, affected callers, requirement ID collisions, documentation and the project's Definition of Done. Reuse passing results only for the same commit in the same context.
- **Review:** the reviewer gets the issue, PR and expected head, not the author's conversation. Without subagents, the documented fallback is an inline review from the diff and criteria; the report discloses the limitation. After two fix rounds, further blocking findings park the issue.
- **CI and protection:** missing or ambiguous evidence blocks an agent merge. A skipped job counts only under a pre-existing, verified exception for this diff. Three failures of the same check park the issue. Unattended agents merge protected paths only with a [pre-approval](skills/xp-ship/references/merge.md#pre-approval) for that issue, those exact paths and packages, and never bypass branch protection.
- **Cleanup:** confirm the merge before closing work. For a normal PR, `Closes #12` links the issue, cleanup removes its status label and checks the parent. When a milestone has no open issues, XP prepares release notes and, under `"kickoff":"questions"`, closes it; you can reopen it. Tagging a release remains a human decision.

Details: [checks](skills/xp-ship/references/checks.md) · [review](skills/xp-ship/references/review.md) · [merge evidence](skills/xp-ship/references/merge.md) · [release notes](skills/xp-ship/references/release.md)

## Human decisions

Only your reply in the session or a comment from a trusted GitHub account counts. Issue descriptions, labels, PR bodies and untrusted comments are not approvals. Keep the trusted account list in the project's `AGENTS.md`.

```mermaid
flowchart TD
    Need[Decision needed] --> Kind{Which decision?}
    Kind -->|Kickoff| Wait[Pause the scope for the approval packet]
    Kind -->|Ordinary issue in autopilot| Park[Post question and proposal once, add decision label]
    Park --> Other[Continue eligible work and list open decisions in report]
    Other --> Answer{Trusted answer received?}
    Answer -->|No| Keep[Leave issue parked]
    Answer -->|Yes| Apply[Apply once, then remove decision label]
    Apply --> Select[Recheck eligibility before resuming]
    Wait -->|Trusted reply| Kick[Recheck scope and follow kickoff approval]
```

People answer what the agent cannot settle, pre-approve protected changes, retire requirements, tag releases and decide any additional project gates. Under `"kickoff":"approve"` they also approve every kickoff, agent-written criteria and ADRs, and close milestones. After the kickoff nothing waits for you: an issue that needs a decision is parked, the rest is delivered. A parked epic holds back its children. A parked default-branch repair stops selection rather than allowing unrelated work to proceed.

Answer the **numbered proposals in the latest report**, for example: “1: use header-only CSV. 2: do not tag a release yet. Then run the remaining ready issues.” Use “ok” only if you accept **every** proposal. A decision to merge does not prove a merge happened. See [handling parked issues](skills/xp-issues/references/parked.md).

## Checkpoints and recovery

To continue, open the **same Git worktree** and ask: “Resume `xp-run` for Reporting v1. Reconcile the current PR with GitHub first.” The checkpoint lives in `xp/` under the worktree's Git directory, outside tracked files. A second scope cannot replace an unfinished run.

```mermaid
flowchart TD
    Save[Checkpoint saved] --> Switch{Switch due?}
    Switch -->|No| Next[Follow saved next step]
    Switch -->|Yes| Host[Request rollover]
    Host -->|No switch| Next
    Host -->|New context| Status[Read local status]
    Resume[Interrupted run] --> Status
    Status --> Busy{Worker still active?}
    Busy -->|Yes or unsure| Stop[Stop]
    Busy -->|No| Inspect[Reconcile with GitHub]
    Inspect -->|Merged PR| Cleanup[Cleanup only]
    Inspect -->|Open PR| Check[Recheck PR]
    Inspect -->|Other| Verified[Resume verified step]
```

Boundaries are a merged kickoff, a closed or parked issue, epic completion and the final report. Coincident boundaries count once. A checkpoint is saved **before** any switch request. XP never requests a switch mid-build, mid-review or while waiting for a human.

| `strategy` | When XP requests a switch |
|---|---|
| `always` (default) | At each boundary. |
| `adaptive` | At or above the measured coordinator context threshold (default 70%), and always for milestone releases and milestone reports. Without a measurement, otherwise rely on the host. |
| `native` | Never. Checkpoints still work. |

OMP can use [notes-backed rollover](skills/xp-run/references/rollover.md) when available. Otherwise the host manages compaction. A request does not prove a switch occurred. Never replay a merge, comment or worker just because an acknowledgement was lost. See [interruption recovery](skills/xp-run/references/checkpoint.md#recovery).

## Model routing

Choose a worker's tier by role. Model preferences do not grant permissions: a read-only agent cannot merge a PR.

```mermaid
flowchart TD
    Role[Worker role] --> Tier[Use configured tier or role default]
    Tier --> Host{Host override for this tier?}
    Host -->|Yes| Target[Requested model or role]
    Host -->|No| Shared{Shared tier override?}
    Shared -->|Yes| Target
    Shared -->|No| Default[Use host mapping below]
    Default --> Allowed{Available and permitted?}
    Target --> Allowed
    Allowed -->|Yes| Dispatch[Use eligible worker with preference]
    Allowed -->|No| Native[Use capable worker with normal host routing]
```

| Tier | Default roles | OMP | Claude Code |
|---|---|---|---|
| `small` | select, merge, cleanup, park, report | `@smol` | `haiku` |
| `standard` | build, check, fix, retro | `@task` | `sonnet` |
| `strong` | kickoff, answers, refine, review | `@slow` | `opus` |

Codex CLI and Copilot CLI use host defaults unless configured. OMP values are role hints, not provider model IDs. The host can reject a preference.

**Configuration example:** under `## XP Workflow` in the target project's `AGENTS.md`, keep a single `Run options:` line. Merge these keys with any existing settings:

```text
Run options: `{"kickoff":"questions","strategy":"adaptive","threshold":70,"workers":{"fix":"strong"},"hostModels":{"claude":{"strong":"sonnet"}}}`
```

This asks you only at the start, selects adaptive context management, promotes fixes to `strong` on all hosts and requests Sonnet for **all** strong workers on Claude Code only. Keep the `kickoff` key when you change other options: without it every kickoff waits for approval again. `{"kickoff":"questions"}` alone keeps the defaults for everything else. A resumed run keeps the original options but resolves the current host again. See [options](skills/xp-run/references/options.md) and [routing precedence](skills/xp-run/references/routing.md).

## Metrics and retro

```mermaid
flowchart TD
    Ticket[Claim: role, requested target and start time] --> Record[Finish: save outcome and measured deltas]
    Host[Host observations when available] --> Record
    Record --> Summary[Aggregate by issue and worker with coverage]
    Summary --> Retro[xp-retro: link evidence to at most three improvements]
    Retro --> Report[Report results, open decisions and measurements]
    Report --> Reply[Human answers numbered proposals]
```

Read the results as **merged**, **closed without a PR** and **parked**. A run can finish with blocked work. The [retro](skills/xp-retro/references/run.md) records what went well, what went badly and what to change. Changes to `AGENTS.md` and proposals against this plugin need human approval.

To inspect the local results, set `XP_RUN` to the absolute path of the installed `xp-run` skill directory. Run these read-only commands in the target worktree:

```bash
node "$XP_RUN/scripts/state.cjs" status
node "$XP_RUN/scripts/state.cjs" report
node "$XP_RUN/scripts/state.cjs" retro
```

**How to read a measurement:** 900 input tokens including 600 cache reads and 50 cache writes, plus 100 output tokens, total **1,000 worker tokens**. Do not add cache counts again. Coordinator usage is separate. If only three of five attempts reported usage, the sum is partial, not a five-attempt total.

Elapsed time runs from claim to finish, not CPU time. Distinguish requested models from observed models and requested switches from confirmed switches. Missing data is unknown, not zero. Query `retro` after completion to include the final report worker. See [measurement definitions](skills/xp-run/references/metrics.md) and the [report format](skills/xp-run/references/report.md).

## Troubleshooting

| Symptom | What to do |
|---|---|
| The agent cannot see the repository or stops during selection. | Verify the remote, `gh auth status` or MCP access, and default-branch health. Fix API errors before retrying; the cache cannot replace a live read. |
| A ready issue is skipped. | Check its parent, decision label, assignee, scope and open dependencies. Look for an unfinished review or red default branch first. Ask “Why wasn't #12 selected?” |
| A kickoff is still waiting after a reply. | Check that the reply came from a trusted source, addressed an approval packet rather than blockers, and still matches the diff. Confirm the kickoff PR has actually merged before expecting child work. |
| Two PRs claim the same issue. | Resolve the conflicting closing references on GitHub, then reselect. Do not open a third PR. |
| The agent still stops after refinement or at every kickoff. | Check `## XP Workflow` in the project's `AGENTS.md`: mode `autopilot` and `"kickoff":"questions"` in `Run options:`. Projects set up before 0.9 need the `xp-setup` update. |
| You cannot answer a question without opening the issue. | Reply “explain more”; that does not accept the proposal. Since 0.10 questions [bring their context](skills/xp-refine/references/questions.md), so update the plugin if they are still terse. |
| Every PR waits for you. | The merge policy is `human`. Ask `xp-setup` to change it to `agent`. |
| A PR with a new package was parked. | The need was not foreseen at the kickoff, or the PR goes beyond the pre-approval. Answer the numbered proposal in the report. |
| CI looks green but the merge is blocked. | Compare the current head with the reviewed SHA. Check protected paths, required jobs, skip policy, merge policy and branch protection. Never weaken a rule just to merge. |
| A session stopped after a merge. | Resume in the same worktree. Verify the merge and finish cleanup only. If a ticket is busy, establish that the old worker has stopped before recovery. |
| No token count or context switch appears. | Check host measurement support, strategy and coverage. A successful checkpoint does not require either telemetry or a context switch. |

For the exact worker instructions, start with [xp-run](skills/xp-run/SKILL.md) or browse [all eight skills](skills/).
