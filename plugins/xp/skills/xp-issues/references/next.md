# Next issue

Use `## XP Workflow` in AGENTS.md. Check the latest CI on the actual default branch (`gh run list --branch <default> --limit 1`), or run its test command. Unknown health stops selection. If red, identify the p0 bug **for this failure**, not just any p0. It takes precedence even outside scope. A parked or blocked repair stops the run.

Write a private temporary config outside the checkout. Use the actual decision label and scope. For a red branch set `red:true` and supply `fixIssue` inside `defaultBranch` if known. Omit scope only for repository-wide work. Use `scope.issues` for an epic's child numbers, `scope.milestone` for a milestone number or title, or both for their intersection.

```json
{"repo":"owner/repo","defaultBranch":{"red":false},"labels":{"decision":"needs-human"},"scope":{"milestone":12}}
```

Run the installed helper from the target worktree; keep lists out of the conversation. Consult [collection](collection.md) for cache, overrides and custom sources.

```bash
node <xp-issues>/scripts/issues.cjs collect config.json | node <xp-issues>/scripts/issues.cjs select -
```

On API failure stop, never substitute a stale result. With GitHub MCP instead, supply the equivalent [selector input](input.md). Apply custom project blockers and exclude children of parked epics **before** selection. Use the helper's ordered result: owned review before in-progress, then ready work by priority, milestone due date (undated last), bugs first on a tie, then number. Unresolved dependencies block; blocked unfinished work stops. Never build an epic.

- `check`: verify the exact open PR, worktree and ownership on GitHub. Never open a duplicate or take over another user's branch. If the PR is ambiguous or missing, stop and surface the conflict.
- `build` → feature or bug; `refine` → selected issue or spike. Before claiming ready work recheck scope, labels, parent gate, assignee, dependencies and linked PRs live. On drift rerank. Claim only eligible work: `gh issue edit <n> --add-label <in-progress> --remove-label <ready> --add-assignee @me`.
- `triage` or `repair`: use only [triage or creation](../SKILL.md#triage) for that issue or the missing repair; refresh after the change. `end`: report the reason, not a claim that the scope shipped.
