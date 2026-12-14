# Run options

At `start` pass the optional `Run options` JSON from the trusted project's `## XP Workflow` section as the final argument. Omit it for defaults. Keep the same options through all resumes. Example:

```json
{"strategy":"adaptive","threshold":70,"workers":{"fix":"strong","merge":"standard"}}
```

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

`workers` overrides individual roles. `models` optionally maps tiers to exact model IDs allowed by the host. For example, if the host offers these aliases: `{"models":{"small":"fast","standard":"balanced","strong":"deep"}}`. Never invent a model ID. Use the returned model only when available and permitted; without an explicit mapping use the returned tier if the host supports classes. Otherwise omit the override and inherit the current model. No global setting changes, silent provider changes or duplicate dispatch on failure. A cheaper worker does not relax review independence, checks or human gates.
