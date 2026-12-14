## 6. Milestone release

1. Write release notes from the closed issues, grouped into Features, Fixes and Other, one line each with its issue number:
   `gh issue list --milestone "<title>" --state closed --json number,title,labels`
2. Closing the milestone is a human gate, and so is the release tag if the project tags releases (`gh release create <tag> --notes-file <file>`). In interview mode ask the user; in autopilot put both under "Waiting on a human" in the hand-over, with the release notes.

In `xp-run`, save release notes and proposals once on the milestone (preserve its description) and return the reference. Never close or tag without human approval.
