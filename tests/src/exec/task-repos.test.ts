import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { changedProductStatuses } from "../../../src/exec/run/agent.js";
import {
  agentExtraRootArguments,
  claudeRulePath,
  integrationBranchOverrideRecord,
  parseIntegrationBranchOverrides,
  productAccessForMode,
  productAccessFromEnvironment,
  productCommitBodyPromptSection,
  productCommitBodyRequests,
  productIntegrationTarget,
  productRepoEnvironment,
  productRepoPromptSection,
  productRootsFromEnvironment,
  projectRepoDirName,
  repoEnvironmentVariableName,
  resolveProductIntegrationBranch,
  resolveProductRepos,
  resumeIntegrationBranches,
  withAgentExtraRoots,
  withoutInheritedRepoEnvironment,
  withProductRepoPrompt,
  type ProductRepo,
} from "../../../src/exec/task-repos.js";
import { resolvedSlashPath } from "../../helpers/platform-path.js";

// Product roots are resolved; on Windows `/work/task/app1` lands on the current drive.
const claudeEdit = (root: string): string => `Edit(/${claudeRulePath(resolve(root))}/**)`;

const products = [
  { name: "app1", path: resolve("/work/task/app1") },
  { name: "admin-ui", path: resolve("/work/task/admin-ui") },
];

// The resolved path contains `\` on Windows, so the prompt quotes it there.
const plainPathArgument = process.platform === "win32" ? `"${products[0].path}"` : products[0].path;

describe("repoEnvironmentVariableName", () => {
  it("upper-cases the name and maps hyphens to underscores", () => {
    expect(repoEnvironmentVariableName("admin-ui")).toBe("SPECDOJO_REPO_ADMIN_UI");
  });
});

describe("productRepoEnvironment", () => {
  it("returns no variables for a task without product worktrees", () => {
    expect(productRepoEnvironment(resolve("/work/task/project"), undefined)).toEqual({});
    expect(productRepoEnvironment(resolve("/work/task/project"), [])).toEqual({});
  });

  it("round-trips the product roots through productRootsFromEnvironment", () => {
    const env = productRepoEnvironment(resolve("/work/task/project"), products);

    expect(env.SPECDOJO_REPO_PROJECT).toBe(resolve("/work/task/project"));
    expect(productRootsFromEnvironment(env)).toEqual(products);
  });

  it("drops SPECDOJO_REPO_* inherited from the parent process", () => {
    const inherited = { PATH: "/usr/bin", SPECDOJO_REPO_NAMES: "old", SPECDOJO_REPO_OLD: "/x" };

    expect(withoutInheritedRepoEnvironment(inherited)).toEqual({ PATH: "/usr/bin" });
  });

  it("ignores names announced without a path variable", () => {
    expect(productRootsFromEnvironment({ SPECDOJO_REPO_NAMES: "app1" })).toEqual([]);
  });
});

describe("claudeRulePath", () => {
  it("converts a Windows drive path to the POSIX form Claude Code matches rules against", () => {
    expect(claudeRulePath("D:\\work\\task\\app1", "win32")).toBe("/d/work/task/app1");
    expect(claudeRulePath("C:\\", "win32")).toBe("/c");
  });

  it("returns a POSIX path unchanged", () => {
    expect(claudeRulePath("/work/task/app1", "linux")).toBe("/work/task/app1");
  });
});

describe("agentExtraRootArguments", () => {
  const dirs = [resolve("/work/task/app1"), resolve("/work/task/admin-ui")];

  it("adds directories and absolute Edit rules for claude", () => {
    expect(agentExtraRootArguments("claude", dirs)).toEqual([
      "--add-dir",
      resolve("/work/task/app1"),
      resolve("/work/task/admin-ui"),
      "--allowedTools",
      claudeEdit("/work/task/app1"),
      claudeEdit("/work/task/admin-ui"),
    ]);
  });

  it("repeats --add-dir for codex and copilot", () => {
    for (const provider of ["codex", "copilot"] as const) {
      expect(agentExtraRootArguments(provider, dirs)).toEqual([
        "--add-dir",
        resolve("/work/task/app1"),
        "--add-dir",
        resolve("/work/task/admin-ui"),
      ]);
    }
  });

  it("adds nothing for opencode, custom, and unknown providers", () => {
    expect(agentExtraRootArguments("opencode", dirs)).toEqual([]);
    expect(agentExtraRootArguments("custom", dirs)).toEqual([]);
    expect(agentExtraRootArguments(undefined, dirs)).toEqual([]);
  });

  it("adds nothing when there are no product worktrees", () => {
    expect(agentExtraRootArguments("claude", [])).toEqual([]);
  });
});

