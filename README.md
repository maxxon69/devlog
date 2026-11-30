# DevLog

A small task tracker for engineering teams, with AI agents that pick what to work on today, break tasks into subtasks, and find the code a task is about in the team's GitHub repo.

| Agent | What it does | Where | LLM |
|---|---|---|---|
| **A · Prioritization** | Suggests 1–3 tasks to start the day with, and why | **Today** panel above the list | real, mock without a key |
| **B · Decomposition** | Asks clarifying questions, then proposes subtasks you can edit and create | Task sheet → **Break down with AI** | real, mock without a key |
| **D · Code Scout** (own idea) | Reads the linked public GitHub repo and attaches a **Code brief** to a task: relevant files and lines, approach, risks | Header → **Connect repo**, task sheet → **Scout code** | real, mock without a key |
| C · Status update | Not implemented | — | — |

Task spec: [docs/SPEC.md](docs/SPEC.md).

## Quick start

Requires **Node.js 22+**.

```bash
cp .env.example .env    # add OPENAI_API_KEY, or leave it empty for mock mode
npm install
npm run db:seed         # demo tasks (or the "Load demo data" button in the app)
npm run dev             # http://localhost:3000, SQLite DB is created and migrated automatically
```

## 2-minute tour

1. **Today → Plan my day.** Agent A proposes where to start. Open "How the agent decided" to see the tool calls.
2. **Header → Connect repo →** click the `maxxon69/reelcraft` example under the URL field. This is a demo repo (vertical micro-drama video generator) with planted cases for Code Scout.
3. Open **"Episodes render in 16:9 instead of 9:16" → Scout code.** The brief should point at the hard-coded `1920:1080` in `src/render/ffmpeg.ts`.
4. Same task → **Break down with AI.** The subtasks now name the files from the brief.
5. Try the other seeded cases: **"Add burned-in subtitles"** (already implemented), **"Switch video provider to Kling"** (the module doesn't exist, even though the task says it does), **"Improve search"** (vague → clarifying questions).

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | — | Agents use OpenAI. Empty = mock mode. |
| `AI_MODEL` | `gpt-6-luna` | Model for all agents |
| `AI_MOCK` | `false` | `true` = deterministic mock results, no LLM call |
| `DATABASE_URL` | `./data/devlog.db` | SQLite file |
| `GITHUB_TOKEN` | — | Optional. Raises the GitHub API limit for Connect repo (60 → 5000 requests/hour) |

## Agents

Agreed specs: [docs/AGENTS_SPEC.md](docs/AGENTS_SPEC.md) (foundation, A, B), [docs/CODE_SCOUT_SPEC.md](docs/CODE_SCOUT_SPEC.md) (D).

### How every agent works

- **One runner** (`src/features/agents/server/run-agent.ts`) on the AI SDK `ToolLoopAgent`. Tools are read-only. **No agent changes tasks**: whatever it proposes, the user confirms in the UI. The only thing an agent saves itself is Code Scout's brief (advice attached to the task).
- **Limits:** 8 steps and 60 s per run, unless an agent says otherwise below.
- **Validation:** the final answer is parsed with zod, then checked by domain rules in code. On failure the model gets the issues back and has **one** repair attempt. A second failure is an `invalid_output` error (502). Step limit and timeout are 504.
- **Trace:** every response carries the steps, tool calls, repair issues and tokens. The UI shows them under "How the agent decided".
- **Mock mode** (`AI_MOCK=true` or no key): a deterministic heuristic replaces the model. Its result goes through the same validation, and the UI shows a "Mock" badge.

### A · Prioritization

| Tool | Why |
|---|---|
| `listOpenTasks` | Open tasks with signals **computed in code**: age, idle days, stale, subtask progress, a heuristic `baseScore`. Forced as the first step. |
| `getTask` | Read a candidate in full when it could change the decision |
| `checkPlan` | Check the draft plan against the domain rules before answering |

- **Decides:** the code computes the numbers, the model weighs them (priority, finishing in-progress work vs starting new, stale tasks, cheap wins). It may disagree with `baseScore`, but must say why.
- **Stops:** final answer. With no open tasks it answers `empty` in code, without a model call.
- **Output:** `plan { summary, focus[1–3], later[] } | empty`. **Rules:** every id is an open top-level task, no task twice, the action fits the status, and **coverage**: every high-priority and every stale task must be in `focus` or `later`, so the agent provably weighed them.
- **When it goes wrong:** an invented or done task id, or a skipped stale high-priority task → validation rejects the plan → repair → otherwise an error with **Regenerate**. A valid plan you disagree with costs nothing: add a note ("I have 2 hours") and regenerate.

### B · Decomposition

| Tool | Why |
|---|---|
| `getTask` | The task and its existing subtasks. Forced as the first step. |
| `findRelatedTasks` | Keyword search, so it doesn't propose work that lives in another task |
| `checkProposal` | Check draft titles against the domain rules before answering |

- **Decides:** `clarify` (1–3 questions with suggested answers) when the goal, scope or "done" is unclear and the answer would change the subtasks; otherwise `subtasks`. Writes in the task's language and tone. If the task has a **Code brief** from Agent D, the brief goes into the prompt, so subtasks name real files.
- **Stops:** final answer. Clarify is allowed for at most 2 rounds; after that, or on **Skip**, the output schema only allows `subtasks`.
- **Output:** `clarify { questions } | subtasks { 2–8 × title, description, priority, rationale }`. **Rules:** no duplicate titles, no copies of existing subtasks or of the task title. Creating the subtasks (`POST /api/tasks/:id/subtasks`) checks the rules again in one transaction.
- **When it goes wrong:** duplicates or invalid JSON → repair → **Try again**. A vague task → questions, or **Skip** for a breakdown with stated assumptions. A valid but imperfect proposal → nothing is written until the user unchecks, edits or regenerates.

### D · Code Scout (own idea)

**Why:** tasks in a tracker are written without the code in front of you. Whoever picks one up, a person or another agent, first spends time finding where it lives in the codebase. Code Scout does that search once per task and leaves the answer on the task, where the decomposition agent and the next engineer can reuse it.

**Connect repo** downloads a snapshot of a public repo at the branch head commit: tree + text files, without `node_modules`, lock files, binaries or files over 100 KB; max 300 files / 2 MB. Agents read only this snapshot, never the network. **Resync** fetches the new head (old briefs get a *stale* badge). **Disconnect** deletes the snapshot and all briefs.

| Tool | Why |
|---|---|
| `repo_overview` | README, top-level tree, `package.json` |
| `list_dir` | One folder, with skipped files marked |
| `search_code` | Text or regex search over the snapshot (max 30 matches) |
| `read_file` | A file or line range with line numbers (max 300 lines per call) |

- **Decides:** the model explores on its own (usually overview → search → read). The tools share a 60 KB read budget per run; a missing path returns close matches instead of an error, so the model doesn't guess.
- **Stops:** final answer. Limits are 12 steps / 90 s. On the last step its tools are taken away, so it must answer with what it has: a **partial** brief, not an error.
- **Output:** `verdict` (`relevant_code_found | already_implemented | not_found | needs_clarification`), `summary`, `files[]` (path, lines, role, reason), `approach`, `risks`, `openQuestions`. **Rules:** every cited path exists in the snapshot, line ranges fit the file, and every cited file was **actually read or matched in this run**, so it can't cite files it never looked at. Repo content is treated as data; instructions in files are ignored.
- **When it goes wrong:**
  1. *The task describes code that doesn't exist* ("move from the current Kling integration…"). Expected verdict is `not_found`, and the live agent returns it. If it invents a path, citation checks reject it → repair → error.
  2. *A vague task gets a confident answer.* On "Improve generation quality" the live agent returned `relevant_code_found` with the prompt files instead of `needs_clarification`. The brief is only advice: nothing changes until a person acts on it, and the decomposition agent still asks its own clarifying questions.

### Tests & evals

- `npm test`: domain rules of all agents; the runner and agent loops with a scripted mock model (repair, step limit, timeout, clarify limit, empty plan, invented ids); the repo snapshot, tools and citation checks against a fake GitHub.
- `npm run eval`: 8 live cases for Agent B against OpenAI with code assertions (vague → clarify, no duplicates, Ukrainian → Ukrainian, prompt injection ignored, …). No live evals for A and D yet; D was checked by hand on the five reelcraft cases.

## Architecture

Feature folders (`src/features/{tasks,agents,repo}`), each with route handlers → service → repository (Drizzle/SQLite). Agent tools call the same services as REST. Module boundaries are enforced by ESLint. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), CRUD behaviour: [docs/CRUD_SPEC.md](docs/CRUD_SPEC.md), UI: [docs/DESIGN.md](docs/DESIGN.md) (dark, Linear-style).

