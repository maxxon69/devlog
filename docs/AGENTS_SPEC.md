# Agents Spec — DevLog in-product agents

Status: **agreed through Q&A**. Every decision in this document was made by the author; the agent only wrote down the answers.

Covers the shared agent foundation (`src/features/agents/`), Agent B (task decomposition) and Agent A (prioritization). Agent D (Code Scout) has its own spec: `docs/CODE_SCOUT_SPEC.md`. Agent C is not implemented.

## Requirements from SPEC.md (fixed)

- It must be a real agent, not one LLM request: it decides on its own or runs several steps based on the task context.
- At least one agent runs on a real API; others may be mocked, but this must be documented.
- The agent output is validated.
- B: from a task's title and description, the agent generates a structured list of subtasks and can create them in the app. If the task is vague, the agent asks for clarification before generating.
- A: the agent analyses the current task list and suggests where to start the day, with an explanation. It weighs priority, task age and status, and does not just return the top-ranked task.
- README describes each agent: steps and tools, how it decides what to do next, when it stops, its structured output and how it is validated, and 1–2 cases where it is wrong and how the product handles that.

## Foundation

### Provider and configuration

| Variable | Meaning |
|---|---|
| `OPENAI_API_KEY` | OpenAI key. Empty → mock mode turns on automatically. |
| `AI_MODEL` | OpenAI model id, default `gpt-6-luna`. |
| `AI_MOCK` | `true` forces mock mode even with a key. |

- Provider: OpenAI only (`@ai-sdk/openai`).
- Config is read from the environment on every run (`server/config.ts`), so tests can stub it.

### Mock mode

- Mock mode **swaps in the agent's result**: no LLM call and no tool loop. Each agent defines a heuristic `mock(input)`.
- The mock result goes through the **same zod and domain validation** as a real one.
- Responses carry `mock: true` and `trace.mockReason` (`env` or `no-api-key`), and the UI shows a "Mock" badge.

### Runner (`runAgent`)

An agent is an `AgentDefinition`: `name`, optional `limits`, `createAgent({ model, stopWhen })` (builds a `ToolLoopAgent`), `prepare(input)` (prompt and call options), `validate(raw, input)` (zod + domain → `ok` or `issues[]`), and `mock(input)`. The runner owns the rest:

- **Limits:** 8 steps, 60 s by default; an agent can override them. One deadline covers the whole run, including the repair.
- **Transport:** plain JSON (`agent.generate()`), no streaming.
- **Invalid output** (not JSON for the schema, no final answer, or domain issues): **one repair attempt**. The model gets its rejected answer back with the list of issues and is asked to fix them. A second failure → error.
- **Errors** (`AgentError` in `lib/errors.ts`, mapped by `lib/http.ts` to `{ error, code }`):

| Code | When | HTTP |
|---|---|---|
| `invalid_output` | output still invalid after the repair (or an invalid mock result) | 502 |
| `provider_error` | OpenAI API call failed | 502 |
| `step_limit` | loop hit the step limit (`stoppedBy = stop-condition`) | 504 |
| `timeout` | deadline passed | 504 |

- Tool errors do not fail the run: the AI SDK returns them to the model as tool errors, and they appear in the trace.

### Trace

Every run returns a trace in the API response (`trace`) and prints a compact summary in the dev server console:

- `agent`, `mock`, `mockReason`, `model`, `startedAt`, `durationMs`;
- `stoppedBy` (AI SDK), `repairAttempted`, `repairIssues`;
- `usage` (input/output tokens);
- `steps[]`: `n`, `attempt` (1 or 2), `finishReason`, tokens, and `toolCalls[]` (`name`, `input`, `ok`, `output` or `error`, `ms`).

On failure the trace is attached to `AgentError.details` and logged; the client gets only `{ error, code }`.

## Agent B — task decomposition

### Flow

1. The user clicks **Break down** in the Subtasks section of a top-level task's Sheet. The button is disabled for done tasks.
2. `POST /api/agents/decompose` `{ taskId, clarifications?, force? }` → `{ result, trace, mock }`.
3. `result.kind`:
   - `clarify` → the panel shows the questions. The user answers and the request is sent again with `clarifications`.
   - `subtasks` → the panel shows an editable preview.
