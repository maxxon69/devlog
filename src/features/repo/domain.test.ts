import { describe, expect, it } from "vitest";

import {
  checkCitations,
  classifyPath,
  listDir,
  planSnapshot,
  readFile,
  REPO_LIMITS,
  repoOverview,
  type RepoSnapshot,
  RepoSession,
  searchCode,
  suggestPaths,
} from "./domain";
import { parseRepoUrl } from "./schemas";

function snapshot(files: Record<string, string>, skipped: Record<string, number> = {}): RepoSnapshot {
  const tree = [
    ...Object.entries(files).map(([path, c]) => ({ path, size: c.length, skipped: null })),
    ...Object.entries(skipped).map(([path, size]) => ({ path, size, skipped: classifyPath(path, size) })),
  ].sort((a, b) => a.path.localeCompare(b.path));
  return { owner: "acme", name: "reelcraft", branch: "main", sha: "a1b2c3d", tree, files: new Map(Object.entries(files)) };
}

const FFMPEG = [
  "export function buildRenderArgs() {",
  "  const filters = [",
  '    "scale=1920:1080:force_original_aspect_ratio=decrease",',
  '    "pad=1920:1080:(ow-iw)/2:(oh-ih)/2",',
  "  ];",
  "}",
].join("\n");

const snap = snapshot(
  {
    "README.md": "# reelcraft\nVertical 9:16 episodes.",
    "package.json": '{"name":"reelcraft"}',
    "src/render/ffmpeg.ts": FFMPEG,
    "src/render/subtitles.ts": "export function toSrt() {}\n",
    "src/jobs/queue.ts": "// TODO: retry transient failures\n",
  },
  { "package-lock.json": 50_000, "assets/logo.png": 2_000 },
);

describe("parseRepoUrl", () => {
  it.each([
    ["https://github.com/acme/reelcraft", { owner: "acme", name: "reelcraft" }],
    ["github.com/acme/reelcraft.git", { owner: "acme", name: "reelcraft" }],
    ["https://github.com/acme/reelcraft/tree/dev", { owner: "acme", name: "reelcraft", branch: "dev" }],
    ["acme/reelcraft", { owner: "acme", name: "reelcraft" }],
  ])("parses %s", (input, expected) => {
    expect(parseRepoUrl(input)).toEqual(expected);
  });

  it.each(["", "reelcraft", "https://gitlab.com/acme/reelcraft", "acme/reel craft"])("rejects %j", (input) => {
    expect(parseRepoUrl(input)).toBeNull();
  });
});

describe("classifyPath / planSnapshot", () => {
  it("skips ignored dirs, lock files, binaries and large files", () => {
    expect(classifyPath("node_modules/x/index.js", 10)).toBe("ignored_dir");
    expect(classifyPath("package-lock.json", 10)).toBe("lock_file");
    expect(classifyPath("assets/intro.mp4", 10)).toBe("binary");
    expect(classifyPath("src/big.ts", REPO_LIMITS.maxFileBytes + 1)).toBe("too_large");
    expect(classifyPath("src/render/ffmpeg.ts", 900)).toBeNull();
  });

  it("rejects a repo with too many text files before downloading", () => {
    const blobs = Array.from({ length: REPO_LIMITS.maxFiles + 1 }, (_, i) => ({ path: `src/f${i}.ts`, size: 10 }));
    const plan = planSnapshot(blobs);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.reason).toContain(`limit ${REPO_LIMITS.maxFiles}`);
  });

  it("does not count skipped files against the limits", () => {
    const plan = planSnapshot([
      { path: "src/a.ts", size: 10 },
      { path: "package-lock.json", size: REPO_LIMITS.maxTotalBytes * 2 },
    ]);
    expect(plan.ok).toBe(true);
  });
});

