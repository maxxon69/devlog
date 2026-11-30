# DevLog

A simple task tracker for engineering teams with built-in AI agents that prioritize work, break tasks into subtasks, and draft status updates.

Task spec: [docs/SPEC.md](docs/SPEC.md).

## Getting started

```bash
cp .env.example .env   # optional: add OPENAI_API_KEY (without it the agents run in mock mode)
npm install
npm run dev
```

Open http://localhost:3000. The SQLite database is created automatically at `./data/devlog.db`.

### Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest) |
| `npm run eval` | Live agent evals against OpenAI (needs `OPENAI_API_KEY`) |
| `npm run db:generate` | Generate SQL migrations from the Drizzle schema |
| `npm run db:seed` | Demo data (`-- --reset` replaces existing tasks) |
| `npm run db:studio` | Browse the database in Drizzle Studio |

## Tech stack

- **Next.js 16** (App Router) + TypeScript, REST via Route Handlers
- **Tailwind CSS v4** + **shadcn/ui** (Radix)
- **SQLite** (`better-sqlite3`) + **Drizzle ORM**
- **zod** for validating API input, forms, and agent output
- **Vercel AI SDK** (`ai`, `@ai-sdk/openai`) for the agent tool loop
- **TanStack Query** for client data, **react-hook-form** for forms

## Architecture

Feature-based Next.js app; route handlers → service → repository (Drizzle/SQLite). Details, module boundaries and the request flow: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Agreed CRUD behaviour: [docs/CRUD_SPEC.md](docs/CRUD_SPEC.md). UI design system (dark, Linear-style): [docs/DESIGN.md](docs/DESIGN.md).

