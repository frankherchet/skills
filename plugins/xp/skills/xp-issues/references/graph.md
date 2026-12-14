# Dependency preflight

Before kickoff, collect a fresh graph for the proposed scope and inspect the result. For example, write this configuration outside the checkout, substituting the repository, scope and project label mappings:

```json
{"repo":"owner/repo","graph":true,"scope":{"milestone":12},"labels":{"decision":"needs-human"}}
```

```bash
node <installed-skills>/xp-issues/scripts/issues.cjs collect config.json > issues.json
node <installed-skills>/xp-issues/scripts/issues.cjs graph issues.json
```

`graph -` reads the same collected JSON from stdin. `scope.issues` and `scope.milestone`, when both supplied, intersect. An absent scope includes the repository; an empty scope does not authorize a kickoff. Collection must include all requested issue IDs and recursively reachable local blockers, including closed ones. Collection failures are not evidence of an unblocked graph. For equivalent input, use issue-number arrays in `dependencies`; include closed local issues to prove satisfaction. `blocked: true` without a complete explanation fails closed. Foreign or unidentifiable blockers use `dependencyIssues` records with `local`, `repo`, `number`, and `state`; `dependencyIncomplete: true` marks incomplete data. Never assume a same-number issue in another repository is local.

The JSON result has deterministic ascending issue-number order:

- `ok`: preflight is clear; `empty`: no open scoped issues.
- `scoped`: non-closed issue numbers in the scope, including unknown states so they fail closed. `executable`: independent, ready, valid, non-epic scoped issue numbers with no outstanding blockers or human gate. This is informational, **not permission to dispatch in parallel** or to bypass selection, default-branch repair, unfinished work, or approval.
- `missing`: `{issue, dependency}` for missing local blockers, or `issue: null` for a missing explicit scope ID. `crossScope`: `{issue, dependency}` for open local blockers outside the scope.
- `external`: `{issue, repo, number, state}` for open or unknown foreign blockers; unknown fields are null. `incomplete`: issue numbers with incomplete or unexplained blocker data. `invalid`: reachable issues with invalid workflow labels or unknown state.
- `cycles`: sorted arrays of issue numbers in each dependency cycle, including self-cycles. `inversions`: `{issue, dependency}` where higher-priority work depends on lower-priority open work.
- `gates`: `{issue, blockers}` for scoped work waiting on decision-labelled issues, including gates propagated along dependency chains. The scoped epic's own decision label does not block preparing or checking its kickoff approval; an epic remains a gate for work that depends on it. Separately exclude children of parked epics even when no dependency edge records that relationship.

Closed local and foreign blockers are satisfied. Open dependencies within the scope are expected and do not by themselves make `ok` false; cycles, priority inversions, missing or external/cross-scope blockers, incomplete or invalid data, human gates, and an empty scope do. Resolve or explicitly route each problem through the project's human gates before proceeding; do not silently broaden scope. A decision label can represent something other than kickoff approval, so inspect its actual question rather than treating this graph as approval.

Recollect and rerun before acting after approval, on resume, and whenever scope, dependencies, labels, or blocker state can have changed. Recheck the default branch and use the selector's red-branch repair rule across scope before kickoff or ordinary work. The graph does not approve a packet, determine trusted answers, claim an issue, or replace the selection and dispatch protocol.
