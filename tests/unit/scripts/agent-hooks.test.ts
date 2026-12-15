import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

function hook(name: string, input: object) {
  return spawnSync(process.execPath, [".claude/hooks/" + name + ".mjs"], {
    input: JSON.stringify(input),
    encoding: "utf8",
  });
}

describe("Claude hook protocol (synthetic inputs only)", () => {
  it("doesn't loop after a Stop failure", () => {
    expect(hook("stop", { stop_hook_active: true }).status).toBe(0);
  });
  it.each(["cat .env.local", "type .env", "type supabase\\.temp\\example", "Get-Content a.pem", "cat file.key"])(
    "refuses %s",
    (command) => {
      expect(hook("guard", { tool_input: { command } }).status).toBe(2);
    },
  );
  it.each(["cat .env.example", "type .env.localstack.example", "npm run env:local"])(
    "allows %s through the shell guard",
    (command) => {
      expect(hook("guard", { tool_input: { command } }).status).toBe(0);
    },
  );
  it.each([
    "git push",
    "a;git push",
    "git -C repo push",
    "Invoke-WebRequest https://example.invalid",
    "gh pr create",
    "supabase test db --remote=example",
    "npx new-tool",
  ])("requests confirmation for %s", (command) => {
    const result = hook("guard", { tool_input: { command } });
    expect(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision).toBe("ask");
  });
});

it.each(["guard", "stop"])("blocks malformed %s input", (name) => {
  expect(spawnSync(process.execPath, [".claude/hooks/" + name + ".mjs"], { input: "{" }).status).toBe(2);
});

it.each([0, 1])("Stop handles gate result %i", (code) => {
  const root = mkdtempSync(join(tmpdir(), "earwrm-stop-"));
  try {
    const script = join(root, ".claude", "hooks", "stop.mjs");
    mkdirSync(dirname(script), { recursive: true });
    copyFileSync(".claude/hooks/stop.mjs", script);
    function stop() {
      return spawnSync(process.execPath, [script], { cwd: root, input: "{}", encoding: "utf8" });
    }
    execFileSync("git", ["init", "-q"], { cwd: root });
    writeFileSync(join(root, ".git", "info", "exclude"), "/.claude/\n");
    expect(stop().status).toBe(0);
    writeFileSync(join(root, "README.md"), "only docs");
    expect(stop().status).toBe(0);
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ scripts: { "check:fast": "node -e \"console.error('fixture'); process.exit(" + code + ')"' } }),
    );
    const result = stop();
    expect(result.status).toBe(code === 0 ? 0 : 2);
    if (code) expect(result.stderr).toContain("fixture");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
