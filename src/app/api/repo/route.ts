import type { NextRequest } from "next/server";
import { connection } from "next/server";

import { repoService } from "@/features/repo/server";
import { handle, json } from "@/lib/http";

/** The linked repo, or null. */
export async function GET() {
  await connection();
  return handle(() => json({ repo: repoService.get() }));
}

/** Link a public GitHub repo (replaces the current one) and download its snapshot. */
export async function PUT(request: NextRequest) {
  return handle(async () => json({ repo: await repoService.connect(await request.json()) }));
}

/** Unlink: deletes the snapshot and all code briefs. */
export async function DELETE() {
  return handle(() => {
    repoService.disconnect();
    return new Response(null, { status: 204 });
  });
}
