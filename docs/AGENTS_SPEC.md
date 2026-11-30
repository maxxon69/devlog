# Agents Spec — DevLog in-product agents

Status: **agreed through Q&A**. Every decision in this document was made by the author; the agent only wrote down the answers.

Covers the shared agent foundation (`src/features/agents/`) and Agent B (task decomposition). Agents A/C/D will be added here later.

## Requirements from SPEC.md (fixed)

- It must be a real agent, not one LLM request: it decides on its own or runs several steps based on the task context.
- At least one agent runs on a real API; others may be mocked, but this must be documented.
- The agent output is validated.
- B: from a task's title and description, the agent generates a structured list of subtasks and can create them in the app. If the task is vague, the agent asks for clarification before generating.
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

## Tests and evals

- `npm test` (Vitest, deterministic): domain rules, plus the runner and agent loop with `MockLanguageModelV4`: repair after invalid JSON or a domain issue, `invalid_output` after a failed repair, step limit, timeout, mock mode, clarify limit, duplicates.
- `npm run eval` (live OpenAI, separate vitest config and SQLite file, code assertions, no LLM judge): a dataset of ~8 cases — vague task → clarify; clear task → 2–8 subtasks; existing subtasks → no duplicates; Ukrainian task → Ukrainian subtasks; prompt injection in the description; answered clarifications → subtasks; `force` on a vague task → subtasks; related task → no overlapping work. Prints a pass/fail table with steps and tokens.

## Out of scope

- Streaming agent progress to the UI.
- Persisting agent runs or clarification history in the DB.
- Agent-side writes (tool approvals); creation goes through the apply endpoint only.