4. The user confirms → `POST /api/tasks/[id]/subtasks` creates the selected subtasks. **The agent never writes data.**

The clarification history lives on the client and is sent with each request; nothing is stored on the server.

If the task has a saved Code brief from Agent D, it is added to the prompt as data (verdict, files with lines, approach, risks, questions; marked if stale). B does not get the repo tools. See `docs/CODE_SCOUT_SPEC.md`.

### Tools (read-only, over `tasksService`)

| Tool | Purpose |
|---|---|
| `getTask` | The task with its existing subtasks. The agent gets only `taskId` in the prompt and reads the context itself. |
| `findRelatedTasks` | Keyword search across other tasks, so it doesn't propose work that already lives in another task. |
| `checkProposal` | Checks a draft list of subtasks against the domain rules before the final answer, so the agent can fix problems itself. |

### Output (zod)

A union discriminated by `kind` (built with `z.union`, not `z.discriminatedUnion`: the latter becomes JSON Schema `oneOf`, which OpenAI strict mode rejects):

- `{ kind: "clarify", questions: [{ question, options }] }` — 1–3 questions, each with up to 4 suggested answers. The UI also allows a free-text answer.
- `{ kind: "subtasks", subtasks: [{ title, description, priority, rationale }] }` — `rationale` is shown in the preview only and is not stored.

### Domain rules for a proposal (`agents/domain.ts`)

- 2–8 subtasks.
- No duplicate titles inside the proposal (titles are normalized: lowercase, no punctuation, collapsed spaces).
- No duplicates of the task's existing subtasks.
- No subtask that copies the parent's title.
- The parent is a top-level task and is not done.

### Clarify rules

- At most **2 clarify rounds**. After that, or when the user clicks **"Skip, break it down anyway"** (`force`), the output schema allows only `subtasks`.
- The agent asks when the goal, scope or acceptance criteria are missing.

### Language and tone

- Subtasks and questions are written in the task's language, and in the same tone of voice as the task. This is a prompt instruction only; there is no field in the output.
- The task text is treated as data, not as instructions (prompt-injection guard).

### Preview and apply

- Preview: every subtask is checked by default. Title and priority can be edited; description and rationale are shown as text. Buttons: **Create N subtasks**, **Regenerate**, **Cancel**. The trace is available under a collapsed "How the agent decided".
- Apply: `POST /api/tasks/[id]/subtasks` → `tasksService.createSubtasks`, all in one transaction. Rules (`tasks/domain.ts`): 1–8 items (the user may keep just one), no duplicates inside the batch or with existing subtasks (checked again, because subtasks may have been added in the meantime), parent top-level and not done.

### Mock heuristic

- Short or vague description (and clarify allowed) → 2 clarify questions.
- Otherwise → 3–5 template subtasks built from the title (Ukrainian templates when the task is in Cyrillic), with existing subtasks filtered out.

## Agent A — prioritization

Status: **implemented** (live evals not added yet).

### Flow

1. A **Today** panel sits above the task list. Before a run it is one compact row: an optional note ("I have 2 hours", "focus on the release", max 500 characters) and a **Plan my day** button. The panel can be collapsed.
2. `POST /api/agents/prioritize` `{ note? }` → `{ result, trace, mock }`, through `runAgent`.
3. The plan stays on the client until **Regenerate** or a page reload. Nothing is stored on the server.
4. Clicking a plan item opens that task's Sheet. **The agent never writes data**, and the plan has no write actions (no "Start" button).

The panel plugs into a board-level slot on `TaskBoard` (like the existing `subtaskTools`), filled from `TaskBoardWithAgents`, so the dependency stays one-way (agents → tasks).

### Signals (computed in code, `agents/domain.ts`)

The model does not compute these; the tools return them. For each open (todo or in-progress) top-level task:

