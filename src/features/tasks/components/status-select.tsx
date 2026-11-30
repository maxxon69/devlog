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
import { StatusIcon } from "./status-icon";
import { STATUS_LABEL } from "./task-meta";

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
        className={cn(
          "data-[size=sm]:h-6 data-[size=sm]:gap-1.5 data-[size=sm]:rounded-full data-[size=sm]:bg-transparent data-[size=sm]:px-2 data-[size=sm]:text-xs",
          className,
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TASK_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            <StatusIcon status={status} />
            {STATUS_LABEL[status]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
