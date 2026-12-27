# Ask so the human can answer

Assume the reader has not opened the issue for weeks, does not know the code and sees only your question. They must be able to decide without opening GitHub. This applies wherever a human decides: question tool, chat, kickoff packet, parked comment and run report.

## Before asking

- Is it still a [human-only question](child.md#human-only-questions) once you phrase it by its effect? If the options differ only inside the code, decide it yourself and record the assumption.
- Is it already answered? Search the issue, its comments, the epic and the requirements for earlier decisions. Never ask again; build on them and name them.

## Briefing

Once per issue, before its first question, in two to five plain sentences:

1. **What it is about:** the product area and who does what there.
2. **Today:** what happens now and why that is a problem.
3. **Planned:** what the user will be able to do afterwards.
4. **Already decided:** earlier decisions that limit the options, if any.

## Each question

- **Situation:** a concrete moment in which the choice matters, told from the user's side.
- **Question:** one decision, in everyday words.
- **Options:** two to four. Say for each what the user would notice and what it costs or rules out, not how it is built.
- **Recommendation:** first and marked, with the reason in one sentence. Say what is hard to change later.

Write in the language the human uses with you; in GitHub comments use the issue's language. Explain a term the first time or replace it. Requirement IDs, file names and issue numbers never carry the meaning: write what they say and put the ID in brackets at the end, if at all. State limits with their meaning (“stops after 30 minutes”), not as bare numbers.

## With a question tool

Forms often hide or cut the chat above them. So put the briefing into the text of the issue's first question, the situation into each question, and the consequence into each option's label or description. If a field is too short, shorten the wording, not the situation, and also send the full version as a message before the form. Offer “explain more” if the tool has no free-text answer. List the assumptions the user may correct in full; never ask for changes to assumptions they cannot see.

If the user answers “I don't understand” or asks back, explain with an example and ask again. That is not consent to the proposal.

## Example

Not answerable without the issue:

> #12 export. REQ-012.4 unclear, 10k limit from REQ-005.2 applies. Large exports? (a) sync, truncated (b) async job

Answerable:

> **Export orders as CSV (#12).** Support staff filter orders in the back office and copy them into a spreadsheet by hand, which takes long and causes mistakes. We are adding a button that downloads the filtered list. You already decided that only support staff may use it.
>
> **1. What should happen with very large exports?** Someone exports a whole year, about 50,000 orders. The page can deliver about 10,000 at once before it times out.
> - **Ask the user to narrow the filter (recommended):** they see “too many orders, choose a shorter period”. Quick to build, and nobody gets an incomplete file. A full year takes several downloads.
> - **Prepare it in the background and send a link by email:** any size works, but the user waits for the email, and files with customer data are stored for a while.

Last check: cover everything except the question. Could someone who knows the product but not this issue choose, and say what they will get? If not, rewrite it.
