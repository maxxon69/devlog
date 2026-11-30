import type { NextRequest } from "next/server";

import { tasksService } from "@/features/tasks/server";
import { handle, json } from "@/lib/http";

/** Load the demo tasks (`{ reset: true }` replaces all existing tasks). */
export async function POST(request: NextRequest) {
  return handle(async () => {
    const body = await request.json().catch(() => ({}));
    return json(tasksService.loadDemo(body));
  });
}
