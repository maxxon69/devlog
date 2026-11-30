"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeftIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { RelativeTime } from "@/components/common/relative-time";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { DESCRIPTION_MAX, TASK_PRIORITIES, TITLE_MAX } from "../domain";
import {
  type TaskFormInput,
  type TaskFormValues,
  taskFormSchema,
  type TaskWithSubtasks,
  type UpdateTask,
} from "../schemas";
import { ApiError } from "../client/api-client";
import { useCreateTask, useDeleteTask, useTask, useUpdateTask } from "../client/hooks";
import { DeleteTaskDialog } from "./delete-task-dialog";
import { DiscardChangesDialog } from "./discard-changes-dialog";
import { StatusSelect } from "./status-select";
import { SubtaskSection, type SubtaskToolsSlot } from "./subtask-section";
import { PRIORITY_LABEL } from "./task-meta";

export type SheetTarget = { type: "create" } | { type: "task"; id: number };

type Props = {
  target: SheetTarget | null;
  onTargetChange: (target: SheetTarget | null) => void;
  subtaskTools?: SubtaskToolsSlot;
};

/** Create / details Sheet. Navigation away from a dirty form asks for confirmation. */
export function TaskSheet({ target, onTargetChange, subtaskTools }: Props) {
  const dirtyRef = useRef(false);
  const [pendingNav, setPendingNav] = useState<{ next: SheetTarget | null } | null>(null);

  function navigate(next: SheetTarget | null) {
    if (dirtyRef.current) setPendingNav({ next });
    else onTargetChange(next);
  }

  function forceNavigate(next: SheetTarget | null) {
    dirtyRef.current = false;
    setPendingNav(null);
    onTargetChange(next);
  }

  const onDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  return (
    <>
      <Sheet open={target !== null} onOpenChange={(open) => !open && navigate(null)}>
        <SheetContent className="w-full gap-0 bg-card data-[side=right]:sm:max-w-xl">
          {target?.type === "create" && (
            <CreateTaskPanel onDirtyChange={onDirtyChange} onCreated={(id) => forceNavigate({ type: "task", id })} />
          )}
          {target?.type === "task" && (
            <TaskDetailsPanel
              key={target.id}
              id={target.id}
              onDirtyChange={onDirtyChange}
              onNavigate={navigate}
              onDeleted={forceNavigate}
              subtaskTools={subtaskTools}
            />
          )}
        </SheetContent>
      </Sheet>

      <DiscardChangesDialog
        open={pendingNav !== null}
        onKeepEditing={() => setPendingNav(null)}
        onDiscard={() => pendingNav && forceNavigate(pendingNav.next)}
      />
    </>
  );
}

// ---------------------------------------------------------------------------

