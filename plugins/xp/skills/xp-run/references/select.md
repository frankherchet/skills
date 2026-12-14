# Select and reconcile

Return only the route, IDs, reason and `repair:true` if applicable. Never pass issue lists or logs to the coordinator. On recovery perform **only step 2**, read-only, returning [recovery evidence](checkpoint.md#recovery).

1. Only for a new run or new replies: [apply trusted answers](../../xp-issues/references/parked.md) in scope. Use saved report order for numbered replies; route kickoff answers with packet IDs, never remove their decision label here.
2. On recovery verify repo, scope, current default branch health, active issue, assignee, decision label, branch, PR state and exact head against GitHub and the worktree. Check for completed side effects before repeating a claim, comment, commit, PR, merge, release note or retro. Never discard worktree changes. Return `cleanup` for a confirmed merge, `parked` for an existing question or `check` for a PR already opened by an interrupted build. Otherwise resume the saved phase. Preserve retry counts and invalidate stale checks and review; never infer approval. If evidence is insufficient stop rather than replay an unsafe action.
3. Follow [Next issue](../../xp-issues/references/next.md). Default branch repair wins even outside scope. Before ordinary work route unapproved epics to one `kickoff`, or `wait` for an existing packet. Exclude children of parked epics. Never claim an epic.
4. For `check` include the verified PR number. After triage or filing a repair return `select` to refresh. On `end` include the reason and any unresolved conflict as a `gap`. Do not dispatch parallel work.
