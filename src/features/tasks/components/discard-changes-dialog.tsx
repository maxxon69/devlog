"use client";

import { ConfirmDialog } from "@/components/common/confirm-dialog";

type Props = {
  open: boolean;
  onKeepEditing: () => void;
  onDiscard: () => void;
};

export function DiscardChangesDialog({ open, onKeepEditing, onDiscard }: Props) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !next && onKeepEditing()}
      title="Discard unsaved changes?"
      description="Your edits to this task haven't been saved."
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      destructive
      onConfirm={onDiscard}
    />
  );
}
