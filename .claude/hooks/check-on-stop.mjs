#!/usr/bin/env node
// Stop: if this session edited TS code, run typecheck and tests before the agent
// may finish. A failure blocks the stop (exit 2) and is returned to the agent.
import { spawnSync } from "node:child_process";
import fs from "node:fs";

import { dirtyMarker, projectDir, readHookInput, tail } from "./lib.mjs";

const input = await readHookInput();

// Already continuing because of this hook: don't loop forever.
if (input.stop_hook_active) process.exit(0);

const marker = dirtyMarker(input.session_id);
if (!fs.existsSync(marker)) process.exit(0);

for (const script of ["typecheck", "test"]) {
  const result = spawnSync("npm", ["run", "--silent", script], {
    cwd: projectDir,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    process.stderr.write(
      `\`npm run ${script}\` failed after your changes. Fix it before finishing:\n\n` +
        tail(`${result.stdout}\n${result.stderr}`) +
        "\n",
    );
    process.exit(2);
  }
}

fs.rmSync(marker, { force: true });
process.exit(0);
