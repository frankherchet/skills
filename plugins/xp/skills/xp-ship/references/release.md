## 6. Milestone release

1. Generate release notes from **all** closed issues in the milestone:
   ```bash
   gh issue list --milestone "<title>" --state closed --limit <at-least-closed-issue-count> --json number,title,labels | node <installed-xp-ship>/scripts/release.cjs
   ```
   Verify the count against the milestone; the `gh issue list` default limit can truncate results. Alternatively fetch all pages via `gh api --paginate --slurp 'repos/{owner}/{repo}/issues?state=closed&milestone=<number>&per_page=100'`, exclude pull requests, then provide `{"complete":true,"pages":[[...],...]}` to the same script. Each issue must have `number`, `title` and `labels` as GitHub objects with `name`. Do not mark pages complete until all are retrieved. The read-only helper prints deterministic Markdown, sorted by issue number, using `type:feature`, `type:bug`, then Other (feature wins if both labels exist):
   ```text
   ## Features
   - Export data (#12)

   ## Fixes
   - Correct totals (#14)
   ```
   Empty groups are omitted. Save the output as the release notes only after reviewing it; the helper does not create releases or change GitHub.
2. **Close the milestone.** Close it yourself if the [kickoff policy](../../xp-run/references/options.md#kickoff-policy) is `questions`, AGENTS.md does not list closing a milestone as a human gate, the release notes are saved and a fresh read shows no open issue in it (a parked issue is open):
   ```bash
   gh api repos/{owner}/{repo}/milestones/<number> --jq .open_issues   # must be 0
   gh api -X PATCH repos/{owner}/{repo}/milestones/<number> -f state=closed
   ```
   Report it as done; `-f state=open` undoes it. Otherwise it is a human gate.
3. **Release tag:** always a human gate, if the project tags releases (`gh release create <tag> --notes-file <file>`), because it can publish or deploy.

For a human gate ask the user in interview mode; in autopilot put it under "Waiting on a human" in the hand-over, with the release notes.

In `xp-run`, save release notes and proposals once on the milestone (preserve its description) and return the reference. Never tag without human approval.