describe("withAgentExtraRoots", () => {
  it("leaves the command unchanged without extra roots", () => {
    expect(withAgentExtraRoots("codex exec", "codex", [])).toBe("codex exec");
  });

  it("appends shell-quoted arguments so paths with quotes stay one word", () => {
    const quoted = resolve("/tmp/it's here").replaceAll("'", "'\\''");
    expect(withAgentExtraRoots("codex exec", "codex", ["/tmp/it's here"])).toBe(
      `codex exec '--add-dir' '${quoted}'`,
    );
  });

  it("keeps the claude, codex, and copilot arguments when cwd and env are given", () => {
    const dirs = [resolve("/work/task/app1")];
    const options = {
      cwd: resolve("/work/task/project"),
      env: { OPENCODE_CONFIG_CONTENT: '{"autoupdate":false}' },
    };

    for (const provider of ["claude", "codex", "copilot"] as const) {
      const expected = `cmd ${agentExtraRootArguments(provider, dirs)
        .map((arg) => `'${arg}'`)
        .join(" ")}`;
      expect(withAgentExtraRoots("cmd", provider, dirs, options)).toBe(expected);
    }
  });
});

describe("withAgentExtraRoots for opencode", () => {
  const command = "opencode run --agent opencode-executor --model local/qwen";
  const cwd = resolve("/work/task/project");

  interface InjectedAgent {
    permission?: {
      external_directory?: Record<string, string>;
      edit?: Record<string, string>;
      bash?: string;
    };
  }

  function injectedConfig(actual: string): {
    autoupdate?: boolean;
    agent: Record<string, InjectedAgent>;
  } {
    const match = /^OPENCODE_CONFIG_CONTENT='([^']*)' (.*)$/.exec(actual);
    expect(match?.[2]).toBe(command);
    return JSON.parse(match?.[1] ?? "") as {
      autoupdate?: boolean;
      agent: Record<string, InjectedAgent>;
    };
  }

  it("allows only the product worktrees: absolute external_directory, cwd-relative edit", () => {
    const actual = withAgentExtraRoots(
      command,
      "opencode",
      [resolve("/work/task/app1"), resolve("/work/task/admin-ui")],
      {
        cwd,
        env: {},
      },
    );

    const permission = injectedConfig(actual).agent["opencode-executor"].permission;
    expect(permission?.external_directory).toEqual({
      "*": "deny",
      [`${resolvedSlashPath("/work/task/app1")}/**`]: "allow",
      [`${resolvedSlashPath("/work/task/admin-ui")}/**`]: "allow",
    });
    expect(permission?.edit).toEqual({
      "../app1/**": "allow",
      "../admin-ui/**": "allow",
    });
  });

  it("merges the inherited OPENCODE_CONFIG_CONTENT without dropping other settings", () => {
    const inherited = JSON.stringify({
      autoupdate: false,
      agent: {
        other: {},
        "opencode-executor": { permission: { bash: "deny", edit: { "*": "deny" } } },
      },
    });

    const actual = withAgentExtraRoots(command, "opencode", [resolve("/work/task/app1")], {
      cwd,
      env: { OPENCODE_CONFIG_CONTENT: inherited },
    });

    const config = injectedConfig(actual);
    expect(config.autoupdate).toBe(false);
    expect(config.agent.other).toEqual({});
    expect(config.agent["opencode-executor"].permission).toEqual({
      bash: "deny",
      edit: { "*": "deny", "../app1/**": "allow" },
      external_directory: { "*": "deny", [`${resolvedSlashPath("/work/task/app1")}/**`]: "allow" },
    });
  });

  it("leaves the command unchanged without product worktrees", () => {
    expect(withAgentExtraRoots(command, "opencode", [], { cwd, env: {} })).toBe(command);
  });

  it("refuses to start when the command does not name the agent", () => {
    expect(() =>
      withAgentExtraRoots("opencode run", "opencode", [resolve("/work/task/app1")], {
        cwd,
        env: {},
      }),
    ).toThrow(/--agent <name>.*opencode run/);
  });
});

