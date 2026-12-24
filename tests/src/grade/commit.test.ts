import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { commitGradePaths } from "../../../src/grade/commit.js";
import { gitResultAsync } from "../../../src/shared/git.js";

vi.mock("../../../src/shared/git.js", () => ({
  gitOutput: vi.fn(() => "abc123\n"),
  gitResultAsync: vi.fn(async () => ({ status: 0, stdout: "", stderr: "" })),
  literalPathspecs: (paths: string[]) => paths,
  restoreIndexAfterPathspecCommit: vi.fn(),
  summarizeGitHookFailure: vi.fn(),
  unstageCommitTargets: vi.fn(),
  worktreeStatusPaths: vi.fn(() => ["result.yaml", "criteria.yaml"]),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("grade commit message", () => {
  it.each(["node_modules/@commitlint/config-conventional/lib/index.js", "commitlint.config.cjs"])(
    "uses a conventional chore subject accepted by %s",
    async (config) => {
      await commitGradePaths("repo", ["result.yaml", "criteria.yaml"], "20261203t010203z-check");
      const args = vi.mocked(gitResultAsync).mock.calls[0]![1];
      const message = args[args.indexOf("-m") + 1]!;
      expect(message).toBe("chore(grade): record 20261203t010203z-check");
      const cli = fileURLToPath(
        new URL("../../../node_modules/@commitlint/cli/cli.js", import.meta.url),
      );
      const configPath = fileURLToPath(new URL(`../../../${config}`, import.meta.url));
      const result = spawnSync(process.execPath, [cli, "--config", configPath], {
        input: `${message}\n`,
        encoding: "utf8",
      });
      expect(result.status, result.error?.message ?? result.stdout + result.stderr).toBe(0);
    },
  );
});
