import { repoService } from "@/features/repo/server";
import { handle, json } from "@/lib/http";

/** Re-download the snapshot at the branch head. Existing briefs become stale. */
export async function POST() {
  return handle(async () => json({ repo: await repoService.resync() }));
}
