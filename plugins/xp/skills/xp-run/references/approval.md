# Approval

A reply from the user or a trusted account answering the packet approves the kickoff unless it says otherwise. Check the exact packet and diff. A decision label, checkpoint or PR body is not consent. Record session decisions against the packet before a context switch. If approval cannot be established later, request it again rather than infer it.

Each worker performs **only its assigned step**. When invoked outside `xp-run`, follow the same sequence, with an independent reviewer and the same retry limits.

1. **Answers:** apply approved answers to criteria and ADRs on the kickoff branch. If an answer raises new questions, return just those in a follow-up packet and wait. Otherwise set the approved requirements and ADRs to `accepted`, commit and push. Mark the draft ready (`gh pr ready <pr>`). Return `check` with the PR number and a decision reference.
2. **Check / fix:** compare the PR with the approved packets. Address any findings without widening scope. Follow [checks](../../xp-ship/references/checks.md) for applicable tests, lint, scope, requirement ID collisions and changed documents. Do not require implementation tests for future criteria and do not open a second PR. Push any fixes. Return the checked head.
3. **Review:** independent comparison with the approved kickoff packet, criteria and ADRs, not future implementation. Apply the [review](../../xp-ship/references/review.md) reply and retry rules.
4. **Merge:** use [merge policy and CI evidence](../../xp-ship/references/merge.md), step 4 only. If blocked by a check, review, protected path or human merge policy, keep the epic parked and do not start its children.
5. **Cleanup after confirmed merge:** promote children meeting the Definition of Ready to `status:ready`. Keep others in `status:refining` with missing points in a comment. Move the approved epics to `status:ready` and remove their decision labels. Do not close the epics. Return the merged kickoff PR and epic IDs for the checkpoint.
