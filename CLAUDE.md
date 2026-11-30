@AGENTS.md

# DevLog — rules for coding agents

Read before changing a feature: `docs/SPEC.md` (task), `docs/CRUD_SPEC.md` (agreed CRUD behaviour), `docs/ARCHITECTURE.md` (structure and boundaries). Do not make product decisions that are not in these docs; ask instead.

## Commands

- `npm run dev` — dev server (DB is created and migrated automatically)
- `npm run lint`, `npm run typecheck`, `npm test` — run all three before committing
- `npm run db:generate` — after changing `src/db/schema.ts`; commit the generated `drizzle/` files
- `npm run db:seed` — demo data

## Boundaries

Enforced by ESLint (`no-restricted-imports` in `eslint.config.mjs`); fix the import, never disable the rule.

- Feature code lives in `src/features/<feature>/`. Import a feature only via `@/features/<f>` (client-safe) or `@/features/<f>/server` (server-only).
- Only `features/*/server/repository.ts` imports `@/db`.
- `components/` and `client/` must never import `server/`.
- `domain.ts` / `schemas.ts` are pure: no React, Next, DB or `server-only`. `lib/` and `components/ui/` never import features.
- Server modules start with `import "server-only"`.
- Business rules go in `domain.ts` (pure functions), not in routes or components.
- Route handlers only parse input, call the service, and map errors via `@/lib/http`.
- Validate all external input (HTTP bodies, query params, LLM output) with zod schemas from `schemas.ts`.

## Conventions

- UI: shadcn/ui components from `@/components/ui`; add new ones with `npx shadcn@latest add <name>`.
- UI text is in English.
- Dates: stored as `timestamp_ms`, sent as ISO strings.
- `README.md` section «Рішення і компроміси» is written by the human author only — never edit it.
