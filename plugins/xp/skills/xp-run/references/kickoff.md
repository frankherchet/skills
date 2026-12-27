# Kickoff

One batch of work, one batch of questions for the whole scope. Do not ask along the way. On recovery reuse the existing branch, draft, requirements and packet comments.

1. With `xp-issues` ensure the milestone and epics exist. Use the goal map in `xp-refine` to create missing feature issues. Plan only; refine after creating the branch.
2. `git fetch origin && git switch -c kickoff-<short-slug> origin/<default>`.
3. [Refine each child](../../xp-refine/references/child.md) in priority order. Keep criteria draft and ADRs proposed. Collect every [human-only question](../../xp-refine/references/child.md#human-only-questions) with a proposed answer, written so that the human [can answer it without opening the issue](../../xp-refine/references/questions.md); decide the rest and list it under “Decided without you”. Never silently change criteria or promote children.
4. Run the [dependency preflight](../../xp-issues/references/graph.md) on all proposed epics and children, including known blockers from the plan not yet represented on GitHub. Include findings and independent ready issues in the packet. For unresolved findings post questions and proposed fixes **instead of an approval request**; keep the draft, resolve, refresh and reissue before approval. An unreadable graph is not clear.
5. Commit (`Kickoff: <scope title>`), push and open a draft PR: `gh pr create --draft --base <default> --title "Kickoff: <scope title>" --body "<one line per epic>"`. Its diff is what gets approved.
6. Post this packet as a comment on each epic. Then:
   - **Policy `questions`, no human-only question, pre-approval or retirement to decide, no dependency finding:** set criteria and ADRs to `accepted`, commit, push and mark the draft ready (`gh pr ready <pr>`). No decision label. Return `check` with the PR, epics and packet links; continue with step 2 of [Approval](approval.md).
   - **Otherwise:** add the decision label. Return `wait` with all packets and their links together for the coordinator to checkpoint and show in one message. No implementation before [Approval](approval.md).

```markdown
<!-- xp:kickoff -->
## Kickoff: <epic title>
**Goal:** who wants what, and why
**In scope:** one line per feature: #<n> <title> (REQ-NNN.1 to REQ-NNN.N)
**Out of scope:** …
**Criteria and ADRs:** PR #<pr>
**Dependencies:** independent ready work, blockers, conflicts and proposed resolutions by number
**Decided without you:** one line per assumption that changes what gets built
**Questions:** "none", or per issue a briefing, then numbered on: situation, question, options with what the user notices, recommendation and why
**Pre-approvals:** numbered on: #<n> may change <exact protected paths> and add <packages>: what for, in plain words, and why nothing existing does the job; or "none"
**Retire:** numbered on: what users can do today that goes away, and what replaces it (REQ-NNN → REQ-NNN); or "none"
**To approve:** answer the questions; "ok" accepts every proposal. Without a wait: "not needed, no open questions"
```