describe("productRepoPromptSection", () => {
  it.each([undefined, []])(
    "gives single-repository tasks guarded Git guidance (%s)",
    (products) => {
      const section = productRepoPromptSection(products);
      expect(section).toContain("`npx specdojo git -- <command>`");
      expect(section).toContain("`specdojo git -- <command>` when `npx` is not permitted");
      expect(section).not.toContain("# Task repositories");
      expect(withProductRepoPrompt("plan body\n", products)).toBe(`plan body\n${section}`);
    },
  );

  it("lists every product worktree with its variable and the <repo>:<path> notation", () => {
    const section = productRepoPromptSection(products);

    expect(section).toContain(
      `- \`app1\`: ${resolve("/work/task/app1")} (environment variable \`SPECDOJO_REPO_APP1\`)`,
    );
    expect(section).toContain("`SPECDOJO_REPO_ADMIN_UI`");
    expect(section).toContain("`app1:src/index.ts`");
  });

  it("tells how to read another repository and not to rely on uncommitted work elsewhere", () => {
    const section = productRepoPromptSection(products);

    expect(section).toContain(`\`npx specdojo git -- -C ${plainPathArgument} log --oneline -5\``);
    expect(section).toContain("do not rely on their uncommitted changes");
  });
});

// PJR-3KWM・PJR-7VTQ: commit_body を false にしていないリポジトリに、本文の欄と書き方を指示する。
describe("productCommitBodyPromptSection", () => {
  it("selects repositories that do not disable commit_body, with their instructions", () => {
    expect(
      productCommitBodyRequests(products, [
        { name: "app1", path: "../app1", commit_body: true, commit_body_instructions: " English " },
        { name: "admin-ui", path: "../admin-ui", commit_body: false },
      ]),
    ).toEqual([{ name: "app1", instructions: "English" }]);
    expect(
      productCommitBodyRequests(products, [
        { name: "app1", path: "../app1" },
        { name: "admin-ui", path: "../admin-ui", commit_body_instructions: "日本語で書く" },
      ]),
    ).toEqual([{ name: "app1" }, { name: "admin-ui", instructions: "日本語で書く" }]);
    expect(productCommitBodyRequests(undefined, [{ name: "app1", path: "../app1" }])).toEqual([]);
  });

  it("leaves the prompt unchanged when every repository disables commit_body", () => {
    expect(productCommitBodyPromptSection([])).toBe("");
    expect(withProductRepoPrompt("plan body\n", products, [])).toBe(
      withProductRepoPrompt("plan body\n", products),
    );
    expect(withProductRepoPrompt("plan body\n", products)).not.toContain("commit_bodies");
  });

  it("tells how to run a product script with its literal path", () => {
    const prompt = withProductRepoPrompt("plan body\n", [
      { name: "app1", path: "/work/task/app1" },
    ]);

    expect(prompt).toContain(`\`npm run build --prefix ${plainPathArgument}\``);
    expect(prompt).toContain("why it was rejected");
    expect(prompt).toContain("`pipeline.parent_validations`");
  });

  it.each(["/my work/task/app1", "/work\\task/app1"])(
    "quotes the path %s the same way in the npm and git examples",
    (path) => {
      const prompt = withProductRepoPrompt("plan body\n", [{ name: "app1", path }]);
      const quoted = `"${resolve(path)}"`;

      expect(prompt).toContain(`\`npm run build --prefix ${quoted}\``);
      expect(prompt).toContain(`\`npx specdojo git -- -C ${quoted} log --oneline -5\``);
    },
  );

  it("keeps environment variables for reports and literal paths for commands", () => {
    const prompt = withProductRepoPrompt("plan body\n", products);

    expect(prompt).not.toContain("via the environment variables");
    expect(prompt).toContain("In a command you run, write the literal path");
    expect(prompt).toContain('`npx prettier --check "$SPECDOJO_REPO_APP1/src/index.ts"`');
  });

  it("asks for upstream-readable bodies without register IDs or Refs lines", () => {
    const prompt = withProductRepoPrompt("plan body\n", products, [
      { name: "app1", instructions: "Write the body in English." },
      { name: "admin-ui" },
    ]);

    expect(prompt).toContain("# Task repositories");
    expect(prompt).toContain("# Product commit bodies");
    expect(prompt).toContain("`app1`, `admin-ui`");
    expect(prompt).toContain('`{"repo":"<name>","body":"<text>"}`');
    expect(prompt).toContain("Do not mention register IDs");
    expect(prompt).toContain("do not write a `Refs:` line");
    expect(prompt).toContain("lines up to 100 characters");
    expect(prompt).toContain("If you rejected an alternative");
    expect(prompt).toContain("Additional rules for `app1`:\n\nWrite the body in English.");
    expect(prompt).not.toContain("Additional rules for `admin-ui`");
  });
});

