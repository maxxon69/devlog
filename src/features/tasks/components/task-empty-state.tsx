import { FilterXIcon, NotebookPenIcon, PlusIcon } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";

import type { TaskStatus } from "../domain";

type Props =
  | { kind: "no-tasks"; onCreate: () => void }
  | { kind: "no-matches"; status: TaskStatus; onShowAll: () => void };

export function TaskEmptyState(props: Props) {
  if (props.kind === "no-matches") {
    return (
      <EmptyState
        icon={FilterXIcon}
        title={`Nothing in ${props.status}`}
        description="Either you're done, or nobody has started yet."
      >
        <Button variant="outline" onClick={props.onShowAll}>
          Show all
        </Button>
      </EmptyState>
    );
  }

  return (
    <EmptyState
      icon={NotebookPenIcon}
      title="Clean slate"
      description="Nothing on the log yet. Add the first task — or let the agents help once you have a few."
    >
      <Button onClick={props.onCreate}>
        <PlusIcon data-icon="inline-start" />
        New task
      </Button>
      <p className="text-xs text-subtle-foreground">
        Want demo data? Run{" "}
        <code className="rounded border bg-muted px-1 py-0.5 font-mono text-muted-foreground">npm run db:seed</code>
      </p>
    </EmptyState>
  );
}
