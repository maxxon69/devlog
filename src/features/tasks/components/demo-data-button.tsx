"use client";

import { DatabaseIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";

import { ApiError } from "../client/api-client";
import { useLoadDemo } from "../client/hooks";

/**
 * Loads the demo tasks (same data as `npm run db:seed`). On a non-empty board
 * the server refuses, and the button asks before replacing every task.
 */
export function DemoDataButton({ variant = "ghost" }: { variant?: "ghost" | "outline" }) {
  const loadDemo = useLoadDemo();
  const [confirm, setConfirm] = useState<string | null>(null);

  function load(reset: boolean) {
    loadDemo.mutate(
      { reset },
      {
        onSuccess: ({ inserted, replaced }) =>
          toast.success(`Loaded ${inserted} demo tasks${replaced ? `, replaced ${replaced}` : ""}`),
        onError: (error) => {
          if (!reset && error instanceof ApiError && error.status === 400) setConfirm(error.message);
          else toast.error(`Could not load demo data: ${error.message}`);
        },
      },
    );
  }

  return (
    <>
      <Button type="button" size="sm" variant={variant} disabled={loadDemo.isPending} onClick={() => load(false)}>
        {loadDemo.isPending ? <Loader2Icon className="animate-spin" /> : <DatabaseIcon />}
        Load demo data
      </Button>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Replace all tasks with demo data?"
        description={`${confirm ?? ""} All current tasks, subtasks and code briefs will be deleted. The linked repo stays.`}
        confirmLabel="Replace with demo data"
        destructive
        onConfirm={() => {
          setConfirm(null);
          load(true);
        }}
      />
    </>
  );
}