**Stack:** Next.js 16 (App Router, Route Handlers), TypeScript, Tailwind v4 + shadcn/ui, SQLite (`better-sqlite3`) + Drizzle, zod, Vercel AI SDK (`@ai-sdk/openai`), TanStack Query, react-hook-form.

<details>
<summary><b>API</b></summary>

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/tasks?status=&sort=date\|priority&order=asc\|desc` | Top-level tasks with subtask counters |
| `POST` | `/api/tasks` | Create a task (`parentId` creates a subtask) |
| `GET` / `PATCH` / `DELETE` | `/api/tasks/:id` | Task with `subtasks` / partial update / delete (subtasks cascade) |
| `POST` | `/api/tasks/:id/subtasks` | Create 1–8 subtasks at once (a confirmed Agent B proposal) |
| `POST` | `/api/agents/prioritize` | Agent A: `{ note? }` → `{ result, trace, mock, tasks }` |
| `POST` | `/api/agents/decompose` | Agent B: `{ taskId, clarifications?, force? }` → `{ result, trace, mock }` |
| `GET` / `POST` | `/api/agents/code-scout` | Agent D: saved brief (`?taskId=`) / run and save `{ taskId }` |
| `GET` / `PUT` / `DELETE` | `/api/repo` | Linked repo / connect `{ url, branch? }` / disconnect |
| `POST` | `/api/repo/resync` | Re-download the snapshot at the branch head |
| `POST` | `/api/demo-data` | Load demo tasks (`{ reset: true }` replaces all tasks) |

Errors: `{ error, fieldErrors?, code? }` with 400 / 404 / 500; agent failures 502 / 504 with `code`.

</details>

<details>
<summary><b>Scripts</b></summary>

| Script | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` / `typecheck` / `test` | ESLint / TypeScript / Vitest |
| `npm run eval` | Live Agent B evals (needs `OPENAI_API_KEY`) |
| `npm run db:generate` | SQL migration from the Drizzle schema |
| `npm run db:seed` | Demo data (`-- --reset` replaces existing tasks) |
| `npm run db:studio` | Drizzle Studio |

