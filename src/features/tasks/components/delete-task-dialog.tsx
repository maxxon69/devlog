"use client";

import { ConfirmDialog } from "@/components/common/confirm-dialog";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskTitle: string;
  subtaskCount: number;
  onConfirm: () => void;
};

export function DeleteTaskDialog({ open, onOpenChange, taskTitle, subtaskCount, onConfirm }: Props) {
  const title =
    subtaskCount > 0
      ? `Delete task and ${subtaskCount} subtask${subtaskCount === 1 ? "" : "s"}?`
      : "Delete task?";

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={<>&ldquo;{taskTitle}&rdquo; will be deleted permanently. This can&apos;t be undone.</>}
      confirmLabel="Delete"
      destructive
      onConfirm={onConfirm}
    />
  );
}
