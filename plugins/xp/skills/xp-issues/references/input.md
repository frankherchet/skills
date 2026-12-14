# Custom labels and direct input

Use `labels.decision` and override individual keys in `labels.type` (`feature`, `bug`, `spike`, `epic`), `labels.status` (`triage`, `refining`, `ready`, `inProgress`, `review`) or `labels.priority` (`p0` through `p3`). Unspecified names keep XP defaults. All names must be distinct. Missing or conflicting labels route to triage, not a build.

For MCP or an external runner, `node <xp-issues>/scripts/issues.cjs select -` reads a JSON object with `issues`, `currentUser`, `defaultBranch`, optional `scope` and `labels` as in [Next issue](next.md). Supply fresh data, including any red-branch repair outside scope. Each issue needs a positive `number` and `labels` (names or objects with `name`). Include `state`, `milestone` (`number`, `title`, `due_on` or `dueOn`), `assignees` (logins or objects with `login`), `blocked`, `dependencies` (local issue numbers) and `prs` (verified open PR numbers) when applicable. Include the closed records needed to resolve dependencies. An unknown predecessor blocks. Legacy `hasPR:true` still routes to `check`, but identify the PR before dispatch.

Output: lowercase `route`, numeric `issue` or null, `reason`, `pr` when known and `repair:true` for a routed red-branch repair. Multiple open PRs stop selection. Nothing here substitutes for fresh review, CI, branch protection or approval.
