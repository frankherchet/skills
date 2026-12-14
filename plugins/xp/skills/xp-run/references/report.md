# Run report

Use the checkpoint helper's `report` view. Resolve issue titles, parked proposals, release notes and the retro record by reference. Reconcile outcomes with GitHub, include unresolved kickoff gates and outstanding milestone/tag decisions, and count each issue once. If no subagents or no context switch was available, say so. No raw worker logs. Report only measured token usage with coverage when available.

Use the `retro` view for measured usage through the last completed worker. Every numbered item must also live on GitHub (parked comment, release proposal or retro record). Save `gates` as the list of exact links and proposal numbers in display order before returning the report. On recovery preserve that order so replies by number stay unambiguous. Return only this hand-over:

```markdown
## Run report
**Result:** <n> merged, <n> closed without PR, <n> parked
- #12 Login link — merged PR #31
**Waiting on a human:** answer by number; "ok" accepts every proposal
1. #14 <question> — proposed: <answer>
2. #15 PR #33 touches `.github/` — proposed: merge
3. #20 kickoff — proposed: approve (PR #34)
4. Milestone "v1" is complete, release notes below — proposed: close it
5. Retro: <exact change to AGENTS.md> — proposed: apply
**Next:** `xp-run` after your answers, or "nothing"
```
