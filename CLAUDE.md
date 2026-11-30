@AGENTS.md

# DevLog — rules for coding agents

Read before changing a feature: `docs/SPEC.md` (task), `docs/CRUD_SPEC.md` (agreed CRUD behaviour), `docs/ARCHITECTURE.md` (structure and boundaries), `docs/AGENTS_SPEC.md` and `docs/CODE_SCOUT_SPEC.md` (in-product agents). Do not make product decisions that are not in these docs; ask instead.

## Commands

- `npm run dev` — dev server (DB is created and migrated automatically)
- `npm run lint`, `npm run typecheck`, `npm test` — run all three before committing
- `npm run db:generate` — after changing `src/db/schema.ts`; commit the generated `drizzle/` files
- `npm run db:seed` — demo data

Claude Code hooks (`.claude/settings.json`): after every Edit/Write of a `.ts/.tsx` file ESLint runs on that file and errors come back to you; before you stop, `typecheck` and `test` run if you edited TS code, and a failure blocks the stop. Fix the cause — don't work around the hooks.

## Boundaries

Enforced by ESLint (`no-restricted-imports` in `eslint.config.mjs`); fix the import, never disable the rule.

- Feature code lives in `src/features/<feature>/`. Import a feature only via `@/features/<f>` (client-safe), `@/features/<f>/core` (pure rules, schemas and types — use it from other pure modules) or `@/features/<f>/server` (server-only).
- Only `features/*/server/repository.ts` imports `@/db`.
- `components/` and `client/` must never import `server/`.
- `domain.ts` / `schemas.ts` are pure: no React, Next, DB or `server-only`. `lib/`, `components/ui/` and `components/common/` never import features.
- Server modules start with `import "server-only"`.
- Business rules go in `domain.ts` (pure functions), not in routes or components.
- Route handlers only parse input, call the service, and map errors via `@/lib/http`.
- Validate all external input (HTTP bodies, query params, LLM output) with zod schemas from `schemas.ts`.

## Conventions

- UI: shadcn/ui components from `@/components/ui`; add new ones with `npx shadcn@latest add <name>`.
- Look and feel follow `docs/DESIGN.md` (dark only, Linear-style). Use the theme tokens from `globals.css` — no raw Tailwind palette colors. Reusable feature-agnostic pieces go to `@/components/common`, task-specific ones stay in the feature.
- UI text is in English.
- Dates: stored as `timestamp_ms`, sent as ISO strings.
- `README.md` section «Рішення і компроміси» is written by the human author only — never edit it.
