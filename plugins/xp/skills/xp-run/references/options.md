# Run options

At `start` pass the optional `Run options` JSON from the trusted project's `## XP Workflow` section as the final argument. Omit it for defaults. Keep the same options through all resumes. Example:

```json
{"kickoff":"questions","strategy":"adaptive","threshold":70,"workers":{"fix":"strong","merge":"standard"}}
```

## Kickoff policy

- `"kickoff":"approve"` (default when absent): a human approves every kickoff, and accepts agent-written criteria and ADRs.
- `"kickoff":"questions"`: the run stops only for [human-only questions](../../xp-refine/references/child.md#human-only-questions). Without one, the agent accepts the criteria and ADRs, records its assumptions in the packet and goes on. Answers to the questions are the approval.

Only the project's run options or the user in this session choose the policy; never switch it to get past a wait. Under `questions` the agent also [closes a finished milestone](../../xp-ship/references/release.md). It does not relax merge policy, review, checks or other project gates; protected paths need a human [pre-approval](../../xp-ship/references/merge.md#pre-approval).

## Context policy

- `always` (default): request a switch after a merged kickoff, each closed or parked issue, epic completion and a final report. One signal for coincident boundaries.
- `adaptive`: at those same boundaries use measured coordinator context usage. Request a switch at or above `threshold` (percentage, default 70). When unavailable rely on native maintenance. A milestone release or milestone report still requests a switch regardless of usage.
- `native`: save every checkpoint, but never request a switch, even for milestones. Leave timing entirely to the host.

A signal is not proof of compaction. Compare measured usage over representative runs before changing the default. Do not equate aggregate worker token usage with current context utilization.

## Worker models

| Tier | Roles by default |
|---|---|
| `small` | select, merge, cleanup, park, report |
| `standard` | build, check, fix, retro |
| `strong` | kickoff, answers, refine, review |

`workers` overrides the tier for individual roles. `hostModels` maps tiers to model preferences for each host. `models` is the shared fallback for tiers without a host-specific override. For example, `{"hostModels":{"claude":{"small":"sonnet"}}}` changes only small workers on Claude Code. See [worker model routing](routing.md) for all four hosts, precedence and permission limits. Worker choice never relaxes review independence, checks or human gates.
