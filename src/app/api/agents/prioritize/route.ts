import type { NextRequest } from "next/server";

import type { PrioritizeResponse } from "@/features/agents";
import { runPrioritize } from "@/features/agents/server";
import { handle, json } from "@/lib/http";

/** Agent A: suggest where to start the day. Read-only. */
export async function POST(request: NextRequest) {
  return handle(async () => {
    const body = await request.json().catch(() => ({}));
    const { output, trace, tasks } = await runPrioritize(body);
    return json<PrioritizeResponse>({ result: output, trace, mock: trace.mock, tasks });
  });
}
