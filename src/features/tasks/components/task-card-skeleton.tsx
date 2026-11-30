import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors the TaskCard layout so the page doesn't jump when data arrives. */
export function TaskCardSkeleton() {
  return (
    <div className="rounded-lg border bg-card px-4 py-3" aria-hidden>
      <Skeleton className="h-4 w-3/5" />
      <div className="mt-2 space-y-1.5">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-[70%]" />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="h-4 w-14 rounded-full" />
        <Skeleton className="h-4 w-16 rounded-full" />
        <Skeleton className="ml-auto h-3.5 w-24" />
      </div>
    </div>
  );
}

export function TaskListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-2" role="status" aria-label="Loading tasks">
      {Array.from({ length: count }, (_, i) => (
        <TaskCardSkeleton key={i} />
      ))}
    </div>
  );
}
