/**
 * Linked repo schemas and DTOs (client-safe).
 */
import { z } from "zod";

/** Public demo repo with planted cases for Code Scout (matches the seeded tasks). */
export const DEMO_REPO_URL = "https://github.com/maxxon69/reelcraft";

const SEGMENT = /^[A-Za-z0-9_.-]{1,100}$/;

/** `https://github.com/owner/repo`, `github.com/owner/repo(.git)(/tree/branch)` or `owner/repo`. */
export function parseRepoUrl(input: string): { owner: string; name: string; branch?: string } | null {
  const trimmed = input.trim().replace(/\/+$/, "");
  const match =
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s]+?)(?:\.git)?(?:\/tree\/([^\s]+))?$/i.exec(trimmed) ??
    /^([^/\s]+)\/([^/\s]+)$/.exec(trimmed);
  if (!match) return null;
  const [, owner, name, branch] = match;
  // "." / ".." would turn /repos/{owner}/{name} into another api.github.com path.
  const valid = (s: string) => SEGMENT.test(s) && s !== "." && s !== "..";
  if (!valid(owner) || !valid(name)) return null;
  return branch ? { owner, name, branch } : { owner, name };
}

export const connectRepoSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Paste a GitHub repository URL")
    .refine((v) => parseRepoUrl(v) !== null, "Use https://github.com/owner/repo or owner/repo"),
  branch: z
    .string()
    .trim()
    .max(200)
    .regex(/^[^\s~^:?*[\\]+$/, "Not a valid branch name")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});
export type ConnectRepoInput = z.infer<typeof connectRepoSchema>;

/** Linked repo as sent to the client. */
export type LinkedRepoDto = {
  owner: string;
  name: string;
  branch: string;
  sha: string;
  fileCount: number;
  indexedFileCount: number;
  totalBytes: number;
  syncedAt: string;
};

// ---------------------------------------------------------------------------
// Tool inputs (validated by the AI SDK before execute)
// ---------------------------------------------------------------------------

const repoPath = z
  .string()
  .trim()
  .max(500)
  .transform((p) => p.replace(/^\.?\/+/, "").replace(/\/+$/, ""))
  .describe("Path relative to the repo root, e.g. 'src/render/ffmpeg.ts'. Use '' for the root.");

export const listDirInputSchema = z.object({ path: repoPath });

export const searchCodeInputSchema = z.object({
  query: z.string().min(2).max(200).describe("Text to find (case-insensitive), e.g. 'retry' or '1920'. Regex max 100 chars."),
  pathPrefix: repoPath.optional().describe("Only search under this folder, e.g. 'src/render'"),
  regex: z.boolean().optional().describe("Treat query as a JavaScript regular expression"),
});

export const readFileInputSchema = z.object({
  path: repoPath,
  startLine: z.number().int().min(1).optional().describe("First line to return (1-based). Default 1."),
  endLine: z.number().int().min(1).optional().describe("Last line to return (inclusive)."),
});
