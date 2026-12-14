# Measuring an XP run

Only the coordinator collects measurements. `claim` saves the host, tier, requested target and start time automatically. At `finish` (or `recover` for a lost ticket), add only observed fields to the ordinary outcome, for example:

```json
{"route":"build","issue":12,"usage":{"input":900,"output":100,"cacheRead":600,"cacheWrite":50},"coordinator":{"input":125,"output":27},"actualModel":"provider/model-id","fallback":true,"contextSwitches":1}
```

- Use host usage metadata, not transcript sizes or a worker's guess. `usage` covers only this worker; `coordinator` covers only the parent since the previous recorded interval (first interval: run start). Never use a combined session total for both. In inline mode count inseparable use only once under the coordinator. Omit deltas if counters reset or overlap.
- Token counters are nonnegative integers. Normalize `input` to **include** cache reads and writes once. If a provider reports them separately, add them to uncached input first. `total` is input plus output; cache is not added again. Individual fields may be absent. Use `tokens` for a worker total alone. Unknown is not zero.
- `actualModel` is the model ID observed on the worker. `fallback` means the requested routing could not be used, not that an alias differs from the concrete ID. Omit if unknown. Never store raw host responses or credentials.
- `contextSwitches` is the number of confirmed coordinator switches since the preceding recorded interval, including native compaction if observable. Count a switch after the host confirms it, never on a request or acknowledgement. After a rollover include the delta in the next completed ticket. A final request without a subsequent observation remains unconfirmed.

`node <xp-run>/scripts/state.cjs retro` reads the current worktree checkpoint, even after `done`. `usage` counts worker totals and coverage by attempt, with sums by issue and role. `telemetry` includes worker and coordinator counters, `durationMs` by worker role and issue, model routes and fallback counts, and context requests versus confirmations. Each measured counter has `total` and `measured` (contributing attempts); compare to `usage.attempts` and label partial results. A missing counter has no samples. Duration is wall time from claim to finish, including orchestration overhead, not CPU time. Recovered attempts and old checkpoints without start times do not contribute durations. The report can see only completed attempts; query again after `done` to include the report worker. Nothing is sent to a metrics service.
