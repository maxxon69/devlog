---
name: log-step
description: Write an AGENT_LOG.md entry for a finished development step (prompt → what the agent did → what the human changed and why). Use after a step's commit, or when the user asks to log a step / update AGENT_LOG.
---

# log-step

`AGENT_LOG.md` is part of the test assignment's grading (see `docs/SPEC.md` › "Coding agent — це частина оцінки"). Reviewers want an **honest** record: which prompts were given, what the agent produced, where it was wrong, and what the human changed by hand. Honesty beats polish. Never invent the human's part.

## Inputs

- Which step to log (number/title, or "the last step"). If unclear, ask.
- The commits that belong to the step. Find them with `git log --oneline` and confirm with the user if more than one candidate range exists.

## Procedure

1. **Read context.**
   - `AGENT_LOG.md` — current sections, the last step number and its heading style. Continue the numbering; never renumber old entries.
   - `git log --stat <range>` and `git diff <range>` for the step.
   - The user's original prompt for the step from this conversation. If the step was done in another session and the prompt isn't available, ask the user to paste it.

2. **Find human edits (hint only).** Commits in the range without a `Co-Authored-By: Claude` trailer, or uncommitted changes on top of agent commits, are likely human edits. Show them to the user as a short list of files/hunks. This is only a hint for the user, not content for the log.

3. **Ask the user for "What I changed and why".** Ask one direct question, e.g.:
   > What did you change by hand in this step, and why? (I found these possible edits: … ) Reply "nothing" if you didn't change anything.

   Rules:
   - Do **not** draft, guess, or paraphrase reasons. Write the user's answer as given (fix only typos and grammar; translate to English if the user agrees, keeping the meaning).
   - If the user changed nothing, write `Nothing.`

4. **Draft the entry** and append it at the end of the `## Log` section (before `## Key prompts`):

   ```markdown
   ### Step N: <short title>

   **Prompt:** <the user's prompt, verbatim or close to it; link a chat export if the user has one>

   **What the agent did:**
   - <what was produced: files, rules, components — concrete, with paths>
   - <problems the agent hit and how it found and fixed them (docs, logs, build, tests)>
   - <decisions the agent made without asking — mark them "review these">

   **What I changed and why:** <the user's answer from step 3>
   ```

   Keep it factual and short. Use the diff as the source of truth for "what the agent did", not memory. Do not praise the result.

5. **Propose candidates (don't write them yet)** for:
   - `## Key prompts` — if this step's prompt is one of the most important ones (the section needs 3–5 overall).
   - `## Where the agent was wrong` — if the agent made a mistake or a weak decision in this step that the user noticed or fixed (the section needs at least 2 overall): what was wrong, how it was noticed, what was rewritten.

   List the candidates and ask which ones to add. Add only what the user confirms, in the user's words. Replace the section's `_TODO_` placeholder when the first item is added.

6. **Show the final text** of everything you will write and wait for confirmation. Then edit `AGENT_LOG.md`.

7. **Commit** together with the step's other changes if the step isn't committed yet; otherwise as a separate commit `Log step N in AGENT_LOG`.

## Never

- Write "What I changed and why" yourself.
- Edit the README section «Рішення і компроміси» (human-only, see CLAUDE.md).
- Rewrite or "improve" older log entries.
- Overstate what the agent did or hide its mistakes.