describe("resolveProductRepos", () => {
  it("resolves paths from the SpecDojo root and defaults setup to install and build", () => {
    const actual = resolveProductRepos("/work/app1-specdojo", {
      repos: [
        { name: "app1", path: "../app1" },
        {
          name: "app2",
          path: "../app2",
          integration_branch: "main",
          setup: { install: false, build: false },
        },
      ],
    });

    expect(actual).toEqual<ProductRepo[]>([
      { name: "app1", repoRoot: resolve("/work/app1"), install: true, build: true },
      {
        name: "app2",
        repoRoot: resolve("/work/app2"),
        integrationBranch: "main",
        install: false,
        build: false,
      },
    ]);
  });

  it("returns no products for a project without repos", () => {
    expect(resolveProductRepos("/work/app1-specdojo", {})).toEqual([]);
    expect(projectRepoDirName([])).toBeUndefined();
  });

  it("passes the product-side review strategy through repository resolution", () => {
    expect(
      resolveProductRepos("/work/app1-specdojo", {
        repos: [{ name: "app1", path: "../app1", integration_strategy: "branch-only" }],
      })[0]?.integrationStrategy,
    ).toBe("branch-only");
  });
});

describe("parseIntegrationBranchOverrides", () => {
  it("parses repeated <repo>=<branch> values into a map", () => {
    const actual = parseIntegrationBranchOverrides(["app1=feature/topic", " app2 = main "]);

    expect([...actual]).toEqual([
      ["app1", "feature/topic"],
      ["app2", "main"],
    ]);
  });

  it("returns no overrides when the option is not given", () => {
    expect(parseIntegrationBranchOverrides(undefined).size).toBe(0);
    expect(integrationBranchOverrideRecord(undefined)).toBeUndefined();
    expect(integrationBranchOverrideRecord(["app1=topic"])).toEqual({ app1: "topic" });
  });

  it("rejects a value without a repository or branch", () => {
    expect(() => parseIntegrationBranchOverrides(["app1"])).toThrow(
      /--integration-branch must use <repo>=<branch> with non-empty values: app1/,
    );
    expect(() => parseIntegrationBranchOverrides(["=main"])).toThrow(/non-empty values: =main/);
    expect(() => parseIntegrationBranchOverrides(["app1="])).toThrow(/non-empty values: app1=/);
  });

  it("rejects the same repository given twice", () => {
    expect(() => parseIntegrationBranchOverrides(["app1=a", "app1=b"])).toThrow(
      /repository "app1" more than once/,
    );
  });
});

describe("resolveProductRepos integration branch priority", () => {
  const project = {
    repos: [
      { name: "app1", path: "../app1", integration_branch: "main" },
      { name: "app2", path: "../app2" },
    ],
  };

  it("uses repos[].integration_branch and leaves the rest to the current branch without an override", () => {
    const actual = resolveProductRepos("/work/app1-specdojo", project, []);

    expect(actual.map((repo) => [repo.name, repo.integrationBranch])).toEqual([
      ["app1", "main"],
      ["app2", undefined],
    ]);
  });

  it("rejects an override for a repository that is not declared in repos", () => {
    expect(() => resolveProductRepos("/work/app1-specdojo", project, ["app3=topic"])).toThrow(
      /--integration-branch references undeclared product repositories: app3/,
    );
  });

  it("resolves run override, config, then the current-branch sentinel in that order", () => {
    const overrides = parseIntegrationBranchOverrides(["app1=topic"]);

    expect(resolveProductIntegrationBranch(project.repos[0]!, overrides)).toBe("topic");
    expect(resolveProductIntegrationBranch(project.repos[0]!, new Map())).toBe("main");
    expect(resolveProductIntegrationBranch(project.repos[1]!, overrides)).toBeUndefined();
    expect(
      productIntegrationTarget({ repoRoot: resolve("/work/app1"), integrationBranch: "topic" }),
    ).toBe("topic");
  });
});

