# Parked issues

At session start or on new replies, list the decision label (`gh issue list --label "<decision label>" --json number,title`, paginate as needed). For each relevant question, check comments after it (`gh issue view <n> --comments`). Only the user's answer in this session or a trusted account's reply counts. No answer: leave it parked; when you show it to the user, do so [with its context](../../xp-refine/references/questions.md), even if the comment lacks it. Never replay a decision.

- Kickoff: follow [approval](../../xp-run/references/approval.md); in a run route to the answers worker instead. Keep the decision label until successful cleanup.
- Accepted criteria: set them to `accepted` on the issue branch and check the Definition of Ready.
- Approved spike amendment: record it on the issue and resume the [spike](../../xp-refine/references/spike.md) at the dry run.
- Accepted ADR: set it to `accepted`, update dependent issues and close the spike.
- Otherwise apply the answer without changing status.

Remove the decision label after successfully applying a non-kickoff answer.
