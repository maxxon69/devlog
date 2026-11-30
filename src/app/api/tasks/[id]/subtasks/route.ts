import type { NextRequest } from "next/server";

import { tasksService } from "@/features/tasks/server";
import { handle, json } from "@/lib/http";

type Ctx = RouteContext<"/api/tasks/[id]/subtasks">;

/** Create several subtasks at once (after the user confirms an agent proposal). */
export async function POST(request: NextRequest, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    return json({ subtasks: tasksService.createSubtasks(id, await request.json()) }, 201);
  });
}