### API

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/tasks?status=&sort=date\|priority&order=asc\|desc` | Top-level tasks with subtask counters |
| `POST` | `/api/tasks` | Create a task (`parentId` creates a subtask) |
| `GET` | `/api/tasks/:id` | Task with `subtasks` |
| `PATCH` | `/api/tasks/:id` | Partial update |
| `DELETE` | `/api/tasks/:id` | Delete (subtasks cascade) |
| `POST` | `/api/tasks/:id/subtasks` | Create 1–8 subtasks at once (confirmed agent proposal) |
| `POST` | `/api/agents/decompose` | Agent B: `{ taskId, clarifications?, force? }` → `{ result, trace, mock }` |

Errors: `{ error, fieldErrors?, code? }` with 400 / 404 / 500; agent failures use 502 / 504 with `code`.

## Working with coding agents

Guardrails and tooling for Claude Code in this repo:

- **Module boundaries** from `docs/ARCHITECTURE.md` are enforced by ESLint `no-restricted-imports` (`eslint.config.mjs`).
- **Hooks** (`.claude/settings.json`, `.claude/hooks/`): ESLint runs on every edited `.ts/.tsx` file and errors go back to the agent; before the agent stops, `typecheck` and `test` run (only if TS was edited), and a failure blocks the stop.
- **`log-step` skill** (`.claude/skills/log-step/`): drafts `AGENT_LOG.md` entries from the step's commits; the "what I changed and why" part always comes from the author.
- **`spec-checker` agent** (`.claude/agents/spec-checker.md`): read-only audit of the code against a spec. Returns PASS / PARTIAL / FAIL per requirement with `file:line` evidence, plus decisions found in code that the spec does not cover.

## In-product agents

Agreed spec: [docs/AGENTS_SPEC.md](docs/AGENTS_SPEC.md).

### Shared foundation

All agents run through one runner (`src/features/agents/server/run-agent.ts`) on top of the AI SDK `ToolLoopAgent`:

- **Model:** OpenAI (`AI_MODEL`, default `gpt-6-luna`).
- **Mock mode:** `AI_MOCK=true`, or no `OPENAI_API_KEY`. The agent's result comes from a deterministic heuristic with no LLM call. It still goes through the same validation, and the UI shows a "Mock" badge.
- **Limits:** 8 steps and 60 s per run (one deadline for the whole run).
- **Validation:** the final answer is parsed with zod, then checked by domain rules. If either fails, the model gets its answer back with the list of issues and has **one** repair attempt. A second failure is an `invalid_output` error.
- **Errors:** `invalid_output` / `provider_error` → 502, `step_limit` / `timeout` → 504. Tool errors don't fail the run; the model sees them and can react.
- **Trace:** every run returns its steps, tool calls (input, output, time), the repair issues, tokens and why it stopped. The UI shows it under "How the agent decided"; the dev server prints a one-line summary.

### Agent B — task decomposition

**What it does:** given a task, it either asks 1–3 clarifying questions or proposes 2–8 subtasks (title, description, priority, rationale). It never writes data: the user reviews and edits the proposal, then creates the selected subtasks.

**Tools** (read-only, over `tasksService`, bound to the task being decomposed):

| Tool | Why |
|---|---|
| `getTask` | Read the task and its existing subtasks. Forced as the first step. |
| `findRelatedTasks` | Keyword search across other tasks, so it doesn't propose work that already lives elsewhere. |
| `checkProposal` | Check draft titles against the domain rules before answering, so the model fixes problems itself. |

**How it decides:** after reading the task (and related tasks), it returns `clarify` when the goal, scope or acceptance criteria are missing and the answer would change the subtasks. Otherwise it returns `subtasks`. Subtasks are written in the task's language and mirror its tone. The task text is treated as data, so instructions inside it are ignored.

**When it stops:** when the model gives a final structured answer (`stoppedBy = model`), or at the 8-step or 60 s limit (error). Clarify is allowed for at most **2 rounds**. After that, or when the user clicks "Skip, break it down anyway", the output schema contains only `subtasks`, so the model can't ask again.

**Output and validation:** a zod discriminated union `{ kind: "clarify", questions } | { kind: "subtasks", subtasks }` (`src/features/agents/schemas.ts`), then domain rules (`src/features/agents/domain.ts`): 2–8 subtasks, no duplicate titles (normalized), no copies of existing subtasks, no copy of the task title. Done tasks and subtasks are rejected before any model call. On apply, `POST /api/tasks/:id/subtasks` checks the rules again (1–8, no duplicates, parent not done) and creates everything in one transaction.

**When it goes wrong, and what the product does:**

1. *The proposal repeats an existing subtask, or two titles are the same* (or the answer isn't valid JSON). Validation rejects it, the issues go back to the model, and it repairs the proposal; the trace shows "repair" and the issues. If the second answer is still invalid, the panel says the agent couldn't produce a valid breakdown and offers **Try again**.
2. *The task is vague, and the agent would otherwise guess.* It asks clarifying questions with suggested answers. If the user doesn't want to answer, **Skip** forces a breakdown with stated assumptions.
3. *The proposal is valid but not quite right.* Nothing is written until the user confirms: they can uncheck items, edit titles and priorities, or **Regenerate**. If someone added the same subtask in the meantime, apply rejects the duplicate with a 400 and a toast.

**Tests and evals:** `npm test` covers the runner and the agent loop with a scripted `MockLanguageModelV4` (repair, step limit, timeout, clarify limit, duplicates, mock mode) and the domain rules. `npm run eval` runs 8 live cases against OpenAI with code assertions (vague → clarify, clear → subtasks, no duplicates, Ukrainian → Ukrainian, prompt injection ignored, related task looked up, …) and prints a pass/fail table.

### Agent A — prioritization

**What it does:** the **Today** panel above the task list suggests 1–3 tasks to start the day with (each with an action: start / continue / finish / unblock, and a reason), plus "Also considered": tasks it weighed and deliberately left for later. An optional note ("I have 2 hours") steers it. It never writes data; clicking a task opens it.

**Tools** (read-only, over `tasksService`):

| Tool | Why |
|---|---|
| `listOpenTasks` | Open top-level tasks with signals computed in code (`agents/domain.ts`): age, idle days, stale (in progress, 3+ days without updates), subtask progress, almost done, and a heuristic `baseScore`. Forced as the first step. |
| `getTask` | Read a candidate in full (description, subtasks) when it could change the decision. |
| `checkPlan` | Check the draft plan against the domain rules before answering. |

**How it decides:** the code computes the numbers, the model weighs them: priority, finishing or unblocking in-progress work versus starting new work, stale tasks, age, cheap wins. `baseScore` is only a hint; the model may disagree, but has to say why in the reason.

**When it stops:** a final structured answer (`stoppedBy = model`), or the foundation limits (8 steps, 60 s). With no open tasks it answers `empty` in code, with no model call.

**Output and validation:** `{ kind: "plan", summary, focus[1–3], later[] } | { kind: "empty", reason }` (zod, `src/features/agents/schemas.ts`), then domain rules (`checkPlan`): every id is an open top-level task, no task twice, the action fits the status (`start` only for todo), and **coverage**: every high-priority and every stale task must be in `focus` or `later`. That rule is how the code checks that the agent weighed priority, age and status instead of taking the top task.

**When it goes wrong, and what the product does:**

1. *It returns an id that doesn't exist or is done, or skips a stale high-priority task.* Validation rejects the plan, the issues go back to the model for one repair (visible in the trace). If it still fails, the panel shows an error with **Regenerate**.
2. *The plan is valid but not what you'd do.* Nothing is written, so the cost is low: add a note to steer it and regenerate, or just open the task you prefer.

**Tests:** `npm test` covers the signals and plan rules, and the agent loop with a scripted `MockLanguageModelV4` (empty list without a model call, hallucinated id + missing high-priority task → repair, invalid repair → `invalid_output`, mock mode passes the same rules). No live evals for A yet.

## Рішення і компроміси

<!-- Written by hand, without AI assistants (see spec). -->
