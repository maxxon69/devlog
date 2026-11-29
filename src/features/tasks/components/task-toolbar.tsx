"use client";

import { ArrowDownWideNarrowIcon, ArrowUpNarrowWideIcon, PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

import { TASK_STATUSES, type TaskStatus } from "../domain";
import type { ListTasksQuery, TaskSort } from "../schemas";
import { STATUS_LABEL } from "./task-meta";

const ALL = "all";

type Props = {
  filters: ListTasksQuery;
  onChange: (patch: Partial<ListTasksQuery>) => void;
  onCreate: () => void;
};

export function TaskToolbar({ filters, onChange, onCreate }: Props) {
  const isAsc = filters.order === "asc";
  const orderHint =
    filters.sort === "date"
      ? isAsc ? "Oldest first" : "Newest first"
      : isAsc ? "Low priority first" : "High priority first";

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <Tabs
        value={filters.status ?? ALL}
        onValueChange={(v) => onChange({ status: v === ALL ? undefined : (v as TaskStatus) })}
      >
        <TabsList>
          <TabsTrigger value={ALL}>All</TabsTrigger>
          {TASK_STATUSES.map((status) => (
            <TabsTrigger key={status} value={status}>
              {STATUS_LABEL[status]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="flex items-center gap-2 sm:ml-auto">
        <Select value={filters.sort} onValueChange={(v) => onChange({ sort: v as TaskSort })}>
          <SelectTrigger aria-label="Sort by" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="date">Sort: Date</SelectItem>
            <SelectItem value="priority">Sort: Priority</SelectItem>
          </SelectContent>
        </Select>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={orderHint}
              onClick={() => onChange({ order: isAsc ? "desc" : "asc" })}
            >
              {isAsc ? <ArrowUpNarrowWideIcon /> : <ArrowDownWideNarrowIcon />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{orderHint}</TooltipContent>
        </Tooltip>

        <Button onClick={onCreate} className="ml-auto sm:ml-0">
          <PlusIcon data-icon="inline-start" />
          New task
        </Button>
      </div>
    </div>
  );
}
