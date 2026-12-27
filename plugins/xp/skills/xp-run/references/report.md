# Run report

Use the checkpoint helper's `report` view. Resolve issue titles, parked proposals, release notes and the retro record by reference. Reconcile outcomes with GitHub, include unresolved kickoff gates and outstanding milestone/tag decisions (a milestone the agent closed is a result, not a question), and count each issue once. If no subagents or no context switch was available, say so. No raw worker logs. Report only measured token usage with coverage when available.

Use the `retro` view for outcome counts and measured usage through the last completed worker. Every numbered item must also live on GitHub (parked comment, release proposal or retro record). Return `route:done` and `gates` as ordered strings with the exact links and proposal numbers alongside the report. Only the coordinator writes the checkpoint. Preserve that order on recovery. Write each item under “Waiting on a human” so that it [can be answered from the report alone](../../xp-refine/references/questions.md): one or two sentences on the situation and what the proposal means for users, then the question. Show the user only this hand-over:

```markdown
## Run report
**Result:** <n> merged, <n> closed without PR, <n> parked
- #12 Login link — merged PR #31
**Decided without you:** assumptions from kickoff packets and issues that changed what got built, with links, or "nothing"
**Waiting on a human:** answer by number; "ok" accepts every proposal
1. #14 <title>: <situation> <question> Options: <each with its effect> — proposed: <answer>, because <reason>
2. #15 <title>: PR #33 changes <what, in plain words> in the protected `.github/`; <effect and risk> — proposed: merge
3. #20 kickoff — proposed: approve (PR #34)
4. Milestone "v1" is closed, release notes below — proposed: tag v1.0.0
5. Retro: <exact change to AGENTS.md> — proposed: apply
**Measurements:** when available, worker tokens (measured/attempts), coordinator tokens separately, elapsed worker time, observed fallbacks and confirmed switches vs requests; mark partial counts
**Next:** `xp-run` after your answers, or "nothing"
```
