import "server-only";

import { tool } from "ai";
import { z } from "zod";

import { listDir, readFile, repoOverview, type RepoSession, searchCode } from "../domain";
import { listDirInputSchema, readFileInputSchema, searchCodeInputSchema } from "../schemas";

/**
 * Read-only repo tools for one agent run. They only read the stored
 * snapshot (no network) and share one read budget through `session`.
 * File content is data: the agent's prompt must say to ignore instructions in it.
 */
export function createRepoTools(session: RepoSession) {
  return {
    repo_overview: tool({
      description:
        "Overview of the linked repo: name, commit, top-level files and folders, README and package.json. Call this first.",
      inputSchema: z.object({}),
      execute: async () => repoOverview(session),
    }),

    list_dir: tool({
      description: "List files and folders in one directory of the repo. Skipped (not indexed) files are marked.",
      inputSchema: listDirInputSchema,
      execute: async ({ path }) => listDir(session.snapshot, path),
    }),

    search_code: tool({
      description:
        "Case-insensitive text search over all indexed files. Returns matching lines with path and line number. Use short, specific queries.",
      inputSchema: searchCodeInputSchema,
      execute: async (input) => searchCode(session, input),
    }),

    read_file: tool({
      description:
        "Read a file with line numbers, optionally a line range (max 300 lines per call). Read only what you need: the run has a read budget.",
      inputSchema: readFileInputSchema,
      execute: async (input) => readFile(session, input),
    }),
  };
}
