## 1. Check

Fetch the default branch (`git fetch origin <default>`) and work on the issue’s branch. In this order. At the first failure, fix it or send it back to `xp-implement` or `xp-bugfix`, then start again. After 3 failed attempts at the same check, park the issue.

1. **Tests.** Full suite and lint command from AGENTS.md; everything passes. If the full suite already passed on this exact commit in this context, do not run it again; still run lint unless it too already passed on this commit.
2. **Traceability.** Every criterion in the issue's `Requirements:` line has at least one test that names it:
   ```bash
   for id in REQ-012.1 REQ-012.2; do grep -rqF "$id" <test dirs> && echo "ok $id" || echo "MISSING $id"; done
   ```
   For a bug, a test names the issue (`#34`) or the affected criterion.
3. **Scope.** Compare `git diff origin/<default>...HEAD` with the issue. Flag changes no criterion asks for.
4. **Around the diff.** Breakage often hides in code the diff does not show. For every function, type, field, route, config key or file the diff changes, renames or deletes, find its users outside the diff (`git grep -n "<name>"`), read them and check they still work, including templates, serializers, migrations and docs.
5. **Simplicity.** Check against "Reuse before you write" in `xp-implement`: new dependencies without a reason, code that rebuilds something the project or platform already has, leftover overbuilding. And the other direction: input checks, data-loss handling, security and accessibility must still be there.
6. **Requirement ID collisions.** Another branch may have taken the same new ID:
   ```bash
   for id in $(git diff origin/<default>...HEAD -- <requirements file> | grep -E '^\+ *- id: REQ-[0-9]{3,}$' | grep -oE 'REQ-[0-9]+'); do
     git show origin/<default>:<requirements file> | grep -qE "id: $id$" && echo "COLLISION $id"
   done
   ```
   Renumber each collision on this branch to a number free on both branches, and update the issue body and the tests.
7. **Definition of Done.** Every remaining item from AGENTS.md: docs, architecture, ADRs, project-specific items.

Record the checklist on the PR for this exact head. In a run return only the head and IDs or the parked reason. Preserve failed-attempt counts on the issue across workers.

## 2. Pull request

For an existing PR, push fixes, update check evidence and stop; never create a duplicate. For a new PR:

```bash
gh pr create --base <default> --title "<what>" --body "<body>"
```
The body has a summary, `Closes #<n>`, the criteria covered, how it was tested, and the check results. Set the issue to `status:review`.
