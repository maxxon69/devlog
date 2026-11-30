import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type Props = {
  icon: LucideIcon;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons and hints under the text. */
  children?: React.ReactNode;
  tone?: "default" | "destructive";
};

/** Centered placeholder for empty lists and load errors. */
export function EmptyState({ icon: Icon, title, description, children, tone = "default" }: Props) {
  const isError = tone === "destructive";

  return (
    <div
      role={isError ? "alert" : undefined}
      className={cn(
        "flex flex-col items-center rounded-lg border border-dashed px-6 py-14 text-center",
        isError && "border-solid border-destructive/30 bg-destructive/5",
      )}
    >
      <div
        className={cn(
          "flex size-10 items-center justify-center rounded-md border bg-card",
          isError && "border-destructive/30",
        )}
      >
        <Icon className={cn("size-4.5 text-muted-foreground", isError && "text-destructive")} />
      </div>
      <h2 className="mt-4 text-[15px] font-medium">{title}</h2>
      {description && <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">{description}</p>}
      {children && <div className="mt-5 flex flex-col items-center gap-4">{children}</div>}
    </div>
  );
}
