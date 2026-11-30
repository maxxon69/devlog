"use client";

import { Loader2Icon, SparklesIcon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type TaskWithSubtasks, useCreateSubtasks } from "@/features/tasks";

import { AgentApiError } from "../client/api-client";
import { useDecompose } from "../client/hooks";
import {
  type AgentTrace,
  CLARIFY_MAX_ROUNDS,
  type Clarification,
  type ClarifyQuestion,
  type ProposedSubtask,
} from "../schemas";
import { AgentTraceView } from "./agent-trace-view";
import { ClarifyForm } from "./clarify-form";
import { ProposalPreview } from "./proposal-preview";

type View =
  | { type: "idle" }
  | { type: "clarify"; questions: ClarifyQuestion[]; trace: AgentTrace; run: number }
  | { type: "proposal"; subtasks: ProposedSubtask[]; trace: AgentTrace; run: number }
  | { type: "error"; message: string };

type RunParams = { rounds: Clarification[][]; force: boolean };

/**
 * Agent B in the task Sheet: Break down → (clarify) → editable proposal →
 * Create. Nothing is written until the user clicks Create.
 */
export function DecomposeTools({ task }: { task: TaskWithSubtasks }) {
  const [view, setView] = useState<View>({ type: "idle" });
  const [params, setParams] = useState<RunParams>({ rounds: [], force: false });
  const decompose = useDecompose();
  const createSubtasks = useCreateSubtasks();
  const isDone = task.status === "done";

  function run(next: RunParams) {
    setParams(next);
    decompose.mutate(
      { taskId: task.id, clarifications: next.rounds, force: next.force },
      {
        onSuccess: ({ result, trace }) =>
          setView(
            result.kind === "clarify"
              ? { type: "clarify", questions: result.questions, trace, run: Date.now() }
              : { type: "proposal", subtasks: result.subtasks, trace, run: Date.now() },
          ),
        onError: (error) => setView({ type: "error", message: errorMessage(error) }),
      },
    );
  }

  const start = () => run({ rounds: [], force: false });
  const reset = () => {
    decompose.reset();
    setView({ type: "idle" });
  };

  function create(subtasks: Pick<ProposedSubtask, "title" | "description" | "priority">[]) {
    createSubtasks.mutate(
      { parentId: task.id, input: { subtasks } },
      {
        onSuccess: ({ subtasks: created }) => {
          toast.success(`Created ${created.length} ${created.length === 1 ? "subtask" : "subtasks"}`);
          reset();
        },
        onError: (error) => toast.error(`Could not create subtasks: ${error.message}`),
      },
    );
  }

  if (view.type === "idle") {
    return (
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={start} disabled={isDone || decompose.isPending}>
          {decompose.isPending ? (
            <Loader2Icon data-icon="inline-start" className="animate-spin" />
          ) : (
            <SparklesIcon data-icon="inline-start" />
          )}
          {decompose.isPending ? "Thinking…" : "Break down with AI"}
        </Button>
        <span className="text-xs text-subtle-foreground">
          {isDone ? "Done tasks can't be broken down." : "Uses the saved title and description."}
        </span>
      </div>
    );
  }

  const trace = view.type === "clarify" || view.type === "proposal" ? view.trace : null;
  // While answers are being sent (or a retry runs) the old questions/error are stale: show progress instead.
  const thinking = decompose.isPending && view.type !== "proposal";

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-background/40 p-3">
      <div className="flex items-center gap-2">
        <SparklesIcon className="size-3.5 text-primary" />
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">AI breakdown</span>
        {trace?.mock && (
          <Badge variant="outline" title="No LLM call: a deterministic mock produced this result">
            Mock
          </Badge>
        )}
        {decompose.isPending && !thinking && (
          <Loader2Icon className="ml-auto size-3.5 animate-spin text-muted-foreground" />
        )}
      </div>

      {thinking && <ThinkingState answered={params.rounds.length > 0} forced={params.force} />}

      {!thinking && view.type === "clarify" && (
        <ClarifyForm
          // A new form per agent response, so answers always match the questions shown.
          key={view.run}
          questions={view.questions}
          round={params.rounds.length + 1}
          maxRounds={CLARIFY_MAX_ROUNDS}
          pending={decompose.isPending}
          onSubmit={(answers) => run({ rounds: [...params.rounds, answers], force: false })}
          onSkip={() => run({ rounds: params.rounds, force: true })}
        />
      )}

      {view.type === "proposal" && (
        <ProposalPreview
          key={view.run}
          subtasks={view.subtasks}
          creating={createSubtasks.isPending}
          regenerating={decompose.isPending}
          onCreate={create}
          onRegenerate={() => run(params)}
          onCancel={reset}
        />
      )}

      {!thinking && view.type === "error" && (
        <div className="flex flex-col gap-2">
          <p className="flex items-start gap-2 text-[13px] text-destructive">
            <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
            {view.message}
          </p>
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={() => run(params)} disabled={decompose.isPending}>
              Try again
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={reset} disabled={decompose.isPending}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {trace && !thinking && <AgentTraceView trace={trace} />}
    </div>
  );
}

/** Shown while the agent runs again after answers, Skip or Try again (it can take 10–20 s). */
function ThinkingState({ answered, forced }: { answered: boolean; forced: boolean }) {
  return (
    <div className="flex items-center gap-2.5 rounded-md border border-dashed px-3 py-4 text-[13px] text-muted-foreground">
      <Loader2Icon className="size-4 shrink-0 animate-spin text-primary" />
      <div className="flex flex-col">
        <span className="text-foreground">
          {forced ? "Breaking the task down…" : answered ? "Reading your answers…" : "Thinking…"}
        </span>
        <span className="text-xs text-subtle-foreground">
          The agent re-reads the task, checks related tasks and validates its proposal. This can take 10–20 seconds.
        </span>
      </div>
    </div>
  );
}

function errorMessage(error: Error): string {
  if (!(error instanceof AgentApiError)) return error.message;
  switch (error.code) {
    case "invalid_output":
      return "The agent couldn't produce a valid breakdown, even after correcting itself. Try again or rephrase the task.";
    case "step_limit":
      return "The agent ran out of steps before finishing. Try again.";
    case "timeout":
      return "The agent took too long to answer. Try again.";
    case "provider_error":
      return "The AI provider request failed. Check OPENAI_API_KEY and try again.";
    default:
      return error.message;
  }
}