describe("repo operations", () => {
  it("overview returns README, package.json and top level, and marks them seen", () => {
    const session = new RepoSession(snap);
    const o = repoOverview(session);
    expect(o.repo).toBe("acme/reelcraft");
    expect(o.readme).toContain("9:16");
    expect(o.topLevel.map((e) => e.name)).toEqual(["assets", "src", "package-lock.json", "package.json", "README.md"]);
    expect(session.seenPaths.has("README.md")).toBe(true);
  });

  it("lists a directory with skipped markers and errors on files / missing dirs", () => {
    expect(listDir(snap, "src")).toMatchObject({ entries: [{ name: "jobs" }, { name: "render" }] });
    expect(listDir(snap, "")).toMatchObject({ entries: expect.arrayContaining([{ name: "package-lock.json", type: "file", size: 50_000, skipped: "lock_file" }]) });
    expect(listDir(snap, "src/render/ffmpeg.ts")).toMatchObject({ error: "is_file" });
    expect(listDir(snap, "src/providers/kling")).toMatchObject({ error: "not_found" });
  });

  it("searches case-insensitively, with prefix and regex", () => {
    const session = new RepoSession(snap);
    const res = searchCode(session, { query: "1920" });
    expect(res).toMatchObject({ matches: [{ path: "src/render/ffmpeg.ts", line: 3 }, { line: 4 }] });
    expect(session.seenPaths.has("src/render/ffmpeg.ts")).toBe(true);
    expect(searchCode(session, { query: "TODO", pathPrefix: "src/render" })).toMatchObject({ matches: [] });
    expect(searchCode(session, { query: "retry|backoff", regex: true })).toMatchObject({ matches: [{ path: "src/jobs/queue.ts" }] });
    expect(searchCode(session, { query: "(", regex: true })).toMatchObject({ error: "invalid_regex" });
  });

  it("reads a numbered line range and reports totalLines", () => {
    const res = readFile(new RepoSession(snap), { path: "src/render/ffmpeg.ts", startLine: 3, endLine: 4 });
    expect(res).toMatchObject({ startLine: 3, endLine: 4, totalLines: 6, truncated: false });
    expect("content" in res && res.content.split("\n")[0]).toMatch(/^3 {2}.*scale=1920:1080/);
  });

  it("explains missing, skipped and directory paths instead of failing", () => {
    const session = new RepoSession(snap);
    expect(readFile(session, { path: "src/providers/video/kling.ts" })).toMatchObject({ error: "not_found" });
    expect(readFile(session, { path: "src/render/ffmpg.ts" })).toMatchObject({
      suggestions: ["src/render/ffmpeg.ts", "src/render/subtitles.ts"],
    });
    expect(readFile(session, { path: "package-lock.json" })).toEqual({ error: "not_indexed", path: "package-lock.json", reason: "lock_file" });
    expect(readFile(session, { path: "src/render" })).toMatchObject({ error: "is_directory" });
    expect(readFile(session, { path: "src/render/ffmpeg.ts", startLine: 50 })).toMatchObject({ error: "invalid_range" });
  });

  it("stops returning content when the run budget is used up", () => {
    const session = new RepoSession(snap, 50);
    expect(readFile(session, { path: "src/render/ffmpeg.ts" })).toHaveProperty("content");
    expect(readFile(session, { path: "src/render/subtitles.ts" })).toMatchObject({ error: "budget_exhausted" });
    expect(searchCode(session, { query: "TODO" })).toMatchObject({ error: "budget_exhausted" });
  });

  it("suggests close paths by basename", () => {
    expect(suggestPaths(snap, "lib/queue.js")).toEqual(["src/jobs/queue.ts"]);
    expect(suggestPaths(snap, "kling.ts")).toEqual([]);
  });
});

describe("checkCitations", () => {
  it("accepts files the run has seen with valid ranges", () => {
    const session = new RepoSession(snap);
    readFile(session, { path: "src/render/ffmpeg.ts" });
    expect(checkCitations(session, [{ path: "src/render/ffmpeg.ts", startLine: 3, endLine: 4 }])).toEqual([]);
  });

  it("rejects invented paths, unseen files and bad ranges", () => {
    const session = new RepoSession(snap);
    readFile(session, { path: "src/render/ffmpeg.ts" });
    const issues = checkCitations(session, [
      { path: "src/providers/video/kling.ts" },
      { path: "src/jobs/queue.ts" },
      { path: "src/render/ffmpeg.ts", startLine: 5, endLine: 40 },
    ]);
    expect(issues).toHaveLength(3);
    expect(issues[0]).toContain("does not exist");
    expect(issues[1]).toContain("never read");
    expect(issues[2]).toContain("out of range");
  });
});

describe("safety guards", () => {
  it("rejects '.' and '..' as owner or repo name", () => {
    expect(parseRepoUrl("../reelcraft")).toBeNull();
    expect(parseRepoUrl("https://github.com/acme/..")).toBeNull();
    expect(parseRepoUrl("acme/.")).toBeNull();
  });

  it("rejects catastrophic or long regexes before running them", () => {
    const session = new RepoSession(snap);
    expect(searchCode(session, { query: "(a+)+$", regex: true })).toMatchObject({ error: "invalid_regex" });
    expect(searchCode(session, { query: "(\\w*)*x", regex: true })).toMatchObject({ error: "invalid_regex" });
    expect(searchCode(session, { query: "a".repeat(101), regex: true })).toMatchObject({ error: "invalid_regex" });
    expect(searchCode(session, { query: "retry|backoff", regex: true })).toHaveProperty("matches");
  });
});
