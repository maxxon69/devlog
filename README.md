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
| `npm run db:studio` | Browse the database in Drizzle Studio |

## Tech stack

- **Next.js 16** (App Router) + TypeScript, REST via Route Handlers
- **Tailwind CSS v4** + **shadcn/ui** (Radix)
- **SQLite** (`better-sqlite3`) + **Drizzle ORM**
- **zod** for validating API input, forms, and agent output
- **Vercel AI SDK** (`ai`, `@ai-sdk/anthropic`) for the agent tool loop
- **TanStack Query** for client data, **react-hook-form** for forms

## Architecture

_TODO_

## In-product agents

_TODO: for each agent, its steps and tools, how it decides what to do next, when it stops, the structured output it returns and how that is validated, plus failure cases and how the product handles them._

## Рішення і компроміси

<!-- Written by hand, without AI assistants (see spec). -->
