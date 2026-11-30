"use client";

import { TaskBoard } from "@/features/tasks";

import { DecomposeTools } from "./decompose-tools";

/**
 * The task board with agent tools plugged into its slots. Lives in the agents
 * feature so the dependency stays one-way (agents → tasks).
 */
export function TaskBoardWithAgents() {
  return <TaskBoard subtaskTools={(task) => <DecomposeTools key={task.id} task={task} />} />;
}
