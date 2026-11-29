import { FilterXIcon, NotebookPenIcon, PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { TaskStatus } from "../domain";

type Props =
  | { kind: "no-tasks"; onCreate: () => void }
  | { kind: "no-matches"; status: TaskStatus; onShowAll: () => void };

export function TaskEmptyState(props: Props) {
  const isFiltered = props.kind === "no-matches";
  const Icon = isFiltered ? FilterXIcon : NotebookPenIcon;

  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-14 text-center">
      <div className="flex size-11 items-center justify-center rounded-full bg-muted">
        <Icon className="size-5 text-muted-foreground" />
      </div>

      {isFiltered ? (
        <>
          <h2 className="mt-4 text-lg font-semibold">Nothing in {props.status}</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            Either you&apos;re done, or nobody has started yet.
          </p>
          <Button variant="outline" className="mt-5" onClick={props.onShowAll}>
            Show all
          </Button>
        </>
      ) : (
        <>
          <h2 className="mt-4 text-lg font-semibold">Clean slate</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            Nothing on the log yet. Add the first task — or let the agents help once you have a few.
          </p>
          <Button className="mt-5" onClick={props.onCreate}>
            <PlusIcon data-icon="inline-start" />
            New task
          </Button>
          <p className="mt-4 text-xs text-muted-foreground">
            Want demo data? Run <code className="rounded bg-muted px-1 py-0.5 font-mono">npm run db:seed</code>
          </p>
        </>
      )}
    </div>
  );
}