function CreateTaskPanel({
  onDirtyChange,
  onCreated,
}: {
  onDirtyChange: (dirty: boolean) => void;
  onCreated: (id: number) => void;
}) {
  const createTask = useCreateTask();

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>New task</SheetTitle>
        <SheetDescription>Describe what needs to be done.</SheetDescription>
      </SheetHeader>
      <TaskForm
        isSubtask={false}
        defaultValues={{ title: "", description: "", status: "todo", priority: "medium" }}
        onDirtyChange={onDirtyChange}
        submitLabel="Create task"
        onSubmit={async (values) => {
          const task = await createTask.mutateAsync(values);
          toast.success("Task created");
          onCreated(task.id);
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------------------

function TaskDetailsPanel({
  id,
  onDirtyChange,
  onNavigate,
  onDeleted,
  subtaskTools,
}: {
  id: number;
  onDirtyChange: (dirty: boolean) => void;
  onNavigate: (target: SheetTarget | null) => void;
  onDeleted: (target: SheetTarget | null) => void;
  subtaskTools?: SubtaskToolsSlot;
}) {
  const { data: task, isPending, error } = useTask(id);
  const { data: parent } = useTask(task?.parentId ?? null);
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (isPending) return <DetailsSkeleton />;

  if (error || !task) {
    return (
      <>
        <SheetHeader>
          <SheetTitle>Task not available</SheetTitle>
          <SheetDescription>{error?.message ?? "It may have been deleted."}</SheetDescription>
        </SheetHeader>
        <SheetFooter>
          <Button variant="outline" onClick={() => onNavigate(null)}>
            Close
          </Button>
        </SheetFooter>
      </>
    );
  }

  const isSubtask = task.parentId !== null;
  const backTarget: SheetTarget | null = isSubtask ? { type: "task", id: task.parentId! } : null;

  return (
    <>
      <SheetHeader className="border-b pr-12">
        {isSubtask && (
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2 w-fit text-muted-foreground"
            onClick={() => onNavigate(backTarget)}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            <span className="max-w-64 truncate">Back to {parent?.title ?? "parent task"}</span>
          </Button>
        )}
        <SheetTitle className="sr-only">{task.title}</SheetTitle>
        <SheetDescription className="font-mono text-xs text-subtle-foreground">
          {isSubtask ? "Subtask" : "Task"} #{task.id} · <TaskTimestamps task={task} />
        </SheetDescription>
      </SheetHeader>

      <TaskForm
        isSubtask={isSubtask}
        values={{
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
        }}
        onDirtyChange={onDirtyChange}
        submitLabel="Save"
        onSubmit={async (_values, patch) => {
          await updateTask.mutateAsync({ id: task.id, patch });
          toast.success("Saved");
        }}
        extra={
          !isSubtask && (
            <SubtaskSection
              parentId={task.id}
              subtasks={task.subtasks}
              onOpenSubtask={(subId) => onNavigate({ type: "task", id: subId })}
              tools={subtaskTools?.(task)}
            />
          )
        }
        footerStart={
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConfirmDelete(true)}
            disabled={deleteTask.isPending}
          >
            <Trash2Icon data-icon="inline-start" />
            Delete
          </Button>
        }
      />

      <DeleteTaskDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        taskTitle={task.title}
        subtaskCount={task.subtasks.length}
        onConfirm={() =>
          deleteTask.mutate(task.id, {
            onSuccess: () => {
              toast.success(isSubtask ? "Subtask deleted" : "Task deleted");
              onDeleted(backTarget);
            },
            onError: (err) => toast.error(`Could not delete: ${err.message}`),
          })
        }
      />
    </>
  );
}

function TaskTimestamps({ task }: { task: TaskWithSubtasks }) {
  return (
    <>
      <RelativeTime date={task.createdAt} prefix="created" />
      {task.updatedAt !== task.createdAt && (
        <>
          {" · "}
          <RelativeTime date={task.updatedAt} prefix="updated" />
        </>
      )}
      {task.completedAt && (
        <>
          {" · "}
          <RelativeTime date={task.completedAt} prefix="completed" />
        </>
      )}
    </>
  );
}

function DetailsSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-4" aria-label="Loading task" role="status">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="h-8 w-4/5" />
      <div className="flex gap-2">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-32" />
      </div>
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Inputs look like plain text until hovered or focused. */
const ghostInput =
  "border-transparent bg-transparent shadow-none hover:border-input focus-visible:border-ring dark:bg-transparent dark:hover:bg-input/30";

const FORM_FIELDS = ["title", "description", "status", "priority"] as const;

type TaskFormProps = {
  isSubtask: boolean;
  /** For create: initial values. */
  defaultValues?: TaskFormInput;
  /** For edit: server values; the form follows them while the user has no unsaved edits. */
  values?: TaskFormInput;
  submitLabel: string;
  onSubmit: (values: TaskFormValues, patch: UpdateTask) => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
  extra?: React.ReactNode;
  footerStart?: React.ReactNode;
};

function TaskForm({
  isSubtask,
  defaultValues,
  values,
  submitLabel,
  onSubmit,
  onDirtyChange,
  extra,
  footerStart,
}: TaskFormProps) {
  const schema = useMemo(() => taskFormSchema({ isSubtask }), [isSubtask]);
  const form = useForm<TaskFormInput, unknown, TaskFormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultValues ?? values,
    values,
    resetOptions: { keepDirtyValues: true },
  });
  const { isDirty, isSubmitting, dirtyFields, errors } = form.formState;

  useEffect(() => {
    onDirtyChange(isDirty);
    return () => onDirtyChange(false);
  }, [isDirty, onDirtyChange]);

  const submit = form.handleSubmit(async (parsed) => {
    // Send only what changed (PATCH semantics); create ignores the patch.
    const patch: UpdateTask = {};
    for (const key of FORM_FIELDS) if (dirtyFields[key]) Object.assign(patch, { [key]: parsed[key] });

    try {
      await onSubmit(parsed, patch);
      form.reset(parsed);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        for (const key of FORM_FIELDS) {
          const message = err.fieldErrors[key]?.[0];
          if (message) form.setError(key, { message });
        }
      }
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  });

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <Field data-invalid={!!errors.title}>
          <FieldLabel htmlFor="task-title" className="sr-only">
            Title
          </FieldLabel>
          <Input
            id="task-title"
            placeholder="Task title"
            maxLength={TITLE_MAX}
            autoFocus={!values}
            aria-invalid={!!errors.title}
            className={cn(ghostInput, "-mx-2.5 h-auto px-2.5 py-1.5 text-lg font-semibold md:text-lg")}
            {...form.register("title")}
          />
          <FieldError errors={[errors.title]} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel>Status</FieldLabel>
            <Controller
              control={form.control}
              name="status"
              render={({ field }) => (
                <StatusSelect value={field.value} onChange={field.onChange} className="w-full" />
              )}
            />
          </Field>
          <Field>
            <FieldLabel>Priority</FieldLabel>
            <Controller
              control={form.control}
              name="priority"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger aria-label="Priority" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {PRIORITY_LABEL[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
        </div>

        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="task-description">
            Description{isSubtask && <span className="font-normal text-muted-foreground"> (optional)</span>}
          </FieldLabel>
          <Textarea
            id="task-description"
            placeholder={isSubtask ? "Add details (optional)" : "What needs to be done, and why?"}
            maxLength={DESCRIPTION_MAX}
            rows={6}
            aria-invalid={!!errors.description}
            className={cn(ghostInput, "-mx-2.5 min-h-32 px-2.5")}
            {...form.register("description")}
          />
          <FieldError errors={[errors.description]} />
        </Field>

        {extra && (
          <>
            <Separator />
            {extra}
          </>
        )}
      </div>

      <SheetFooter className="flex-row items-center border-t">
        {footerStart}
        <div className="ml-auto flex items-center gap-2">
          {isDirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
          <Button type="submit" disabled={!isDirty || isSubmitting}>
            {isSubmitting && <Loader2Icon data-icon="inline-start" className="animate-spin" />}
            {submitLabel}
          </Button>
        </div>
      </SheetFooter>
    </form>
  );
}
