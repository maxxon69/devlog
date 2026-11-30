#!/usr/bin/env node
// PostToolUse (Edit|Write): lint the edited .ts/.tsx file. ESLint errors are
// returned to the agent (exit 2) so it fixes them; the file is never auto-fixed.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { dirtyMarker, projectDir, readHookInput, tail } from "./lib.mjs";

const input = await readHookInput();
const filePath = input.tool_input?.file_path;

if (!filePath || !/\.tsx?$/.test(filePath)) process.exit(0);

const rel = path.relative(projectDir, path.resolve(projectDir, filePath));
if (rel.startsWith("..") || path.isAbsolute(rel) || rel.startsWith("node_modules")) process.exit(0);
if (!fs.existsSync(path.join(projectDir, rel))) process.exit(0);

// Any TS edit makes the Stop hook run typecheck + tests for this session.
fs.writeFileSync(dirtyMarker(input.session_id), rel);

const result = spawnSync("npx", ["eslint", "--no-warn-ignored", rel], {
  cwd: projectDir,
  encoding: "utf8",
});

if (result.status === 0) process.exit(0);

process.stderr.write(
  `ESLint failed for ${rel}. Fix these problems (do not disable the rules):\n\n` +
    tail(`${result.stdout}\n${result.stderr}`) +
    "\n",
);
process.exit(2);
