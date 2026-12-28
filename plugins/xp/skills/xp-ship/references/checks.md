## 1. Check

Fetch the default branch (`git fetch origin <default>`) and work on the issue’s branch. In this order. At the first failure, fix it or send it back to `xp-implement` or `xp-bugfix`, then start again. After 3 failed attempts at the same check, park the issue.

1. **Lint and tests.** Cheapest first: build, type checks, lint and format, then the full suite from AGENTS.md, with long acceptance, emulator or hardware runs last. Everything passes. Start a long run only once the cheap checks are green, also after a fix. If the full suite already passed on this exact commit in this context, do not run it again; still run lint unless it too already passed on this commit.
2. **Traceability.** Every criterion in the issue's `Requirements:` line has at least one test that names it:
   ```bash
   for id in REQ-012.1 REQ-012.2; do grep -rqF "$id" <test dirs> && echo "ok $id" || echo "MISSING $id"; done
   ```
   For a bug, a test names the issue (`#34`) or the affected criterion.
3. **Scope.** Compare `git diff origin/<default>...HEAD` with the issue. Flag changes no criterion asks for.
4. **Around the diff.** Breakage often hides in code the diff does not show. For every function, type, field, route, config key or file the diff changes, renames or deletes, find its users outside the diff (`git grep -n "<name>"`), read them and check they still work, including templates, serializers, migrations and docs.
5. **Simplicity.** Check against "Reuse before you write" in `xp-implement`: new dependencies without a reason, code that rebuilds something the project or platform already has, leftover overbuilding. And the other direction: input checks, data-loss handling, security and accessibility must still be there.
6. **Requirement ID collisions.** From the repository root, run the installed sibling helper after fetching the default branch (resolve `<xp-refine>` to its skill directory):
   ```bash
   node <xp-refine>/scripts/requirement-ids.cjs check <repo-relative-requirements-file> origin/<default>
   ```
   It compares committed `HEAD` and fetched default with their merge base, including new criterion IDs under existing requirements. It prints JSON `{"base":"<commit>","collisions":[...]}`; exit 0 means none, exit 1 means collisions, exit 2 means an error. Duplicate IDs in any version are errors. A requirements file absent at a revision is empty. Follow `xp-refine`'s Requirement IDs procedure for supported YAML and handling noncanonical files; do not treat an error as a pass. Commit requirements changes before checking. Renumber collisions to IDs free on both branches, including affected criterion IDs, references, issue body and tests, then repeat the check.
7. **Definition of Done.** Every remaining item from AGENTS.md: docs, architecture, ADRs, project-specific items.

Record the checklist on the PR for this exact head. In a run return only the head and IDs or the parked reason. Preserve failed-attempt counts on the issue across workers.

## 2. Pull request

For an existing PR, push fixes, update check evidence and stop; never create a duplicate. For a new PR:

```bash
gh pr create --base <default> --title "<what>" --body "<body>"
```
The body has a summary, `Closes #<n>`, the criteria covered, how it was tested, and the check results. Set the issue to `status:review`.
