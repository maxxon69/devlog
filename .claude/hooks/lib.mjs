// Shared helpers for the project's Claude Code hooks.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

/** Reads the hook event JSON that Claude Code sends on stdin. */
export async function readHookInput() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/** Marker meaning "this session edited TS code since the last green check". */
export function dirtyMarker(sessionId) {
  const dir = path.join(os.tmpdir(), "devlog-hooks");
  fs.mkdirSync(dir, { recursive: true });
  const safeId = String(sessionId ?? "unknown").replace(/[^\w-]/g, "_");
  return path.join(dir, `${safeId}.dirty`);
}

/** Keeps hook output short enough to be useful as agent feedback. */
export function tail(text, lines = 60) {
  return text.trim().split("\n").slice(-lines).join("\n");
}
