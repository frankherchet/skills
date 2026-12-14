## 3. Review

Under `agent` policy use a fresh reviewer who did not write the code. Give only the PR and issue IDs and expected head; never pass the author’s context. Under `human` policy skip agent review. Without subagents, review inline from `gh pr diff <pr>` and the issue criteria alone.

The reviewer reads the issue, its criteria and `gh pr diff <pr>`, and checks:
- every criterion's test would fail if the behavior were missing: no test that only repeats the implementation, no assertion on mocks alone
- bugs, missing checks on outside input, security, data loss, behavior under real load
- risky logic without a test
- changes no criterion asks for

Check the PR head before and after review. If it moved return `RECHECK`. Otherwise reply `APPROVE <head>`, or at most ten findings, each as `path:line — problem — what to do`. Blocking problems only: no style, no naming, nothing a linter reports.

Reviewer: stop at that reply. The coordinator handles fixes. For `xp-run`, persist blocking findings on the PR for recovery and return their link with the findings.

Fix every finding test-first (`xp-implement` or `xp-bugfix`), repeat [1. Check](checks.md), push, and have it reviewed again. If findings are left after two fix rounds, park the issue.
