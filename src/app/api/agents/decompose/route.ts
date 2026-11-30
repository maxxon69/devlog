import type { NextRequest } from "next/server";

import type { DecomposeResponse } from "@/features/agents";
import { runDecompose } from "@/features/agents/server";
import { handle, json } from "@/lib/http";

/** Agent B: propose subtasks for a task, or ask clarifying questions first. Never writes data. */
export async function POST(request: NextRequest) {
  return handle(async () => {
    const { output, trace } = await runDecompose(await request.json());
    return json<DecomposeResponse>({ result: output, trace, mock: trace.mock });
  });
}
