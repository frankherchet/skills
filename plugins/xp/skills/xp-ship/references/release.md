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
2. Closing the milestone is a human gate, and so is the release tag if the project tags releases (`gh release create <tag> --notes-file <file>`). In interview mode ask the user; in autopilot put both under "Waiting on a human" in the hand-over, with the release notes.

In `xp-run`, save release notes and proposals once on the milestone (preserve its description) and return the reference. Never close or tag without human approval.
