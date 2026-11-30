# CRUD Spec — DevLog base tracker

Status: **agreed through Q&A**. Every decision in this document was made by the author; the agent only wrote down the answers.

## Requirements from SPEC.md (fixed)

1. CRUD for tasks: create, view, edit, delete. Required fields: `title`, `description`, `status` (todo / in-progress / done), `priority` (low / medium / high), `createdAt`.
2. Task list: filter by status, sort by priority or date. "Без зайвих прикрас — головне, щоб працювало зручно."
3. Storage: tasks survive page reloads. Storage choice is SQLite (see README / AGENT_LOG).

## Data model

Single `tasks` table (SQLite, Drizzle):

| Field | Type | Notes |
|---|---|---|
| `id` | integer, autoincrement | primary key |
| `title` | text | required |
| `description` | text | required for top-level tasks, optional for subtasks |
| `status` | `todo` \| `in-progress` \| `done` | default `todo` |
| `priority` | `low` \| `medium` \| `high` | default `medium` |
| `parentId` | integer, nullable | FK → `tasks.id`, `ON DELETE CASCADE` |
| `createdAt` | timestamp | set on create |
| `updatedAt` | timestamp | set on every update |
| `completedAt` | timestamp, nullable | set when status becomes `done`; cleared (`null`) when status leaves `done` |

Rules:
- Subtasks are tasks with `parentId`; they have their own status/priority and use the same CRUD.
- Only one level of nesting: a task whose parent is a subtask is rejected on the server.
- Deleting a parent deletes its subtasks.
- Parent and subtask statuses are independent (no automatic syncing).
- `parentId` is set only on create and cannot be changed (no moving a task to another parent); PATCH ignores it.
- A subtask without a description stores an empty string.
- A task created with status `done` gets `completedAt` at creation time.

## Validation (zod, shared by API and forms)

- `title`: trimmed, 1–200 characters, required.
- `description`: trimmed, max 5000 characters. Required (min 1) for top-level tasks; optional for subtasks.
- `status`, `priority`: enums above; defaults `todo` / `medium` on create.
- `parentId`: must reference an existing top-level task. A parent that does not exist → 404; a parent that is itself a subtask → 400.

## API (Next.js route handlers, REST)

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/tasks?status=&sort=&order=` | Top-level tasks with subtask progress (`subtaskCount`, `subtaskDoneCount`). `status`: `todo` / `in-progress` / `done` (omitted = all). `sort`: `date` / `priority`. `order`: `asc` / `desc`. |
| `POST` | `/api/tasks` | Create a task; with `parentId` it creates a subtask. |
| `GET` | `/api/tasks/[id]` | One task, including a `subtasks` array. |
| `PATCH` | `/api/tasks/[id]` | Partial update (only changed fields). An empty patch is rejected with 400. |
| `DELETE` | `/api/tasks/[id]` | Delete the task (subtasks cascade). |

- Filtering and sorting run on the server (SQL).
- Default sort: `date`, `desc` (newest first).
- When sorting by priority, tasks with the same priority are ordered oldest first (`createdAt asc`).
- No pagination (single team, tens to hundreds of tasks; documented as a trade-off).
- Errors: `{ error: string, fieldErrors?: Record<string, string[]> }`. 400 for validation (zod) and domain rules, 404 for a missing task or missing parent, 500 for anything else.

## Database setup

- Drizzle migrations are generated and committed to the repo.
- `migrate()` runs automatically on first DB access, so a clean `npm install && npm run dev` works.
- Demo data comes only from an explicit `npm run db:seed` script.

## UI

### Task list (main page)

- A vertical list of cards. Only top-level tasks are shown.
- Each card shows:
  - title;
  - a 1–2 line excerpt of the description;
  - a priority badge;
  - a status badge with an inline select to change the status without opening the form;
  - the task's age ("3 days ago");
  - subtask progress ("2/5 done"), hidden when the task has no subtasks.
- Toolbar:
  - status filter: All / todo / in-progress / done (one at a time, default All);
  - sort: date / priority, with an asc/desc toggle.
- Filter and sort state live in the URL query string. Which Sheet is open is kept in React state.

### Create / details / edit

- Create and details both use a Sheet (side panel) over the list.
- The details Sheet is always an editable form (fields look like text until focused); there is no separate view mode.
- Changes are saved with a Save button. Closing the Sheet with unsaved changes shows a warning.
- The subtask section in the parent's Sheet has:
  - quick add: an inline "+ Add subtask" field (title only);
  - open subtask: clicking a subtask opens it in the same Sheet for full editing, with a way back to the parent.

### Delete

- Only from the details Sheet.
- An AlertDialog confirms the delete: "Delete task and N subtasks?" with Cancel / Delete. With N = 0 (including deleting a subtask) the title is "Delete task?"; N = 1 uses the singular "1 subtask".

### Empty and loading states

- **No tasks at all:**
  - title: **"Clean slate"**;
  - text: "Nothing on the log yet. Add the first task — or let the agents help once you have a few.";
  - a "New task" button;
  - a small hint: "Want demo data? Run `npm run db:seed`."
- **No tasks for the selected filter:**
  - title: **"Nothing in {status}"** (e.g. "Nothing in in-progress");
  - text: "Either you're done, or nobody has started yet.";
  - a "Show all" button that resets the filter.
- **Loading:** 4 skeleton cards that match the layout of a real card, so the page does not jump when data arrives:
  - title bar (~60% width);
  - two description lines (100% / 70%);
  - a footer row with three pill-shaped badges (status, priority, age) and a small progress block on the right.
- **Refetch** after a filter or sort change: the old list stays visible, slightly dimmed, until the new data arrives (react-query `placeholderData: keepPreviousData`). No skeletons in this case, so the list does not flash.

### Mutations and errors

- Quick status change in the list is optimistic and rolls back on error.
- Other mutations wait for the server response.
- Errors show a toast. Validation errors from the API (`fieldErrors`) appear under the form fields.
- Successful create, save and delete show a short success toast.

### Data freshness

- The list and task data refetch when the browser tab regains focus and when the network reconnects, so changes made by teammates show up. Data is considered fresh for 30 s, so quick tab switches don't refetch.

## Out of scope (for the CRUD stage)

- Pagination.
- Nesting deeper than one level.
- Automatic status syncing between parent and subtasks.
- Inline status change and delete for subtasks in the parent's Sheet (done by opening the subtask).
- Undo / soft delete.

## Open questions

_None for the CRUD stage. Empty/loading states were drafted by the agent at the author's request — review the copy._
