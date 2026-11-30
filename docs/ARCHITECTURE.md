# Architecture

DevLog is a single Next.js app: UI, REST API, and in-product agents run in one process, and data lives in a local SQLite file.

## Decisions

| Topic | Decision |
|---|---|
| Folder structure | Feature-based: `src/features/<feature>/` |
| Server layers | route handler (HTTP + zod) → service (rules) → repository (Drizzle only) |
| Domain rules | Pure functions in `domain.ts`, no DB access (status → `completedAt`, priority weight, nesting check) |
| Agents' data access | Agent tools call the tasks service directly, so they go through the same rules and validation as REST |
| Module boundaries | `import "server-only"` in db / service / repository / agents, plus public entry points per feature |
| Entry points | `features/<f>/index.ts` — client-safe code (types, schemas, components, hooks); `features/<f>/core.ts` — pure rules and schemas only (no React), for other features' pure modules; `features/<f>/server.ts` — server API for routes and agents |
| Drizzle schema | Central: `src/db/schema.ts` (one place for drizzle-kit and migrations) |
| Dates | SQLite `integer` with `mode: "timestamp_ms"`, ISO strings in JSON |
| Main page rendering | Client-side list: `page.tsx` is a thin wrapper, data comes through react-query from `/api/tasks` |
| Client data layer | Typed `api-client` → react-query hooks → `taskKeys` query-key factory |

## Structure

```
src/
  app/                       # routes only, no business logic
    page.tsx                 # header with <RepoChip/>, renders <TaskBoardWithAgents/>
    api/tasks/route.ts       # GET list, POST create
    api/tasks/[id]/route.ts  # GET (with subtasks), PATCH, DELETE
    api/tasks/[id]/subtasks/route.ts  # POST: create confirmed subtasks
    api/agents/prioritize/route.ts    # POST: Agent A
    api/agents/decompose/route.ts     # POST: Agent B
    api/agents/code-scout/route.ts    # GET saved brief, POST run: Agent D
    api/repo/route.ts                 # GET / PUT (connect) / DELETE linked repo
    api/repo/resync/route.ts          # POST: re-download the snapshot
  features/
    tasks/
      index.ts               # PUBLIC, client-safe
      core.ts                # PUBLIC, pure (domain + schemas)
      server.ts              # PUBLIC, server-only
      schemas.ts             # zod schemas + DTO types (shared by client and server)
      domain.ts              # pure rules
      server/                # repository.ts, service.ts
      client/                # api-client.ts, query-keys.ts, hooks.ts, use-task-filters.ts
      components/            # TaskBoard, TaskCard, TaskSheet, ...
    agents/                  # in-product agents: runner, A, B, D (Code Scout) and their UI (docs/AGENTS_SPEC.md, docs/CODE_SCOUT_SPEC.md)
    repo/                    # Linked repo: GitHub snapshot, read-only repo tools for agents, Connect repo UI
  components/ui/             # shadcn primitives
  components/common/         # shared feature-agnostic UI (ConfirmDialog, EmptyState, ...)
  db/                        # schema.ts (tasks, linked_repos, repo_files, code_briefs), client.ts (auto-migrate on first connection), seed.ts
  lib/                       # cross-cutting helpers (cn, http)
drizzle/                     # generated SQL migrations (committed)
```

## Import rules

Enforced by `no-restricted-imports` in `eslint.config.mjs`: a violation fails `npm run lint`.

- `app/` and other features import a feature only through `@/features/<f>`, `@/features/<f>/core` or `@/features/<f>/server`, never its internal files.
- Only `server/repository.ts` imports `@/db`.
- Exception: `db/schema.ts` imports status/priority enums from `features/tasks/domain.ts` (pure module) so storage and validation share one source of truth.
- `components/` and `client/` never import `server/`.
- `schemas.ts` and `domain.ts` are pure (no DB, no React), so both sides can use them and they are easy to unit-test.
- `lib/`, `components/ui/` and `components/common/` are shared and feature-agnostic: they never import `features/` or `@/db`.

## Request flow

```
TaskCard ── useUpdateTask() ── api-client PATCH /api/tasks/12
                                   │
                         route handler: parse JSON, zod-validate
                                   │
                  tasksService.update(): domain rules (completedAt, nesting)
                                   │
                    repository: Drizzle → SQLite (data/devlog.db)
```

An agent tool runs the same service call without the HTTP hop: `tool → tasksService.update()`.

## Errors

- The service throws `NotFoundError` or `DomainError`.
- `lib/http.ts` maps errors to responses: zod or domain errors → 400 `{ error, fieldErrors? }`, `NotFoundError` → 404, anything else → 500 `{ error }`.
- On the client, `api-client` throws `ApiError` with the same fields. Forms show `fieldErrors` under the inputs; everything else shows a toast.
