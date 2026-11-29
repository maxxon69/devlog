# AGENT_LOG

## Coding agents used

- **Claude Code** (Claude Opus 5.5): planning, project setup, UI scaffolding

## Log

### Stage 0–1: spec and setup

- Converted the PDF task into `docs/SPEC.md`, keeping the text as close to the original as possible.
- Scaffolded the app with `create-next-app` (Next 16, TS, Tailwind v4, App Router, `src/`), then `shadcn init` (Radix base) and the base components.
- Installed: drizzle-orm + better-sqlite3, zod, ai + @ai-sdk/anthropic, @tanstack/react-query, react-hook-form, date-fns, vitest.
- Problems hit during setup:
  - `vitest` would not install because of a peer conflict with the scaffolded `@types/node@^20`. Fixed by moving to `@types/node@^24`.
  - The scaffolded `.gitignore` uses `.env*`, which would also ignore `.env.example`. Added `!.env.example`.
  - npm 11 blocks dependency install scripts unless they are approved. Approved `better-sqlite3` and `esbuild` (`allowScripts` in package.json).

### Storage choice: SQLite and its limits

- The agent suggested **SQLite** (a file at `./data/devlog.db`) because the data survives page reloads and dev-server restarts with no extra infrastructure.
- What the agent's suggestion did not account for: SQLite only persists locally. On a Vercel deploy the default filesystem is temporary, and the files are wiped on every new deploy or restart. To get real persistence there, it needs extra setup, for example a hosted SQLite-compatible database (Turso/libSQL) or a managed database (Postgres). For this assignment that is acceptable because the spec only asks for a local run, but it is a known limitation.

## Key prompts

_TODO (3–5)_

## Where the agent was wrong

_TODO (at least 2 cases)_

## What I deliberately did not delegate

_TODO_
