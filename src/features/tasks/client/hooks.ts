"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import type { TaskStatus } from "../domain";
import type {
  CreateSubtasksInput,
  CreateTaskInput,
  ListTasksQuery,
  TaskListItem,
  UpdateTask,
} from "../schemas";
import { tasksApi } from "./api-client";
import { taskKeys } from "./query-keys";

export function useTasks(filters: Partial<ListTasksQuery>) {
  return useQuery({
    queryKey: taskKeys.list(filters),
    queryFn: () => tasksApi.list(filters),
    // Keep the old list on screen while a new filter/sort loads (no skeleton flash).
    placeholderData: keepPreviousData,
  });
}

export function useTask(id: number | null) {
  return useQuery({
    queryKey: taskKeys.detail(id ?? 0),
    queryFn: () => tasksApi.get(id!),
    enabled: id !== null,
  });
}

function useInvalidateTasks() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: taskKeys.all });
}

export function useCreateTask() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: (input: CreateTaskInput) => tasksApi.create(input),
    onSuccess: invalidate,
  });
}

/** Creates several subtasks at once (confirmed agent decomposition). */
export function useCreateSubtasks() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: ({ parentId, input }: { parentId: number; input: CreateSubtasksInput }) =>
      tasksApi.createSubtasks(parentId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateTask() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: UpdateTask }) => tasksApi.update(id, patch),
    onSuccess: invalidate,
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => tasksApi.remove(id),
    onSuccess: (_result, id) => {
      // Don't refetch the deleted task itself (it would 404 while the Sheet closes).
      const deletedKey = taskKeys.detail(id);
      return queryClient.invalidateQueries({
        queryKey: taskKeys.all,
        predicate: (q) => JSON.stringify(q.queryKey) !== JSON.stringify(deletedKey),
      });
    },
  });
}

/** Quick status change from the list: optimistic, rolled back on error. */
export function useUpdateTaskStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: TaskStatus }) =>
      tasksApi.update(id, { status }),

    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.lists() });
      const snapshots = queryClient.getQueriesData<TaskListItem[]>({ queryKey: taskKeys.lists() });
      queryClient.setQueriesData<TaskListItem[]>({ queryKey: taskKeys.lists() }, (list) =>
        list?.map((task) => (task.id === id ? { ...task, status } : task)),
      );
      return { snapshots };
    },

    onError: (error, _vars, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data));
      toast.error(`Could not change status: ${error.message}`);
    },

    onSettled: () => queryClient.invalidateQueries({ queryKey: taskKeys.all }),
  });
}

/** Loads the demo tasks. Every query is refetched: briefs and agent panels depend on the task list. */
export function useLoadDemo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: tasksApi.loadDemo,
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
