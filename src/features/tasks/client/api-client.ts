import type {
  CreateSubtasksInput,
  CreateTaskInput,
  ListTasksQuery,
  LoadDemoInput,
  Task,
  TaskListItem,
  TaskWithSubtasks,
  UpdateTask,
} from "../schemas";

/** Error thrown for non-2xx responses; mirrors the API error body. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? `Request failed (${res.status})`, body?.fieldErrors);
  }
  return body as T;
}

export const tasksApi = {
  loadDemo(input: LoadDemoInput) {
    return request<{ inserted: number; replaced: number }>("/api/demo-data", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  list(query: Partial<ListTasksQuery>) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
    const qs = params.toString();
    return request<TaskListItem[]>(`/api/tasks${qs ? `?${qs}` : ""}`);
  },
  get(id: number) {
    return request<TaskWithSubtasks>(`/api/tasks/${id}`);
  },
  create(input: CreateTaskInput) {
    return request<Task>("/api/tasks", { method: "POST", body: JSON.stringify(input) });
  },
  createSubtasks(parentId: number, input: CreateSubtasksInput) {
    return request<{ subtasks: Task[] }>(`/api/tasks/${parentId}/subtasks`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  update(id: number, patch: UpdateTask) {
    return request<Task>(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
  },
  remove(id: number) {
    return request<{ deletedSubtasks: number }>(`/api/tasks/${id}`, { method: "DELETE" });
  },
};
