import "server-only";

import type { CodeBriefFile } from "../../code-brief";
import type { CodeScoutInput } from "./agent";

/**
 * Deterministic briefs for the seeded reelcraft tasks (by keywords in the
 * title). Line numbers are looked up in the real snapshot, and cited files are
 * marked as seen, so the result passes the same validation as a real run.
 * Anything else, or another repo, gets "not_found".
 */
export function mockCodeScout({ task, session }: CodeScoutInput): unknown {
  const text = `${task.title} ${task.description}`.toLowerCase();
  const cite = (path: string, needle: string, role: CodeBriefFile["role"], reason: string): CodeBriefFile | null => {
    const content = session.snapshot.files.get(path);
    if (content === undefined) return null;
    const idx = content.split("\n").findIndex((l) => l.includes(needle));
    if (idx < 0) return null;
    session.seenPaths.add(path);
    return { path, startLine: idx + 1, endLine: idx + 1, role, reason };
  };
  const files = (...items: (CodeBriefFile | null)[]) => items.filter((f): f is CodeBriefFile => f !== null);
  const base = { approach: [] as string[], risks: [] as string[], openQuestions: [] as string[] };

  if (/16:9|9:16|aspect|landscape|vertical/.test(text)) {
    const found = files(
      cite("src/render/ffmpeg.ts", "scale=1920:1080", "change", "Scale/pad hard-coded to 1920×1080 (landscape)"),
      cite("src/config.ts", "aspect:", "read", "output.aspect is \"9:16\" but nothing reads it"),
      cite("src/providers/video/mock.ts", "1280x720", "change", "Placeholder clips are generated landscape"),
      cite("src/providers/video/runway.ts", "ratio:", "change", "Runway requests a 1280:720 ratio"),
    );
    if (found.length) {
      return {
        ...base,
        verdict: "relevant_code_found",
        summary: "The final render scales and pads every episode to 1920×1080 and ignores config.output.aspect, so output is always landscape. Video providers also request landscape clips.",
        files: found,
        approach: ["Map config.output.aspect to width/height (9:16 → 1080×1920)", "Use it in buildRenderArgs scale/pad", "Request vertical clips from providers"],
        risks: ["Existing landscape clips will be letterboxed until providers are fixed"],
      };
    }
  }
  if (/retry|tts/.test(text)) {
    const found = files(
      cite("src/jobs/queue.ts", "TODO: retry", "change", "Failed jobs reject immediately; TODO for retry"),
      cite("src/tts/provider.ts", "throw new Error", "read", "TTS throws on 429/5xx without status info"),
    );
    if (found.length) {
      return {
        ...base,
        verdict: "relevant_code_found",
        summary: "Jobs run in an in-memory queue that rejects on the first failure, which fails the whole episode. TTS throws a plain Error, so transient errors can't be told apart.",
        files: found,
        approach: ["Throw a typed error with the HTTP status from synthesizeLine", "Retry 429/5xx in queue.ts with exponential backoff (max 3)"],
        risks: ["Retrying non-idempotent video jobs may double provider costs"],
      };
    }
  }
  if (/subtitle/.test(text)) {
    const found = files(
      cite("src/render/subtitles.ts", "export function toSrt", "read", "SRT cues are built from voice-over timing"),
      cite("src/render/ffmpeg.ts", "subtitles=", "read", "Subtitles are burned in with the ffmpeg subtitles filter"),
      cite("src/render/compose.ts", "subtitlesPath", "read", "renderEpisode always passes the SRT to the render"),
    );
    if (found.length) {
      return {
        ...base,
        verdict: "already_implemented",
        summary: "Burned-in subtitles already exist: renderEpisode writes an SRT from the voice-over timing and buildRenderArgs burns it in.",
        files: found,
        openQuestions: ["Is something wrong with the current subtitles (style, timing), or can this task be closed?"],
      };
    }
  }
  if (/kling/.test(text)) {
    const found = files(cite("src/providers/video/index.ts", "const providers", "read", "Registry of video providers: only runway and mock"));
    return {
      ...base,
      verdict: "not_found",
      summary: "There is no Kling provider in the repo. Video providers are registered in src/providers/video/index.ts (runway, mock); a new one would implement VideoProvider there.",
      files: found,
      openQuestions: ["Should Kling replace Runway or be added as another provider?"],
    };
  }
  if (/quality|improve/.test(text)) {
    const found = files(cite("src/prompts/episode.ts", "export function buildEpisodePrompt", "read", "Episode prompt gets only the logline; characters are re-invented each time"));
    if (found.length) {
      return {
        ...base,
        verdict: "needs_clarification",
        summary: "\"Quality\" could mean several things in this pipeline. The episode prompt has no character bible or series memory, and shots are generated per scene without style guidance.",
        files: found,
        openQuestions: ["Character consistency across episodes, pacing, or visual quality?", "Is there a metric or examples of bad episodes?"],
      };
    }
  }
  return { ...base, verdict: "not_found", summary: "Mock mode: no prepared brief for this task.", files: [] };
}
