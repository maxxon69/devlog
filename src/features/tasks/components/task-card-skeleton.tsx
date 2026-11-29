import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors the TaskCard layout so the page doesn't jump when data arrives. */
export function TaskCardSkeleton() {
  return (
    <div className="rounded-xl border bg-card p-4" aria-hidden>
      <Skeleton className="h-5 w-3/5" />
      <div className="mt-3 space-y-2">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-[70%]" />
      </div>
      <div className="mt-4 flex items-center gap-2">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="h-5 w-14 rounded-full" />
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="ml-auto h-4 w-20" />
      </div>
    </div>
  );
}

export function TaskListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-3" role="status" aria-label="Loading tasks">
      {Array.from({ length: count }, (_, i) => (
        <TaskCardSkeleton key={i} />
      ))}
    </div>
  );
}