describe("resumeIntegrationBranches", () => {
  it("reuses the checkpoint overrides when resume does not repeat the option", () => {
    const actual = resumeIntegrationBranches({ app1: "topic" }, undefined);

    expect([...actual]).toEqual([["app1", "topic"]]);
  });

  it("accepts a repeated value that matches the checkpoint", () => {
    expect([...resumeIntegrationBranches({ app1: "topic" }, ["app1=topic"])]).toEqual([
      ["app1", "topic"],
    ]);
  });

  it("resolves no override for a run that started without the option", () => {
    expect(resumeIntegrationBranches(undefined, undefined).size).toBe(0);
  });

  it("rejects changing or adding the target of a resumed run", () => {
    expect(() => resumeIntegrationBranches({ app1: "topic" }, ["app1=other"])).toThrow(
      /cannot change the resumed run target for "app1" \(checkpoint: topic, requested: other\)/,
    );
    expect(() => resumeIntegrationBranches(undefined, ["app1=topic"])).toThrow(
      /checkpoint: not specified, requested: topic/,
    );
  });
});

describe("read-only product access (review stage)", () => {
  const dirs = [resolve("/work/task/app1")];

  it("maps only the review mode to read access", () => {
    expect(productAccessForMode("review")).toBe("read");
    expect(productAccessForMode("edit")).toBe("write");
    expect(productAccessForMode(undefined)).toBe("write");
  });

  it("announces read access through the environment only for review", () => {
    const review = productRepoEnvironment(resolve("/work/task/project"), products, "read");
    const edit = productRepoEnvironment(resolve("/work/task/project"), products);

    expect(productAccessFromEnvironment(review)).toBe("read");
    expect(productAccessFromEnvironment(edit)).toBe("write");
  });

  it("gives claude --add-dir without any Edit allowance", () => {
    expect(agentExtraRootArguments("claude", dirs, "read")).toEqual([
      "--add-dir",
      resolve("/work/task/app1"),
    ]);
  });

  it("keeps --add-dir for codex and copilot, which have no read-only flag", () => {
    for (const provider of ["codex", "copilot"] as const) {
      expect(agentExtraRootArguments(provider, dirs, "read")).toEqual([
        "--add-dir",
        resolve("/work/task/app1"),
      ]);
    }
  });

  it("does not put any Edit argument in the claude command for a read-only stage", () => {
    const actual = withAgentExtraRoots("claude -p", "claude", dirs, { access: "read" });

    expect(actual).not.toContain("Edit(");
    expect(actual).not.toContain("--allowedTools");
  });

  it("allows opencode to read the product worktree but adds no edit pattern", () => {
    const actual = withAgentExtraRoots("opencode run --agent opencode-reviewer", "opencode", dirs, {
      cwd: resolve("/work/task/project"),
      env: {},
      access: "read",
    });

    const match = /^OPENCODE_CONFIG_CONTENT='([^']*)' /.exec(actual);
    const config = JSON.parse(match?.[1] ?? "{}") as {
      agent: Record<string, { permission: Record<string, unknown> }>;
    };
    const permission = config.agent["opencode-reviewer"].permission;
    expect(permission.external_directory).toEqual({
      "*": "deny",
      [`${resolvedSlashPath("/work/task/app1")}/**`]: "allow",
    });
    expect(permission.edit).toBeUndefined();
  });
});

describe("changedProductStatuses", () => {
  it("reports only paths that became dirty during the read-only stage", () => {
    const before = [{ name: "app1", paths: ["old.ts"] }];
    const after = [{ name: "app1", paths: ["old.ts", "src/new.ts"] }];

    expect(changedProductStatuses(before, after)).toEqual(["app1:src/new.ts"]);
  });

  it("reports nothing when the product worktree is unchanged", () => {
    const state = [{ name: "app1", paths: [] }];

    expect(changedProductStatuses(state, state)).toEqual([]);
  });
});
