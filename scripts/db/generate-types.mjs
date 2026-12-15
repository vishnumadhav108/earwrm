#!/usr/bin/env node
// Never open the tracked file for writing. Publish only complete, nonempty CLI output.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, openSync, closeSync, renameSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const dest = fileURLToPath(new URL("../../src/data/database.types.ts", import.meta.url));
const temp = dest + "." + randomUUID() + ".tmp";
const fd = openSync(temp, "wx");
try {
  let result;
  try {
    result = spawnSync(
      process.execPath,
      ["scripts/db/target.mjs", "local", "--", "gen", "types", "typescript", "--schema", "public"],
      { cwd: root, stdio: ["ignore", fd, "inherit"] },
    );
  } finally {
    closeSync(fd);
  }
  if (result.error) throw result.error;
  if (result.status !== 0 || !readFileSync(temp, "utf8").trim()) {
    console.error("Type generation failed or returned empty output. Kept the previous types.");
    process.exitCode = result.status || 1;
  } else {
    renameSync(temp, dest);
  }
} finally {
  rmSync(temp, { force: true });
}
