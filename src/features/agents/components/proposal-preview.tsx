"use client";

import { Loader2Icon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { PRIORITY_LABEL, PriorityIcon, TASK_PRIORITIES, type TaskPriority, TITLE_MAX } from "@/features/tasks";
import { cn } from "@/lib/utils";

import type { ProposedSubtask } from "../schemas";

type Draft = ProposedSubtask & { selected: boolean };

type Props = {
  subtasks: ProposedSubtask[];
  creating: boolean;
  regenerating: boolean;
  onCreate: (subtasks: Pick<ProposedSubtask, "title" | "description" | "priority">[]) => void;
  onRegenerate: () => void;
  onCancel: () => void;
};

/**
 * The agent's proposal before anything is written: all items checked by
 * default, title and priority editable, description and rationale read-only.
 */
export function ProposalPreview({ subtasks, creating, regenerating, onCreate, onRegenerate, onCancel }: Props) {
  const [drafts, setDrafts] = useState<Draft[]>(() => subtasks.map((s) => ({ ...s, selected: true })));
  const selected = drafts.filter((d) => d.selected);
  const valid = selected.length > 0 && selected.every((d) => d.title.trim().length > 0);
  const busy = creating || regenerating;

  const update = (i: number, patch: Partial<Draft>) =>
    setDrafts((prev) => prev.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  function create() {
    if (!valid || busy) return;
    onCreate(selected.map(({ title, description, priority }) => ({ title: title.trim(), description, priority })));
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y overflow-hidden rounded-md border bg-card">
        {drafts.map((draft, i) => (
          <li key={i} className={cn("flex gap-2.5 px-3 py-2.5", !draft.selected && "opacity-50")}>
            <Checkbox
              checked={draft.selected}
              onCheckedChange={(checked) => update(i, { selected: checked === true })}
              aria-label={`Include "${draft.title}"`}
              className="mt-1.5"
              disabled={busy}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                <Input
                  value={draft.title}
                  onChange={(e) => update(i, { title: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                  maxLength={TITLE_MAX}
                  aria-label="Subtask title"
                  aria-invalid={draft.selected && draft.title.trim().length === 0}
                  className="h-7 border-transparent bg-transparent px-1.5 text-[13px] font-medium shadow-none hover:border-input focus-visible:border-ring dark:bg-transparent"
                  disabled={busy || !draft.selected}
                />
                <Select
                  value={draft.priority}
                  onValueChange={(value) => update(i, { priority: value as TaskPriority })}
                  disabled={busy || !draft.selected}
                >
                  <SelectTrigger size="sm" aria-label="Priority" className="w-28 shrink-0">
                    <span className="flex items-center gap-1.5">
                      <PriorityIcon priority={draft.priority} />
                      {PRIORITY_LABEL[draft.priority]}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p}>
                        <PriorityIcon priority={p} />
                        {PRIORITY_LABEL[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {draft.description && <p className="px-1.5 text-xs text-muted-foreground">{draft.description}</p>}
              {draft.rationale && <p className="px-1.5 text-xs text-subtle-foreground">Why: {draft.rationale}</p>}
            </div>
          </li>
        ))}
      </ul>

      <div className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={create} disabled={!valid || busy}>
          {creating && <Loader2Icon data-icon="inline-start" className="animate-spin" />}
          Create {selected.length} {selected.length === 1 ? "subtask" : "subtasks"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onRegenerate} disabled={busy}>
          {regenerating && <Loader2Icon data-icon="inline-start" className="animate-spin" />}
          Regenerate
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={creating}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
