/**
 * Pure Linked repo rules: which files get indexed, snapshot limits, and the
 * read-only operations the repo tools expose. No DB, no network.
 */

// ---------------------------------------------------------------------------
// Limits (see docs/CODE_SCOUT_SPEC.md)
// ---------------------------------------------------------------------------

export const REPO_LIMITS = {
  /** Max indexed (text) files in a snapshot. */
  maxFiles: 300,
  /** Max total bytes of indexed content. */
  maxTotalBytes: 2 * 1024 * 1024,
  /** Files above this size are kept in the tree but not indexed. */
  maxFileBytes: 100 * 1024,
} as const;

export const TOOL_LIMITS = {
  readmeBytes: 8 * 1024,
  listDirEntries: 200,
  searchMatches: 30,
  searchPreviewChars: 200,
  /** Regex search: max pattern length, and lines longer than this are skipped (limits backtracking cost). */
  regexMaxLength: 100,
  regexMaxLineChars: 1000,
  readFileLines: 300,
  /** Content returned to the model across all tool calls in one run. */
  runBudgetBytes: 60 * 1024,
} as const;

// ---------------------------------------------------------------------------
// Snapshot model
// ---------------------------------------------------------------------------

export type SkipReason = "ignored_dir" | "lock_file" | "binary" | "too_large";

export type TreeEntry = {
  path: string;
  size: number;
  /** null = indexed (content available). */
  skipped: SkipReason | null;
};

export type SnapshotFile = { path: string; content: string };

export type RepoSnapshot = {
  owner: string;
  name: string;
  branch: string;
  sha: string;
  tree: TreeEntry[];
  files: Map<string, string>;
};

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "out",
  ".next",
  "coverage",
  "vendor",
  "__pycache__",
  ".venv",
]);

const LOCK_FILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
  "Cargo.lock",
  "poetry.lock",
  "Gemfile.lock",
  "composer.lock",
  "go.sum",
]);

const BINARY_EXT = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "ico", "bmp", "svgz", "avif",
  "mp4", "mov", "webm", "mkv", "avi", "mp3", "wav", "m4a", "ogg", "flac",
  "woff", "woff2", "ttf", "otf", "eot",
  "zip", "gz", "tgz", "tar", "rar", "7z",
  "pdf", "exe", "dll", "so", "dylib", "wasm", "bin", "class", "jar",
  "sqlite", "db",
]);

/** Why a tree entry is not indexed, or null when its content should be fetched. */
export function classifyPath(path: string, size: number): SkipReason | null {
  const parts = path.split("/");
  if (parts.slice(0, -1).some((dir) => IGNORED_DIRS.has(dir))) return "ignored_dir";
  const base = parts[parts.length - 1];
  if (LOCK_FILES.has(base)) return "lock_file";
  const ext = base.includes(".") ? base.slice(base.lastIndexOf(".") + 1).toLowerCase() : "";
  if (BINARY_EXT.has(ext)) return "binary";
  if (size > REPO_LIMITS.maxFileBytes) return "too_large";
  return null;
}

/** Content that looks binary after download (NUL byte in the first 8 KB). */
export function looksBinary(content: string): boolean {
  return content.slice(0, 8192).includes("\u0000");
}

/** Classifies a raw GitHub tree and checks the snapshot limits before any file is downloaded. */
export function planSnapshot(
  blobs: { path: string; size: number }[],
): { ok: true; tree: TreeEntry[] } | { ok: false; reason: string } {
  const tree = blobs
    .map((b) => ({ path: b.path, size: b.size, skipped: classifyPath(b.path, b.size) }))
    .sort((a, b) => a.path.localeCompare(b.path));
  const indexed = tree.filter((e) => e.skipped === null);
  const totalBytes = indexed.reduce((sum, e) => sum + e.size, 0);

  if (indexed.length > REPO_LIMITS.maxFiles) {
    return {
      ok: false,
      reason: `Repo too large for Linked repo: ${indexed.length} text files, limit ${REPO_LIMITS.maxFiles}`,
    };
  }
  if (totalBytes > REPO_LIMITS.maxTotalBytes) {
    return {
      ok: false,
      reason: `Repo too large for Linked repo: ${formatBytes(totalBytes)} of text, limit ${formatBytes(REPO_LIMITS.maxTotalBytes)}`,
    };
  }
  return { ok: true, tree };
}

