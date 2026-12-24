import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runOrchestratorLaunchCommand } from "../../../src/orchestrator/launch.js";

const originalCwd = process.cwd();
let repoRoot: string;

beforeEach(() => {
  repoRoot = realpathSync(mkdtempSync(path.join(tmpdir(), "specdojo-launch-missing-")));
  mkdirSync(path.join(repoRoot, ".git"));
  mkdirSync(path.join(repoRoot, ".specdojo"));
  mkdirSync(path.join(repoRoot, "empty-bin"));
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(repoRoot, { recursive: true, force: true });
});

// Windows の shim は cmd.exe が起動し、見つからないときの文も cmd.exe が出すため外す。
describe.skipIf(process.platform === "win32")(
  "orchestrator launch without the provider CLI",
  () => {
    it.each([
      ["en", "The codex command was not found"],
      ["ja", "codex のコマンドが見つかりません"],
    ])("tells how to install it (%s)", async (locale, message) => {
      writeFileSync(
        path.join(repoRoot, ".specdojo/specdojo.config.json"),
        JSON.stringify({ version: 1, output_locale: locale, projects: {} }),
        "utf8",
      );
      process.chdir(repoRoot);
      vi.stubEnv("PATH", path.join(repoRoot, "empty-bin"));
      vi.stubEnv("SPECDOJO_PROJECT", "");
      const errors: string[] = [];
      vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
        errors.push(String(chunk));
        return true;
      });

      await runOrchestratorLaunchCommand([], { provider: "codex" });

      expect(process.exitCode).toBe(1);
      expect(errors.join("")).toContain(message);
      expect(errors.join("")).toContain("npm install -g @openai/codex");
      expect(errors.join("")).toContain("npx specdojo doctor");
      expect(errors.join("")).not.toContain("ENOENT");
    });
  },
);
