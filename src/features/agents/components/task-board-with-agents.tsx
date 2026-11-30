"use client";

import { TaskBoard } from "@/features/tasks";

import { DecomposeTools } from "./decompose-tools";
import { TodayPanel } from "./today-panel";

/**
 * The task board with agent tools plugged into its slots. Lives in the agents
 * feature so the dependency stays one-way (agents → tasks).
 */
export function TaskBoardWithAgents() {
  return (
    <TaskBoard
      subtaskTools={(task) => <DecomposeTools key={task.id} task={task} />}
      topPanel={({ openTask }) => <TodayPanel onOpenTask={openTask} />}
    />
  );
}
