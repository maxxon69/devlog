"use client";

import { TaskBoard } from "@/features/tasks";

import { CodeScoutPanel } from "./code-scout-panel";
import { DecomposeTools } from "./decompose-tools";
import { TodayPanel } from "./today-panel";

/**
 * The task board with agent tools plugged into its slots. Lives in the agents
 * feature so the dependency stays one-way (agents → tasks).
 */
export function TaskBoardWithAgents() {
  return (
    <TaskBoard
      subtaskTools={(task) => (
        <div key={task.id} className="flex flex-col gap-3">
          <CodeScoutPanel task={task} />
          <DecomposeTools task={task} />
        </div>
      )}
      topPanel={({ openTask }) => <TodayPanel onOpenTask={openTask} />}
    />
  );
}
