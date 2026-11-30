import { Suspense } from "react";

import { PageHeader } from "@/components/common/page-header";
import { TaskBoardWithAgents } from "@/features/agents";
import { TaskListSkeleton } from "@/features/tasks";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:py-10">
      <PageHeader title="DevLog" description="What the team is working on." />

      {/* TaskBoard reads filters from the URL (useSearchParams), so it needs a Suspense boundary. */}
      <Suspense fallback={<TaskListSkeleton />}>
        <TaskBoardWithAgents />
      </Suspense>
    </main>
  );
}
