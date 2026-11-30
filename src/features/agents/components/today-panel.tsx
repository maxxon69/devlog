"use client";

import { ChevronRightIcon, Loader2Icon, SparklesIcon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PRIORITY_LABEL, PriorityIcon } from "@/features/tasks";

import { usePrioritize } from "../client/hooks";
import { type PlanAction, PLAN_NOTE_MAX, type PrioritizeResponse, type TaskSignals } from "../schemas";
import { agentErrorMessage } from "./agent-error";
import { AgentTraceView } from "./agent-trace-view";

const ACTION_LABEL: Record<PlanAction, string> = {
  start: "Start",
  continue: "Continue",
  finish: "Finish",
  unblock: "Unblock",
};

/**
 * Agent A above the task list: optional note → Plan my day → 1–3 focus tasks,
 * "Also considered", and the trace. Read-only: clicking a task opens it.
 */
export function TodayPanel({ onOpenTask }: { onOpenTask: (id: number) => void }) {
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(true);
  const [response, setResponse] = useState<PrioritizeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const prioritize = usePrioritize();

  function run() {
    setError(null);
    prioritize.mutate(
      { note: note.trim() || undefined },
      {
        onSuccess: (data) => setResponse(data),
        onError: (e) => setError(agentErrorMessage(e, "plan")),
      },
    );
  }

  const tasks = new Map((response?.tasks ?? []).map((t) => [t.id, t]));
  const result = response?.result;

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-background/40 p-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase hover:text-foreground"
          aria-expanded={open}
        >
          <ChevronRightIcon className={`size-3.5 transition-transform ${open ? "rotate-90" : ""}`} />
          <SparklesIcon className="size-3.5 text-primary" />
          Today
        </button>
        {response?.mock && (
          <Badge variant="outline" title="No LLM call: a deterministic mock produced this result">
            Mock
          </Badge>
        )}
      </div>

      {open && (
        <>
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              run();
            }}
          >
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={PLAN_NOTE_MAX}
              placeholder="Optional note: “I have 2 hours”, “focus on the release”…"
              className="h-8"
            />
            <Button type="submit" size="sm" disabled={prioritize.isPending} className="shrink-0">
              {prioritize.isPending ? (
                <Loader2Icon data-icon="inline-start" className="animate-spin" />
              ) : (
                <SparklesIcon data-icon="inline-start" />
              )}
              {prioritize.isPending ? "Planning…" : response ? "Regenerate" : "Plan my day"}
            </Button>
          </form>

          {error && (
            <p className="flex items-start gap-2 text-[13px] text-destructive">
              <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
              {error}
            </p>
          )}

          {result?.kind === "empty" && <p className="text-[13px] text-muted-foreground">{result.reason}</p>}

          {result?.kind === "plan" && (
            <div className="flex flex-col gap-2">
              <p className="text-[13px] text-foreground">{result.summary}</p>

              <ol className="flex flex-col gap-1.5">
                {result.focus.map((item, i) => (
                  <PlanRow
                    key={item.taskId}
                    index={i + 1}
                    task={tasks.get(item.taskId)}
                    taskId={item.taskId}
                    action={ACTION_LABEL[item.action]}
                    reason={item.reason}
                    onOpen={onOpenTask}
                  />
                ))}
              </ol>

              {result.later.length > 0 && (
                <details className="group text-xs text-muted-foreground">
                  <summary className="flex cursor-pointer list-none items-center gap-1 select-none hover:text-foreground">
                    <ChevronRightIcon className="size-3.5 transition-transform group-open:rotate-90" />
                    Also considered
                    <span className="text-subtle-foreground">· {result.later.length}</span>
                  </summary>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {result.later.map((item) => (
                      <PlanRow
                        key={item.taskId}
                        task={tasks.get(item.taskId)}
                        taskId={item.taskId}
                        reason={item.reason}
                        onOpen={onOpenTask}
                      />
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}

          {response && <AgentTraceView trace={response.trace} />}
        </>
      )}
    </section>
  );
}

function PlanRow({
  index,
  task,
  taskId,
  action,
  reason,
  onOpen,
}: {
  index?: number;
  task: TaskSignals | undefined;
  taskId: number;
  action?: string;
  reason: string;
  onOpen: (id: number) => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(taskId)}
        className="flex w-full flex-col gap-1 rounded-md border px-3 py-2 text-left hover:bg-accent/50"
      >
        <span className="flex items-center gap-2 text-[13px] text-foreground">
          {index !== undefined && <span className="font-mono text-subtle-foreground">{index}</span>}
          {task && <PriorityIcon priority={task.priority} />}
          <span className="truncate">{task?.title ?? `Task #${taskId}`}</span>
          {action && (
            <Badge variant="secondary" className="ml-auto shrink-0">
              {action}
            </Badge>
          )}
        </span>
        <span className="text-xs text-muted-foreground">
          {task && `${PRIORITY_LABEL[task.priority]} · ${task.status} · ${task.ageDays}d old · `}
          {reason}
        </span>
      </button>
    </li>
  );
}
