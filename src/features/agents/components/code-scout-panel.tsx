"use client";

import { ExternalLinkIcon, Loader2Icon, ScanSearchIcon, TriangleAlertIcon } from "lucide-react";

import { RelativeTime } from "@/components/common/relative-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLinkedRepo } from "@/features/repo";
import type { TaskWithSubtasks } from "@/features/tasks";

import { useCodeBrief, useCodeScout } from "../client/code-scout";
import type { CodeBriefVerdict, StoredCodeBrief } from "../code-brief";
import { agentErrorMessage } from "./agent-error";
import { AgentTraceView } from "./agent-trace-view";

const VERDICT: Record<CodeBriefVerdict, { label: string; className: string }> = {
  relevant_code_found: { label: "Relevant code found", className: "border-primary/40 text-primary" },
  already_implemented: { label: "Already implemented", className: "border-success/40 text-success" },
  not_found: { label: "Not found in repo", className: "text-muted-foreground" },
  needs_clarification: { label: "Needs clarification", className: "border-priority-medium/40 text-priority-medium" },
};

/** Agent D in the task Sheet: Scout code → Code brief with links to the snapshot commit. */
export function CodeScoutPanel({ task }: { task: TaskWithSubtasks }) {
  const { data: repo } = useLinkedRepo();
  const { data: stored } = useCodeBrief(task.id);
  const scout = useCodeScout(task.id);

  return (
    <section className="flex flex-col gap-2 rounded-md border bg-background/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Code context</h3>
        {repo && (
          <Button type="button" size="sm" variant="ghost" disabled={scout.isPending} onClick={() => scout.mutate()}>
            {scout.isPending ? <Loader2Icon className="animate-spin" /> : <ScanSearchIcon />}
            {scout.isPending ? "Scouting…" : stored ? "Re-scout" : "Scout code"}
          </Button>
        )}
      </div>

      {!repo ? (
        <p className="text-xs text-muted-foreground">
          No repo linked. Use <span className="text-foreground">Connect repo</span> in the header to let Code Scout find
          the relevant code.
        </p>
      ) : (
        <>
          {scout.isError && (
            <p className="flex items-center gap-1.5 text-xs text-destructive">
              <TriangleAlertIcon className="size-3.5" /> {agentErrorMessage(scout.error, "code brief")}
              {stored && " The previous brief is shown below."}
            </p>
          )}
          {stored ? (
            <BriefView stored={stored} repo={repo} />
          ) : (
            !scout.isPending &&
            !scout.isError && (
              <p className="text-xs text-muted-foreground">
                Code Scout reads {repo.owner}/{repo.name} and finds where this task lives in the code.
              </p>
            )
          )}
        </>
      )}
    </section>
  );
}

function BriefView({ stored, repo }: { stored: StoredCodeBrief; repo: { owner: string; name: string } }) {
  const { brief } = stored;
  const verdict = VERDICT[brief.verdict];
  const fileUrl = (path: string, start: number | null, end: number | null) =>
    `https://github.com/${repo.owner}/${repo.name}/blob/${stored.sha}/${path}${start ? `#L${start}${end && end !== start ? `-L${end}` : ""}` : ""}`;

  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className={verdict.className}>
          {verdict.label}
        </Badge>
        {stored.stale && (
          <Badge variant="outline" className="border-priority-medium/40 text-priority-medium">
            Stale: repo resynced
          </Badge>
        )}
        {brief.partial && (
          <Badge variant="outline" className="text-muted-foreground">
            Partial: ran out of steps
          </Badge>
        )}
      </div>
      <p className="leading-relaxed">{brief.summary}</p>

      {brief.files.length > 0 && (
        <ul className="flex flex-col gap-1">
          {brief.files.map((f, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-x-2">
              <span className="w-12 shrink-0 text-xs text-subtle-foreground">{f.role}</span>
              <a
                href={fileUrl(f.path, f.startLine, f.endLine)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline"
              >
                {f.path}
                {f.startLine ? `:${f.startLine}${f.endLine && f.endLine !== f.startLine ? `-${f.endLine}` : ""}` : ""}
                <ExternalLinkIcon className="size-3" />
              </a>
              <span className="text-xs text-muted-foreground">{f.reason}</span>
            </li>
          ))}
        </ul>
      )}

      <List title="Approach" items={brief.approach} ordered />
      <List title="Risks" items={brief.risks} />
      <List title="Questions" items={brief.openQuestions} />

      <div className="flex flex-wrap items-center gap-2 text-xs text-subtle-foreground">
        <span className="font-mono">{stored.sha.slice(0, 7)}</span>·<RelativeTime date={stored.createdAt} />
      </div>
      <AgentTraceView trace={stored.trace} />
    </div>
  );
}

function List({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) {
  if (items.length === 0) return null;
  const Tag = ordered ? "ol" : "ul";
  return (
    <div>
      <div className="mb-0.5 text-xs font-medium text-muted-foreground">{title}</div>
      <Tag className={`${ordered ? "list-decimal" : "list-disc"} flex flex-col gap-0.5 pl-5 text-[13px]`}>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </Tag>
    </div>
  );
}
