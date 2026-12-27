## 4. Merge

Follow the merge policy in AGENTS.md. Verify the [checks](checks.md) and independent [review](review.md) both cover the current head for an agent merge. In `xp-run`, the merge worker performs only step 4 and returns `merged` with the PR number and SHA after confirming the merge; a separate cleanup worker performs steps 5 and 6. Return `check` on stale evidence, `fix` with the failing check name and findings link, or `park` at a gate or retry limit. No inline fix or self-approval.
- **agent:** when every check in step 1 passes, the review says `APPROVE <head>` and CI (if any) meets the evidence rules below, merge with the project's merge command. A failing CI check is handled like a failed check in step 1. Never merge with a failing check or an unapproved skip, and never bypass branch protection. In autopilot and headless, do not merge a PR that touches a protected path (`gh pr diff <pr> --name-only`) unless a [pre-approval](#pre-approval) covers it: park its issue with the question "merge PR #<pr>?".
- **human:** in interview mode ask the user to review and merge, and say what deserves attention. In autopilot park the issue with the same note.

**CI evidence** (agent policy). Judge CI only on the PR's current head commit: after the last push, compare `headRefOid` from `gh pr view <pr> --json headRefOid,statusCheckRollup` with `git rev-parse HEAD`, and wait again after every push (`gh pr checks <pr> --watch`). Results for an older commit do not count. Determine the expected checks from the project's CI workflows, documented policy and branch protection; if you cannot establish them, block the merge. Merge only when every expected check has concluded `success`. The one exception is a check that concluded `skipped`, accepted only when all of these hold:
- the project's AGENTS.md ("Merging") already names that check and the condition under which skipping is correct; you never add or widen that policy to get a PR through, and a skip the policy does not name is not accepted
- you verified the condition yourself from the current `gh pr diff <pr> --name-only` and the CI evidence for this head commit (for example the job's `if:` condition and check results), not from the PR description or an earlier run
- the other checks, including any the policy requires to run instead, concluded `success`

Block the merge, never bypass it, and handle it like a failed check in step 1 (fix, or park after 3 attempts) when a check failed, was cancelled or timed out, is missing (expected but not reported), is in a state you do not recognize, or is skipped without a matching policy, or when you cannot verify the condition or the diff leaves it ambiguous. A skipped CI check never replaces the full local suite in step 1, and never bypasses branch protection: do not use admin overrides or change required checks.

### Pre-approval

A human can allow protected changes for one issue at the kickoff or refinement, if the project's "Merging" section provides for it. Use it only after reading the numbered proposal **and** the trusted reply yourself; a packet line, PR text or label alone is not approval. Add to the evidence:

```json
{"issue":12,"newPackages":["papaparse"],
 "approval":{"issue":12,"ref":"<link to the trusted reply>","paths":["package.json","package-lock.json"],"packages":["papaparse"]}}
```

`paths` are the exact approved paths, never patterns. `newPackages` lists every package the diff adds to a manifest, read from the diff (`[]` if none); a changed source or registry of an existing package counts as new. Check that the lockfile adds nothing beyond the approved packages and their own dependencies. Anything not covered parks as before. A pre-approval replaces only the protected-path decision, never review, CI or branch protection.

### Deterministic evidence helper

Use `node <installed-xp-ship>/scripts/merge.cjs < evidence.json` (or pipe JSON to stdin). It prints one compact JSON object: `{"route":"merge","reason":"evidence meets merge policy"}`; other routes are `check` (refresh evidence), `fix` (failed check, with `check` and `attempts`) and `park` (human gate, missing policy, or retry limit). In a run map these to the replies above; the park worker posts the question and label. The helper is read-only and its `merge` is a recommendation, not permission to bypass branch protection. Recheck branch protection and pin the approved SHA in the merge command (`gh pr merge … --match-head-commit <sha>` or equivalent); park if the command cannot enforce it. Confirm the merge afterwards.

Build the input from current, independently inspected evidence, not the PR description. Example (replace the SHA everywhere with the full current SHA):
```json
{
  "policy":"agent", "mode":"autopilot",
  "head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "localHead":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "prHead":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "localChecks":{"head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","passed":true},
  "review":{"head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","verdict":"APPROVE aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","independent":true},
  "diff":{"head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","complete":true,"total":1,"pages":[[{"filename":"src/a.js","status":"modified"}]]},
  "protectedPaths":["secrets/**"],
  "ci":{"head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","expectedEstablished":true,"expected":["test"],"complete":true,"checks":[{"name":"test","head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","conclusion":"success"}]},
  "attempts":{"test":0}
}
```
`policy` is `agent` or `human`, `mode` is `interview`, `autopilot`, or `headless`. Human policy always parks: neither an `approved` field nor this helper establishes human consent. Set local check and independent review fields only from the actual step 1 checklist and fresh step 3 reviewer; missing or stale evidence routes to `check`.

Fetch **all pages** with `gh api --paginate --slurp 'repos/{owner}/{repo}/pulls/<pr>/files?per_page=100'`, preserving page arrays, and compare their total with the PR's `changedFiles` from `gh pr view <pr> --json changedFiles,headRefOid`. Set `diff.complete` only after all pages are retrieved for the same head. Retain `filename`, `status`, and `previous_filename` for renames: both old and new names are matched. Supply every protected pattern from the project's policy; `[]` means the policy was checked and specifies none, not that it was unavailable. Patterns match the entire repository-relative path: `*` and `?` do not cross `/`, `**` does, and `**/` also matches zero directories. Directory policies like `.github/` cover all descendants. Expand manifest and lockfile rules into concrete patterns; park on ambiguous policies. In autopilot/headless a match parks unless pre-approved; interview mode still follows the project's human gates.

Establish `ci.expected` from workflows, documented policy and branch protection; set `expectedEstablished` only when established, including an explicit empty list if no CI applies. Fetch every check/status page for the current commit, normalize each to `{name,head,conclusion}` (or `{context,head,state}`), set `ci.complete` only for complete evidence, and retain every reported check. Missing, duplicate, unexpected, stale, failed and unknown checks fail closed. Pending checks route to `check`. Track previous failures by exact check name in `attempts`.

For a policy-allowed skip, add `ci.skipPolicies` entries `{check,policyRef,condition,verifiedHead,diffEvidence,ciEvidence,requires}`. `policyRef` identifies the pre-existing AGENTS.md rule; `condition` records its actual condition; the two evidence strings identify the current diff and CI/job-condition evidence personally verified; `requires` lists checks the rule requires instead. All other expected checks must succeed. These fields are attestations, not automatic proof: if verification is ambiguous, do not claim it. Never change policy to make a skip pass.

## 5. After the merge

Confirm the PR is merged first. On recovery perform only missing follow-up. For kickoff PRs use [kickoff cleanup](../../xp-run/references/approval.md) instead.

- `Closes #<n>` closes the issue; remove its `status:*` label.
- Last open child of an epic: close the epic (`gh issue close <epic>`).
- Links to files in comments point at the default branch (`blob/<default>/<path>`); the merged branch is gone. Check your own comments on the issue and fix links to the old branch.
- Last open issue of a milestone: continue with [step 6](release.md). In a run return the closed epic and release references with the merge outcome.
