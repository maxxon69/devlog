# DevLog

A simple task tracker for engineering teams with built-in AI agents that prioritize work, break tasks into subtasks, and draft status updates.

Task spec: [docs/SPEC.md](docs/SPEC.md).

## Getting started

```bash
cp .env.example .env   # optional: add ANTHROPIC_API_KEY, or set AI_MOCK=true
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
| `npm run db:generate` | Generate SQL migrations from the Drizzle schema |
| `npm run db:seed` | Demo data (`-- --reset` replaces existing tasks) |
| `npm run db:studio` | Browse the database in Drizzle Studio |

## Tech stack

- **Next.js 16** (App Router) + TypeScript, REST via Route Handlers
- **Tailwind CSS v4** + **shadcn/ui** (Radix)
- **SQLite** (`better-sqlite3`) + **Drizzle ORM**
- **zod** for validating API input, forms, and agent output
- **Vercel AI SDK** (`ai`, `@ai-sdk/anthropic`) for the agent tool loop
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

Errors: `{ error, fieldErrors? }` with 400 / 404 / 500.

## In-product agents

_TODO: for each agent, its steps and tools, how it decides what to do next, when it stops, the structured output it returns and how that is validated, plus failure cases and how the product handles them._

## Рішення і компроміси

<!-- Written by hand, without AI assistants (see spec). -->
