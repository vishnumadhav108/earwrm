// Supplement Read rules for literal shell paths. This isn't a shell parser or sandbox.
import { readFileSync } from "node:fs";
let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error();
} catch {
  console.error("Invalid hook input");
  process.exit(2);
}
const { tool_input } = input;
if (typeof tool_input?.command !== "string") process.exit(2);
const command = tool_input.command.replaceAll("\\", "/");
if (
  /(?:^|[\s/'"=])\.env(?!(?:\.example|\.localstack\.example)(?:$|[\s'";|&]))|\.pem\b|\.key\b|supabase\/\.temp\b/i.test(
    command,
  )
) {
  console.error("Protected path. Use the example files and approved local scripts.");
  process.exit(2);
}
if (
  command.includes("--remote") ||
  /(?:^|[\s;|&(])(?:git\s+(?:-C\s+\S+\s+)?(?:push|pull|fetch)|gh|npx|npm\s+(?:ci|install|i)|curl|wget|Invoke-WebRequest|Invoke-RestMethod)\b/i.test(
    command,
  )
) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "ask",
        permissionDecisionReason: "Confirm remote access, network or install.",
      },
    }),
  );
}