function formatBytes(n: number): string {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`;
}

// ---------------------------------------------------------------------------
// Read budget and access log (shared by all tools in one agent run)
// ---------------------------------------------------------------------------

/**
 * Tracks how much content the tools have returned in one run, and which files
 * the model has seen. The seen set is used to reject briefs that cite files
 * the agent never opened or matched.
 */
export class RepoSession {
  private used = 0;
  readonly seenPaths = new Set<string>();

  constructor(
    readonly snapshot: RepoSnapshot,
    readonly budgetBytes: number = TOOL_LIMITS.runBudgetBytes,
  ) {}

  get remainingBytes(): number {
    return Math.max(0, this.budgetBytes - this.used);
  }

  /** Charges `bytes` to the budget; false when the budget is already exhausted. */
  charge(bytes: number): boolean {
    if (this.used >= this.budgetBytes) return false;
    this.used += bytes;
    return true;
  }
}

export type ToolError =
  | { error: "not_found"; path: string; suggestions: string[] }
  | { error: "not_indexed"; path: string; reason: SkipReason }
  | { error: "is_directory"; path: string }
  | { error: "is_file"; path: string; hint: string }
  | { error: "invalid_regex"; message: string }
  | { error: "invalid_range"; message: string }
  | { error: "budget_exhausted"; message: string };

const BUDGET_EXHAUSTED: ToolError = {
  error: "budget_exhausted",
  message: "Read budget for this run is used up. Give your final answer with what you have.",
};

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------

export function repoOverview(session: RepoSession) {
  const { snapshot } = session;
  const readmePath = snapshot.tree.find((e) => /^readme(\.md|\.txt)?$/i.test(e.path) && e.skipped === null)?.path;
  const readme = readmePath ? snapshot.files.get(readmePath) ?? "" : "";
  const pkg = snapshot.files.get("package.json") ?? null;
  const topLevel = listDir(snapshot, "");

  const result = {
    repo: `${snapshot.owner}/${snapshot.name}`,
    branch: snapshot.branch,
    sha: snapshot.sha,
    fileCount: snapshot.tree.length,
    topLevel: "error" in topLevel ? [] : topLevel.entries,
    readme: readme.slice(0, TOOL_LIMITS.readmeBytes),
    readmeTruncated: readme.length > TOOL_LIMITS.readmeBytes,
    packageJson: pkg && pkg.length <= TOOL_LIMITS.readmeBytes ? pkg : null,
  };
  if (readmePath) session.seenPaths.add(readmePath);
  if (result.packageJson) session.seenPaths.add("package.json");
  session.charge(result.readme.length + (result.packageJson?.length ?? 0));
  return result;
}

export type DirEntry = { name: string; type: "dir" | "file"; size?: number; skipped?: SkipReason };

export function listDir(
  snapshot: RepoSnapshot,
  path: string,
): { path: string; entries: DirEntry[]; truncated: boolean } | ToolError {
  const prefix = path ? `${path}/` : "";
  if (path && snapshot.tree.some((e) => e.path === path)) {
    return { error: "is_file", path, hint: "Use read_file for files" };
  }

  const dirs = new Set<string>();
  const files: DirEntry[] = [];
  for (const entry of snapshot.tree) {
    if (!entry.path.startsWith(prefix)) continue;
    const rest = entry.path.slice(prefix.length);
    const slash = rest.indexOf("/");
    if (slash >= 0) dirs.add(rest.slice(0, slash));
    else files.push({ name: rest, type: "file", size: entry.size, ...(entry.skipped ? { skipped: entry.skipped } : {}) });
  }
  if (path && dirs.size === 0 && files.length === 0) {
    return { error: "not_found", path, suggestions: suggestPaths(snapshot, path) };
  }

  const entries = [...[...dirs].sort().map((name): DirEntry => ({ name, type: "dir" })), ...files];
  return {
    path,
    entries: entries.slice(0, TOOL_LIMITS.listDirEntries),
    truncated: entries.length > TOOL_LIMITS.listDirEntries,
  };
}

export type SearchMatch = { path: string; line: number; preview: string };

export function searchCode(
  session: RepoSession,
  input: { query: string; pathPrefix?: string; regex?: boolean },
): { matches: SearchMatch[]; truncated: boolean; filesSearched: number } | ToolError {
  if (session.remainingBytes === 0) return BUDGET_EXHAUSTED;

  let test: (line: string) => boolean;
  if (input.regex) {
    const unsafe = unsafeRegexReason(input.query);
    if (unsafe) return { error: "invalid_regex", message: `${unsafe} Use a plain text query instead.` };
    let re: RegExp;
    try {
      re = new RegExp(input.query, "i");
    } catch (err) {
      return { error: "invalid_regex", message: (err as Error).message };
    }
    test = (line) => line.length <= TOOL_LIMITS.regexMaxLineChars && re.test(line);
  } else {
    const needle = input.query.toLowerCase();
    test = (line) => line.toLowerCase().includes(needle);
  }

  const prefix = input.pathPrefix ? `${input.pathPrefix}/` : "";
  const matches: SearchMatch[] = [];
  let filesSearched = 0;
  let truncated = false;

  for (const [path, content] of [...session.snapshot.files].sort(([a], [b]) => a.localeCompare(b))) {
    if (prefix && !path.startsWith(prefix)) continue;
    filesSearched++;
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (!test(lines[i])) continue;
      if (matches.length >= TOOL_LIMITS.searchMatches) {
        truncated = true;
        break;
      }
      matches.push({ path, line: i + 1, preview: lines[i].trim().slice(0, TOOL_LIMITS.searchPreviewChars) });
    }
    if (truncated) break;
  }

  for (const m of matches) session.seenPaths.add(m.path);
  session.charge(matches.reduce((sum, m) => sum + m.path.length + m.preview.length + 8, 0));
  return { matches, truncated, filesSearched };
}

/**
 * Model-written regexes run synchronously on the server, so a catastrophic
 * pattern would block the event loop (a timeout can't interrupt it). Reject
 * long patterns and nested quantifiers like (a+)+ or (\w*)*.
 */
export function unsafeRegexReason(pattern: string): string | null {
  if (pattern.length > TOOL_LIMITS.regexMaxLength) {
    return `Regex is longer than ${TOOL_LIMITS.regexMaxLength} characters.`;
  }
  if (/\([^)]*[+*][^)]*\)\s*[+*{]/.test(pattern)) return "Nested quantifiers are not allowed.";
  return null;
}

export function readFile(
  session: RepoSession,
  input: { path: string; startLine?: number; endLine?: number },
):
  | { path: string; startLine: number; endLine: number; totalLines: number; truncated: boolean; content: string }
  | ToolError {
  const { snapshot } = session;
  const entry = snapshot.tree.find((e) => e.path === input.path);
  if (!entry) {
    const isDir = snapshot.tree.some((e) => e.path.startsWith(`${input.path}/`));
    if (isDir) return { error: "is_directory", path: input.path };
    return { error: "not_found", path: input.path, suggestions: suggestPaths(snapshot, input.path) };
  }
  if (entry.skipped) return { error: "not_indexed", path: input.path, reason: entry.skipped };
  if (session.remainingBytes === 0) return BUDGET_EXHAUSTED;

  const lines = (snapshot.files.get(input.path) ?? "").split("\n");
  const totalLines = lines.length;
  const startLine = input.startLine ?? 1;
  if (startLine > totalLines) {
    return { error: "invalid_range", message: `startLine ${startLine} is past the end (${totalLines} lines)` };
  }
  const requestedEnd = Math.min(input.endLine ?? totalLines, totalLines);
  if (requestedEnd < startLine) {
    return { error: "invalid_range", message: "endLine must be ≥ startLine" };
  }
  const endLine = Math.min(requestedEnd, startLine + TOOL_LIMITS.readFileLines - 1);
  const width = String(endLine).length;
  const content = lines
    .slice(startLine - 1, endLine)
    .map((line, i) => `${String(startLine + i).padStart(width)}  ${line}`)
    .join("\n");

  session.seenPaths.add(input.path);
  session.charge(content.length);
  return { path: input.path, startLine, endLine, totalLines, truncated: endLine < requestedEnd, content };
}

/**
 * Up to 3 existing paths: same basename, similar basename, or a file in the
 * same folder (catches typos). Stops the model from guessing.
 */
export function suggestPaths(snapshot: RepoSnapshot, path: string): string[] {
  const base = path.split("/").pop()?.toLowerCase().replace(/\.[^.]+$/, "") ?? "";
  if (!base) return [];
  const parent = path.includes("/") ? `${path.slice(0, path.lastIndexOf("/"))}/`.toLowerCase() : null;
  const scored = snapshot.tree
    .map((e) => {
      const p = e.path.toLowerCase();
      const eBase = p.split("/").pop()!.replace(/\.[^.]+$/, "");
      const sameFolder = parent !== null && p.startsWith(parent) && !p.slice(parent.length).includes("/");
      const score =
        eBase === base ? 3 : eBase.includes(base) || base.includes(eBase) ? 2 : sameFolder || p.includes(base) ? 1 : 0;
      return { path: e.path, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  return scored.slice(0, 3).map((s) => s.path);
}

// ---------------------------------------------------------------------------
// Citation checks (used by Code Scout validation)
// ---------------------------------------------------------------------------

export type Citation = { path: string; startLine?: number; endLine?: number };

/** Issues for cited files that do not exist, have bad line ranges, or were never seen in this run. */
export function checkCitations(session: RepoSession, citations: Citation[]): string[] {
  const issues: string[] = [];
  for (const c of citations) {
    const entry = session.snapshot.tree.find((e) => e.path === c.path);
    if (!entry) {
      issues.push(`"${c.path}" does not exist in the repo. Cite only paths returned by the tools.`);
      continue;
    }
    if (!session.seenPaths.has(c.path)) {
      issues.push(`"${c.path}" was never read or matched in this run. Read it before citing it, or remove it.`);
    }
    if (c.startLine === undefined && c.endLine === undefined) continue;
    const totalLines = (session.snapshot.files.get(c.path) ?? "").split("\n").length;
    const start = c.startLine ?? 1;
    const end = c.endLine ?? start;
    if (start > end || end > totalLines) {
      issues.push(`"${c.path}" lines ${start}-${end} are out of range (file has ${totalLines} lines).`);
    }
  }
  return issues;
}
