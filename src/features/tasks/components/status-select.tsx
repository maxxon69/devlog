"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { TASK_STATUSES, type TaskStatus } from "../domain";
import { STATUS_DOT, STATUS_LABEL } from "./task-meta";

export function StatusDot({ status }: { status: TaskStatus }) {
  return <span aria-hidden className={cn("size-2 shrink-0 rounded-full", STATUS_DOT[status])} />;
}

type Props = {
  value: TaskStatus;
  onChange: (status: TaskStatus) => void;
  size?: "sm" | "default";
  className?: string;
  disabled?: boolean;
};

export function StatusSelect({ value, onChange, size = "default", className, disabled }: Props) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as TaskStatus)} disabled={disabled}>
      <SelectTrigger
        size={size}
        aria-label="Status"
        className={cn("data-[size=sm]:h-6 data-[size=sm]:rounded-full data-[size=sm]:px-2 data-[size=sm]:text-xs", className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TASK_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            <StatusDot status={status} />
            {STATUS_LABEL[status]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
