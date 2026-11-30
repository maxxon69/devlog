"use client";

import { ChevronRightIcon, WrenchIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import type { AgentTrace } from "../schemas";

/** Collapsed "How the agent decided": steps, tool calls, repair, tokens. */
export function AgentTraceView({ trace }: { trace: AgentTrace }) {
  const tokens = trace.usage.inputTokens + trace.usage.outputTokens;
  const summary = trace.mock
    ? "mock result, no model call"
    : `${trace.steps.length} steps · ${(trace.durationMs / 1000).toFixed(1)}s · ${formatTokens(tokens)} tokens`;

  return (
    <details className="group text-xs text-muted-foreground">
      <summary className="flex cursor-pointer list-none items-center gap-1 select-none hover:text-foreground">
        <ChevronRightIcon className="size-3.5 transition-transform group-open:rotate-90" />
        How the agent decided
        <span className="text-subtle-foreground">· {summary}</span>
      </summary>

      <div className="mt-2 flex flex-col gap-2 rounded-md border bg-background/40 p-3">
        {trace.mock ? (
          <p>
            Mock mode ({trace.mockReason === "no-api-key" ? "no OPENAI_API_KEY" : "AI_MOCK=true"}): a deterministic
            heuristic produced this result. It passed the same validation as a real answer.
          </p>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {trace.steps.map((step) => (
              <li key={step.n} className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-subtle-foreground">#{step.n}</span>
                {step.toolCalls.length > 0 ? (
                  step.toolCalls.map((call, i) => (
                    <Badge
                      key={i}
                      variant="outline"
                      className={cn("font-mono", !call.ok && "border-destructive/40 text-destructive")}
                      title={JSON.stringify(call.input)}
                    >
                      <WrenchIcon data-icon="inline-start" />
                      {call.name}
                      <span className="text-subtle-foreground">{call.ms}ms</span>
                    </Badge>
                  ))
                ) : (
                  <span>{step.finishReason === "stop" ? "final answer" : step.finishReason}</span>
                )}
                {step.attempt === 2 && <span className="text-subtle-foreground">(repair)</span>}
              </li>
            ))}
          </ol>
        )}

        {trace.repairAttempted && (
          <div>
            <p className="text-foreground">The first answer failed validation and was sent back to the model:</p>
            <ul className="mt-1 list-disc pl-4">
              {trace.repairIssues.map((issue, i) => (
                <li key={i}>{issue}</li>
              ))}
            </ul>
          </div>
        )}

        {trace.model && (
          <p className="font-mono text-subtle-foreground">
            {trace.model} · stopped by {trace.stoppedBy ?? "–"}
          </p>
        )}
      </div>
    </details>
  );
}

function formatTokens(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}
