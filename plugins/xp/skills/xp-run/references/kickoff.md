# Kickoff

One batch of work, one batch of questions for the whole scope. Do not ask along the way. On recovery reuse the existing branch, draft, requirements and packet comments.

1. With `xp-issues` ensure the milestone and epics exist. Use the goal map in `xp-refine` to create missing feature issues. Plan only; refine after creating the branch.
2. `git fetch origin && git switch -c kickoff-<short-slug> origin/<default>`.
3. Refine every child with `xp-refine` in priority order. Write criteria as `draft`. Resolve technical questions with a [spike](../../xp-refine/references/spike.md) after the criteria dry run; conflicts go into the packet, never silently change criteria. ADRs stay `proposed`. Collect every human-only question with a proposed answer. Do not promote children before approval.
4. Commit (`Kickoff: <scope title>`), push and open a draft PR: `gh pr create --draft --base <default> --title "Kickoff: <scope title>" --body "<one line per epic>"`. Its diff is what the human approves.
5. Post this packet as a comment on each epic and add the decision label. Return all packets and their links together for the coordinator to checkpoint and show in one message. No implementation before [Approval](approval.md).

```markdown
<!-- xp:kickoff -->
## Kickoff: <epic title>
**Goal:** who wants what, and why
**In scope:** one line per feature: #<n> <title> (REQ-NNN.1 to REQ-NNN.N)
**Out of scope:** …
**Criteria and ADRs:** PR #<pr>
**Decided without you:** one line per assumption that changes what gets built
**Questions:** numbered, each with a proposed answer, or "none"
**To approve:** answer the questions; "ok" accepts every proposal
```
