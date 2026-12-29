import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExecDefaultsConfig } from "../../../src/exec/agent-config.js";
import { runWithRetry } from "../../../src/exec/run/agent.js";
import { productRepoEnvironment } from "../../../src/exec/task-repos.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

const roots: string[] = [];

const defaults: ExecDefaultsConfig = {
  rate_limit_detection: { stderr_patterns: ["rate limit"] },
};

afterEach(() => {
  vi.restoreAllMocks();
  while (roots.length > 0) rmSync(roots.pop()!, { recursive: true, force: true });
});

function repository(prefix: string): string {
  const root = mkdtempSync(join(tmpdir(), prefix));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, env: gitEnvironment(), stdio: "pipe" });
  git("init", "--quiet");
  writeFileSync(join(root, "README.md"), "# repository\n", "utf8");
  git("add", "-A");
  git("commit", "--quiet", "-m", "init");
  return root;
}

// An agent of a review stage that writes a file into the product repository.
function reviewAgentWriting(directory: string, target: string): string {
  const script = join(directory, "review-agent.cjs");
  writeFileSync(
    script,
    `require("node:fs").writeFileSync(${JSON.stringify(target)}, "changed by the review\\n");\n`,
    "utf8",
  );
  return `node ${JSON.stringify(script)}`;
}

describe("review stage that changes a product repository", () => {
  it("stops with the mechanism name on standard error and in the handoff of the result", async () => {
    const project = repository("specdojo-review-project-");
    const product = repository("specdojo-review-product-");
    const scripts = mkdtempSync(join(tmpdir(), "specdojo-review-agent-"));
    roots.push(scripts);
    const resultPath = join(scripts, "result.md");
    writeFileSync(resultPath, "# Review Result\n", "utf8");
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    const outcome = await runWithRetry(
      [
        {
          command: reviewAgentWriting(scripts, join(product, "src-change.ts")),
          actor: "reviewer",
          provider: "custom",
        },
      ],
      "prompt",
      defaults,
      project,
      {
        ...process.env,
        ...productRepoEnvironment(project, [{ name: "app", path: product }], "read"),
      },
      resultPath,
    );

    expect(outcome.result).toBe("failure");
    expect(outcome.exitCode).toBe(1);
    expect(outcome.protectionBlock).toBe(true);
    const line =
      "review-product-write: review stage changed product repositories; paths=app:src-change.ts;";
    expect(stderr.mock.calls.map(([message]) => String(message)).join("")).toContain(
      `blocked: ${line}`,
    );
    expect(outcome.stderr).toContain(line);
    const result = readFileSync(resultPath, "utf8");
    expect(result).toContain("`review-product-write`");
    expect(result).toContain("`app:src-change.ts`");
  });

  it("does not stop on a change that was in the product repository before the stage", async () => {
    const project = repository("specdojo-review-project-");
    const product = repository("specdojo-review-product-");
    const scripts = mkdtempSync(join(tmpdir(), "specdojo-review-agent-"));
    roots.push(scripts);
    const resultPath = join(scripts, "result.md");
    writeFileSync(resultPath, "# Review Result\n", "utf8");
    writeFileSync(join(product, "pending.ts"), "left by a person\n", "utf8");
    const noop = join(scripts, "noop.cjs");
    writeFileSync(noop, "process.exit(0);\n", "utf8");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    const outcome = await runWithRetry(
      [{ command: `node ${JSON.stringify(noop)}`, actor: "reviewer", provider: "custom" }],
      "prompt",
      defaults,
      project,
      {
        ...process.env,
        ...productRepoEnvironment(project, [{ name: "app", path: product }], "read"),
      },
      resultPath,
    );

    expect(outcome.result).toBe("success");
    expect(readFileSync(resultPath, "utf8")).toBe("# Review Result\n");
  });
});
