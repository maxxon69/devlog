import { connection, type NextRequest } from "next/server";

import { codeScoutRequestSchema } from "@/features/agents";
import { runCodeScout } from "@/features/agents/server";
import { repoService } from "@/features/repo/server";
import { handle, json } from "@/lib/http";

/** Saved code brief for a task (`?taskId=`), or null. */
export async function GET(request: NextRequest) {
  await connection();
  return handle(() => {
    const { taskId } = codeScoutRequestSchema.parse({ taskId: Number(request.nextUrl.searchParams.get("taskId")) });
    return json({ brief: repoService.getBrief(taskId) });
  });
}

/** Agent D: explore the linked repo for a task and save the brief. Read-only for the repo and tasks. */
export async function POST(request: NextRequest) {
  return handle(async () => json({ brief: await runCodeScout(await request.json()) }));
}
