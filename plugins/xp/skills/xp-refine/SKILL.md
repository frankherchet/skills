---
name: xp-refine
description: Make issues ready to build. Works out stakeholder interests and failure conditions, writes testable criteria into the requirements file, maps epics, and runs spikes that end in an ADR. Then hands over to delivery. Use for "refine", "groom the backlog", "write acceptance criteria", "spike", or a status:refining issue.
metadata:
  version: "0.10.0"
  source: frankherchet/skills
---

# xp-refine

Turn a vague issue into one that can be built without further questions, then have it built. Refinement is the one conversation with the human; delivery follows without another prompt.

**Loop:** setup → issues → **refine** → implement | bugfix → ship → retro

## Before you start

1. Follow `## XP Workflow` in `AGENTS.md`. Most hosts have loaded the file already; read it only if the section is not in your context. If the section does not exist, run `xp-setup` first.
2. Read the issue, its comments, its epic and milestone, and the code it touches.
3. Use the default mode from AGENTS.md unless the user asks for another.
4. Work out a proposed answer for every step first, and write the criteria as if the proposals were accepted. Whenever you ask, load and follow [Ask so the human can answer](references/questions.md): the user must be able to decide without opening the issue. Then, by mode:
   - **Autopilot, the user asked for this refinement in the session:** they are present now and not later. Ask every [human-only question](references/child.md#human-only-questions) in one batch, plus "accept these criteria?" if the kickoff policy is `approve`. Nothing to ask: do not stop.
   - **Autopilot, nobody asked in the session** (scheduled or delegated work): never ask; park the question.
   - **Interview:** ask all open questions in one batch.
5. Commit what you write, never leave it in the working tree: in a kickoff on the kickoff branch (`xp-run`), otherwise on the issue's own branch (`git fetch origin && git switch -c <n>-<short-slug> origin/<default>`, commit `Refine #<n> (REQ-NNN)`, push). `xp-implement` continues on that branch.

## Refine a feature or bug

Follow [Refine one child](references/child.md) for stakeholder interests, failure conditions, criteria, splitting, blockers and the Definition of Ready. In interview mode gather answers before accepting any draft.

## Requirement IDs

Use the [ID allocator and YAML rules](references/ids.md) for every new requirement. Retain obsolete entries; never reuse an ID.

## Refinement from elsewhere

If the issue has a refinement block from a trusted account ([references/refinement-block.md](references/refinement-block.md)), start from it instead of from scratch: check it against the Definition of Ready, turn its criteria into requirement entries, and ask only about what is missing. When the user wants to refine with another assistant, for example by voice, give them the block format from that file so the result comes back in that form.

## Refine an epic or milestone

In autopilot start `xp-run` for it instead: its kickoff is the refinement, and delivery follows. Use the steps below in interview mode or when the user wants the refinement only.

1. Check that the goal is clear and is an epic goal.
2. **Goal map:** list every actor (people, roles, external systems) in scope and the feature goals each one has. Every feature goal needs a feature issue, and every feature issue must belong to a feature goal. Create the missing issues; flag the rest as out of scope or as a hint at a missing actor.
3. Make sure every child has a type and priority, then refine the children in priority order.
4. Run the [dependency preflight](../xp-issues/references/graph.md) across the whole proposal. Surface findings before requesting approval; recheck after changes. Moving an epic to `status:ready` approves its kickoff and follows the kickoff policy (`xp-run`).

## Spike

Only for a spike or open technical question, follow [Spike](references/spike.md): declare criteria, dry-run them for conflicts before measuring, then record evidence and the decision in an ADR.

## Deliver

In autopilot, continue in the same turn once the issue is `status:ready`: start `xp-run` with scope `issue:<n>` (all refined issues, and the children if it was split: `issue:12,13`). Do not ask whether to implement and do not end with a suggestion to do so. If a run is already unfinished in this worktree, do not replace it: say so in the hand-over.

Stop after the refinement only in interview or headless mode, as a worker of `xp-run`, when the user asked for the refinement only, or when nothing is ready.

## Hand-over

End with the hand-over from `## XP Workflow` in AGENTS.md. List the issues that are now ready, the ones still blocked and why, and the requirement IDs you added or changed. **Next:** `xp-run` for the ready issues, already started in autopilot; otherwise `xp-issues` to pick the next issue.
