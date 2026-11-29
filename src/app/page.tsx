import { Suspense } from "react";

import { TaskBoard, TaskListSkeleton } from "@/features/tasks";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:py-12">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">DevLog</h1>
        <p className="mt-1 text-sm text-muted-foreground">What the team is working on.</p>
      </header>

      {/* TaskBoard reads filters from the URL (useSearchParams), so it needs a Suspense boundary. */}
      <Suspense fallback={<TaskListSkeleton />}>
        <TaskBoard />
      </Suspense>
    </main>
  );
}