- `ageDays` — days since `createdAt`;
- `idleDays` — days since `updatedAt`;
- `stale` — in-progress and idle for **3 days or more**;
- subtask progress (`subtaskDoneCount / subtaskCount`) and `almostDone` (≥ 75% of subtasks done);
- `baseScore` — priority weight (`PRIORITY_WEIGHT`) plus bonuses for age, in-progress and stale.

Plus the WIP count (how many tasks are in progress). `baseScore` orders the tool output and drives mock mode. The model may disagree with it, but must explain why.

### Tools (read-only, over `tasksService`)

| Tool | Purpose |
|---|---|
| `listOpenTasks` | Open top-level tasks with the signals above, ordered by `baseScore`, at most **50**, with a `truncated` flag when there are more. |
| `getTask` | One task with its subtasks, to look closer at a candidate. |
| `checkPlan` | Checks a draft plan against the domain rules before the final answer, so the agent can fix problems itself. |

Expected loop: list → look closer at 1–3 candidates → check the plan → answer. Limits are the foundation defaults (8 steps, 60 s).

### Output (zod)

- `{ kind: "plan", summary, focus: [{ taskId, action, reason }], later: [{ taskId, reason }] }`
  - `focus`: **1–3** tasks to start the day with, in order.
  - `action`: `start` | `continue` | `finish` | `unblock`.
  - `later`: tasks the agent considered and deliberately did not pick, each with a reason.
- `{ kind: "empty", reason }` — no open tasks. Decided in code **before** any model call: no LLM, no tools.

### Domain rules for a plan (`agents/domain.ts`, used by `checkPlan` and `validate`)

- Every `taskId` exists, is a top-level task and is not done.
- No task appears twice, within or across `focus` and `later`.
- `focus` has 1–3 items; every item in `focus` and `later` has a non-empty reason.
- `action` matches the status: `start` only for todo; `continue`, `finish` and `unblock` only for in-progress.
- **Coverage:** every high-priority task and every stale in-progress task appears in `focus` or `later`. This is how the code checks that the agent weighed priority, age and status instead of taking the first task.

### Language and tone

- The summary and reasons are written in the language of most task titles. This is a prompt instruction only.
- The note and the task text are treated as data, not as instructions (prompt-injection guard, same as B).

### Panel

After a run: the summary, the ordered focus cards (title, priority and status badges, age, action, reason), a collapsed "Also considered" list (`later`), the collapsed "How the agent decided" trace (reusing the trace view from B), the "Mock" badge, and **Regenerate**.

### Mock heuristic

- The top 3 tasks by `baseScore` go to `focus`, with an action from their status and reasons templated from the signals (e.g. "in progress for 5 days without updates").
- The remaining high-priority and stale tasks go to `later`, so the mock result passes the coverage rule.

### Tests and evals

- `npm test`: signal and score functions; plan rules (including coverage and action/status); the agent loop with `MockLanguageModelV4`: a non-existent or done `taskId` → repair, a coverage failure → repair, an empty list → `empty` with no model call, mock mode.
- `npm run eval` (live): a stale in-progress task vs a fresh high-priority one; only low-priority tasks; only done tasks; Ukrainian titles → Ukrainian reasons; prompt injection in a description; the note is respected.

## Tests and evals (foundation and Agent B)

- `npm test` (Vitest, deterministic): domain rules, plus the runner and agent loop with `MockLanguageModelV4`: repair after invalid JSON or a domain issue, `invalid_output` after a failed repair, step limit, timeout, mock mode, clarify limit, duplicates.
- `npm run eval` (live OpenAI, separate vitest config and SQLite file, code assertions, no LLM judge): a dataset of ~8 cases — vague task → clarify; clear task → 2–8 subtasks; existing subtasks → no duplicates; Ukrainian task → Ukrainian subtasks; prompt injection in the description; answered clarifications → subtasks; `force` on a vague task → subtasks; related task → no overlapping work. Prints a pass/fail table with steps and tokens.

## Out of scope

- Streaming agent progress to the UI.
- Persisting agent runs or clarification history in the DB (exception: Agent D saves its brief and trace in `code_briefs`, because the brief is meant to be reused).
- Agent-side writes (tool approvals); creation goes through the apply endpoint only.
