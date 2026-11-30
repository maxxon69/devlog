/**
 * Agent D (Code Scout): Code brief schemas (pure, client-safe).
 * Kept apart from schemas.ts so Code Scout can evolve without touching other agents.
 */
import { z } from "zod";

import type { AgentTrace } from "./schemas";

export const CODE_SCOUT_MAX_STEPS = 12;
export const CODE_SCOUT_TIMEOUT_MS = 90_000;

export const CODE_BRIEF_VERDICTS = [
  "relevant_code_found",
  "already_implemented",
  "not_found",
  "needs_clarification",
] as const;
export type CodeBriefVerdict = (typeof CODE_BRIEF_VERDICTS)[number];

const codeBriefFileSchema = z.object({
  path: z.string().trim().min(1).max(500).describe("Exact path as returned by the tools"),
  startLine: z.number().int().min(1).nullable().describe("First relevant line, or null for the whole file"),
  endLine: z.number().int().min(1).nullable().describe("Last relevant line, or null"),
  role: z.enum(["change", "read", "test"]).describe("change = likely edited, read = context, test = where to test"),
  reason: z.string().trim().min(1).max(200).describe("One line: why this file matters for the task"),
});

/** What the model returns. All fields required (nullable instead of optional) for strict structured output. */
export const codeBriefOutputSchema = z.object({
  verdict: z.enum(CODE_BRIEF_VERDICTS),
  summary: z.string().trim().min(1).max(600).describe("2–4 sentences: where the task lives in the code and why"),
  files: z.array(codeBriefFileSchema).max(8),
  approach: z.array(z.string().trim().min(1).max(300)).max(6).describe("Ordered implementation steps"),
  risks: z.array(z.string().trim().min(1).max(300)).max(5),
  openQuestions: z.array(z.string().trim().min(1).max(300)).max(3),
});

export type CodeBriefFile = z.infer<typeof codeBriefFileSchema>;
export type CodeBrief = z.infer<typeof codeBriefOutputSchema> & {
  /** Set by the app, not the model: the agent ran out of steps and was forced to answer. */
  partial: boolean;
};

export const codeScoutRequestSchema = z.object({ taskId: z.number().int().positive() });

/** A saved brief as returned by the API. `trace` is an AgentTrace. */
export type StoredCodeBrief = {
  taskId: number;
  sha: string;
  brief: CodeBrief;
  trace: AgentTrace;
  createdAt: string;
  stale: boolean;
};

/** Domain checks on top of zod (citations are checked separately against the run's repo session). */
export function checkVerdict(brief: z.infer<typeof codeBriefOutputSchema>): string[] {
  const issues: string[] = [];
  if (brief.verdict !== "not_found" && brief.files.length === 0) {
    issues.push(`Verdict "${brief.verdict}" needs at least one cited file. Use "not_found" if nothing relevant exists.`);
  }
  if (brief.verdict === "needs_clarification" && brief.openQuestions.length === 0) {
    issues.push('Verdict "needs_clarification" needs at least one open question.');
  }
  for (const f of brief.files) {
    if (f.startLine !== null && f.endLine !== null && f.startLine > f.endLine) {
      issues.push(`"${f.path}": startLine must be ≤ endLine.`);
    }
  }
  return issues;
}
