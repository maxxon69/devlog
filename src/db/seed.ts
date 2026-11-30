/**
 * Demo data: `npm run db:seed` (refuses to touch a non-empty DB)
 * or `npm run db:seed -- --reset` (deletes all tasks first).
 */
import { count } from "drizzle-orm";

import { createDb } from "./connection";
import { type NewTaskRow, tasks } from "./schema";

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

type SeedTask = Omit<NewTaskRow, "id" | "parentId" | "createdAt"> & {
  ageDays: number;
  subtasks?: Omit<SeedTask, "subtasks">[];
};

const seed: SeedTask[] = [
  // --- Code Scout cases: link https://github.com/maxxon69/reelcraft, then "Scout code" on these. ---
  {
    title: "Episodes render in 16:9 instead of 9:16",
    description:
      "QA reports every generated episode comes out landscape with black bars on phones. Product spec is vertical 9:16 for the app feed.",
    status: "todo",
    priority: "high",
    ageDays: 1,
  },
  {
    title: "Retry failed TTS jobs",
    description:
      "One TTS 429 fails the whole episode. Retry transient voice-over failures with backoff instead of failing generation.",
    status: "todo",
    priority: "medium",
    ageDays: 3,
  },
  {
    title: "Add burned-in subtitles to episodes",
    description: "Most viewers watch muted. Episodes need subtitles burned into the video, readable on a phone.",
    status: "todo",
    priority: "medium",
    ageDays: 8,
  },
  {
    title: "Switch video provider to Kling",
    description: "Kling gives better motion for drama scenes. Move clip generation from the current Kling integration to the new API version.",
    status: "todo",
    priority: "low",
    ageDays: 5,
  },
  {
    title: "Improve generation quality",
    description: "Episodes feel off. Make them better.",
    status: "todo",
    priority: "medium",
    ageDays: 9,
  },
  {
    title: "Fix flaky checkout e2e test",
    description:
      "checkout.spec.ts fails ~1 in 5 runs on CI with a timeout waiting for the payment iframe. Blocks merges on main.",
    status: "todo",
    priority: "high",
    ageDays: 6,
  },
  {
    title: "Migrate auth service to Node 24",
    description:
      "Node 20 goes EOL soon. Bump the runtime, update the Dockerfile, check native deps (bcrypt) and run the load test.",
    status: "in-progress",
    priority: "medium",
    ageDays: 12,
    subtasks: [
      { title: "Update Dockerfile base image", description: "", status: "done", priority: "medium", ageDays: 10 },
      { title: "Rebuild bcrypt and check native deps", description: "", status: "in-progress", priority: "medium", ageDays: 10 },
      { title: "Run load test against staging", description: "", status: "todo", priority: "low", ageDays: 10 },
    ],
  },
  {
    title: "Add rate limiting to public API",
    description:
      "We had two scraping incidents last month. Add per-key limits on /v1/* and return 429 with Retry-After.",
    status: "todo",
    priority: "high",
    ageDays: 2,
  },
  {
    title: "Improve search",
    description: "Search is bad, make it better.",
    status: "todo",
    priority: "medium",
    ageDays: 20,
  },
  {
    title: "Write runbook for database failover",
    description:
      "On-call had no documented steps during the last incident. Cover promotion of the replica, DNS switch and verification.",
    status: "todo",
    priority: "low",
    ageDays: 30,
  },
  {
    title: "Dashboard loads slowly for large teams",
    description:
      "Teams with 200+ members see 6–8s loads. Suspect the N+1 query in the members widget.",
    status: "in-progress",
    priority: "high",
    ageDays: 4,
    subtasks: [
      { title: "Profile the members widget query", description: "", status: "done", priority: "high", ageDays: 3 },
      { title: "Batch member lookups", description: "", status: "todo", priority: "high", ageDays: 3 },
    ],
  },
  {
    title: "Upgrade React Query to v5 in admin app",
    description: "Admin app is still on v4. Follow the migration guide, mostly renamed options.",
    status: "done",
    priority: "low",
    ageDays: 15,
  },
  {
    title: "Set up error alerts for payment webhooks",
    description:
      "Failed Stripe webhooks are only visible in logs. Alert the payments channel when the failure rate is above 2% for 10 minutes.",
    status: "todo",
    priority: "medium",
    ageDays: 9,
  },
  {
    title: "Remove legacy feature flags",
    description: "~40 flags have been at 100% for more than 3 months. Delete them and the dead code paths.",
    status: "todo",
    priority: "low",
    ageDays: 45,
  },
  {
    title: "Release notes for v2.3",
    description: "Collect merged PRs since v2.2 and write user-facing release notes.",
    status: "done",
    priority: "medium",
    ageDays: 1,
  },
];

function toRow(t: Omit<SeedTask, "subtasks">, parentId?: number): NewTaskRow {
  const { ageDays, ...rest } = t;
  const createdAt = daysAgo(ageDays);
  return {
    ...rest,
    parentId,
    createdAt,
    updatedAt: createdAt,
    completedAt: t.status === "done" ? daysAgo(Math.max(ageDays - 1, 0)) : null,
  };
}

function main() {
  const reset = process.argv.includes("--reset");
  const db = createDb();

  const [{ value: existing }] = db.select({ value: count() }).from(tasks).all();
  if (existing > 0 && !reset) {
    console.error(
      `Database already has ${existing} tasks. Use "npm run db:seed -- --reset" to replace them.`,
    );
    process.exit(1);
  }

  db.transaction((tx) => {
    if (reset) tx.delete(tasks).run();
    for (const task of seed) {
      const { subtasks, ...parent } = task;
      const [{ id }] = tx.insert(tasks).values(toRow(parent)).returning({ id: tasks.id }).all();
      for (const sub of subtasks ?? []) tx.insert(tasks).values(toRow(sub, id)).run();
    }
  });

  const total = seed.reduce((n, t) => n + 1 + (t.subtasks?.length ?? 0), 0);
  console.log(`Seeded ${total} tasks.`);
}

main();