</details>

## Working with coding agents

How this repo was built with Claude Code is in [AGENT_LOG.md](AGENT_LOG.md). Guardrails in the repo:

- **Module boundaries** are enforced by ESLint `no-restricted-imports`.
- **Hooks** (`.claude/settings.json`): ESLint on every edited file; typecheck + tests before the agent stops, and a failure blocks the stop.
- **`log-step` skill** drafts AGENT_LOG entries from commits; the "what I changed and why" part always comes from the author.
- **`spec-checker` agent**: read-only audit of the code against a spec, PASS / PARTIAL / FAIL per requirement with `file:line` evidence.

## Рішення і компроміси

Стек тільки Next.js, а не Next.js + Express.js, це дозволило сфокусуватись на фічах. Для тестового цього повністю достатньо, але в подальшому якщо потрібен буде свій бекенд з довгими фоновими задачами міграція займе більше часу. Аналогічно було прийняте рішення не робити авторизацію, деплой, стрімінг відповідей. 

БД SQLite, для in-memory or json-file треба було б писати додатково методи по оновленню, з sqlite це вийшло простіше, і міграція в подальшому на кращу бд буде легшою, бо з бд працює лише repository шар. Обмеження: при деплої на версел, кожен редеплой стиратиме файл, потрібно продумати для нього персистентне сховище або використовувати managed sqlite. 

Архітектура - код поділено на features з шарами router, service, repository. Агент викликає той самий сервіс, що й REST і проходить ту саму валідацію.

Агенти
Агент лише аналізує, всі дії виконуються детерміністично з згоди юзера. Це більш надійно та захищає від галюцинацій. Також відповідь агента перевіряється zod схемою і доменними правилами.
Недолік - юзер не зможе працювати суто в режимі чату, у фіналі все одно буде потрібно натиснути кнопки підтвердити. 
Мок Режим створенно для того щоб навіть без апі ключа можна було протестувати і застосунок не падав

Code Scout - хотілось додати інструменти для роботи з реальними сервісами та користю для дев команди. Через ліміти 60 запитів у хвилину прийняв рішення зберігати снепшот в бд, через можливий великий обєм даних додав обмеження на 300 файлів та 2мб всього. 
Що зробив би по іншому:
Одразу б засетапив також playwright, щоб агент міг сам себе тестувати у браузері, бо у фіналі це зїдало багато часу. 
<!-- Written by hand, without AI assistants (see spec). -->
