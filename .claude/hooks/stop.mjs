import { readFileSync } from "node:fs";
let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error();
} catch {
  console.error("Invalid hook input");
  process.exit(2);
}
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

if (input.stop_hook_active === true) process.exit(0);
const cwd = fileURLToPath(new URL("../../", import.meta.url));
const status = spawnSync("git", ["status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"], {
  cwd,
  encoding: "utf8",
});
if (status.status !== 0) {
  console.error(status.stderr || status.error || "Could not inspect the worktree");
  process.exit(2);
}
// Skip docs-only or clean sessions. Include staged, unstaged and untracked changes.
const changed = status.stdout.split("\0").some((row) => {
  const file = row.slice(3);
  return file && !/^(?:docs\/|.*\.md$)/i.test(file);
});
if (!changed) process.exit(0);
// Only the fixed npm command goes through cmd.exe on Windows.
const gate = spawnSync("npm run check:fast", {
  cwd,
  shell: true,
  encoding: "utf8",
  maxBuffer: 8 * 1024 * 1024,
});
if (gate.status !== 0) {
  console.error(gate.error || "Fast checks failed", gate.stdout?.slice(-8000), gate.stderr?.slice(-8000));
  process.exit(2);
}
