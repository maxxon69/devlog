import { cn } from "@/lib/utils";

import type { TaskStatus } from "../domain";
import { STATUS_COLOR } from "./task-meta";

/** Linear-style status glyph: empty circle, half-filled circle, filled check. */
export function StatusIcon({ status, className }: { status: TaskStatus; className?: string }) {
  return (
    <svg
      viewBox="0 0 14 14"
      aria-hidden
      className={cn("size-3.5 shrink-0", STATUS_COLOR[status], className)}
    >
      {status === "done" ? (
        <>
          <circle cx="7" cy="7" r="6" fill="currentColor" />
          <path
            d="M4.5 7.2 6.2 8.8 9.5 5.4"
            fill="none"
            stroke="var(--background)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle cx="7" cy="7" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
          {status === "in-progress" && <path d="M7 3.5a3.5 3.5 0 0 1 0 7Z" fill="currentColor" />}
        </>
      )}
    </svg>
  );
}
