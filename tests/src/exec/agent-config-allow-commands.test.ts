import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { load } from "js-yaml";
import { LEFTHOOK_CONFIG_FILES } from "../../../src/shared/lefthook-config-files.js";
import { resolveMemberCommand, type ExecDefaultsConfig } from "../../../src/exec/agent-config.js";
import { opencodeAllowCommandsConfig } from "../../../src/exec/opencode-permissions.js";
import { withAgentExtraRoots } from "../../../src/exec/task-repos.js";
import { resolvedSlashPath } from "../../helpers/platform-path.js";

const config: ExecDefaultsConfig = {
  providers: {
    claude: {
      command_template: "claude -p --agent {nickname} --settings settings.{mode}.json",
      allow_commands: ["Bash(npx playwright test *)", "Bash(make lint)"],
    },
  },
};

function member(mode: "edit" | "review") {
  return { nickname: "worker", provider: "claude" as const, mode };
}

describe("providers.claude.allow_commands", () => {
  it("appends quoted --allowedTools to edit-mode commands", () => {
    const actual = resolveMemberCommand(config, member("edit"));

    expect(actual).toBe(
      "claude -p --agent worker --settings settings.edit.json --allowedTools 'Bash(npx playwright test *)' 'Bash(make lint)'",
    );
  });

  it("leaves review-mode commands unchanged", () => {
    const actual = resolveMemberCommand(config, member("review"));

    expect(actual).toBe("claude -p --agent worker --settings settings.review.json");
  });

  it("rejects rules that could break shell quoting", () => {
    const broken: ExecDefaultsConfig = {
      providers: {
        claude: { ...config.providers?.claude, allow_commands: ["Bash(echo 'x')"] },
      },
    };

    expect(() => resolveMemberCommand(broken, member("edit"))).toThrow(/allow_commands/);
  });
});

describe("providers.opencode.allow_commands", () => {
  const opencodeConfig: ExecDefaultsConfig = {
    providers: {
      opencode: {
        command_template: "opencode run --agent {nickname}",
        allow_commands: ["Bash(npx playwright test *)"],
      },
    },
  };

  function opencodeMember(mode: "edit" | "review") {
    return { nickname: "worker", provider: "opencode" as const, mode };
  }

  it("prefixes edit-mode commands with agent permission.bash allow rules in OPENCODE_CONFIG_CONTENT", () => {
    const actual = resolveMemberCommand(opencodeConfig, opencodeMember("edit"));

    expect(actual).toBe(
      `OPENCODE_CONFIG_CONTENT='{"agent":{"worker":{"permission":{"bash":{"npx playwright test *":"allow"}}}}}' opencode run --agent worker`,
    );
    expect(actual).not.toContain("OPENCODE_PERMISSION");
  });

  it("sorts added rules after the definition's deny and keeps other commands denied", () => {
    const definition =
      '{"agent":{"worker":{"permission":{"bash":{"*":"deny","git push*":"deny"}}}}}';

    const merged = JSON.parse(
      opencodeAllowCommandsConfig(definition, "worker", ["npx tsc*", "make lint"]),
    ) as { agent: { worker: { permission: { bash: Record<string, string> } } } };

    const bash = merged.agent.worker.permission.bash;
    expect(Object.keys(bash)).toEqual(["*", "git push*", "npx tsc*", "make lint"]);
    expect(bash["*"]).toBe("deny");
    expect(bash["git push*"]).toBe("deny");
    expect(bash["npx tsc*"]).toBe("allow");
  });

  it("keeps allow_commands when extra roots are added to the same command", () => {
    const command = resolveMemberCommand(opencodeConfig, opencodeMember("edit")) ?? "";

    const actual = withAgentExtraRoots(command, "opencode", ["/repo/app1"], {
      cwd: "/repo/main",
      env: {},
    });

    const match = /^OPENCODE_CONFIG_CONTENT='(.*)' opencode run --agent worker$/.exec(actual);
    expect(actual.match(/OPENCODE_CONFIG_CONTENT=/g)).toHaveLength(1);
    const parsed = JSON.parse(match?.[1] ?? "{}") as {
      agent: { worker: { permission: Record<string, Record<string, string>> } };
    };
    expect(parsed.agent.worker.permission.bash).toEqual({ "npx playwright test *": "allow" });
    expect(
      parsed.agent.worker.permission.external_directory[`${resolvedSlashPath("/repo/app1")}/**`],
    ).toBe("allow");
  });

  it("leaves review-mode commands unchanged", () => {
    const actual = resolveMemberCommand(opencodeConfig, opencodeMember("review"));

    expect(actual).toBe("opencode run --agent worker");
  });
});

describe("templates/opencode/agents/opencode-executor.md", () => {
  const text = readFileSync("templates/opencode/agents/opencode-executor.md", "utf8");

  it.each([
    '"npx tsc*": allow',
    '"npx vitest*": allow',
    '"npx eslint*": allow',
    '"npx markdownlint-cli2*": allow',
    '"git rm docs/*": allow',
    '"git rm src/*": allow',
    '"git rm tests/*": allow',
  ])("allows %s", (rule) => {
    expect(text).toContain(rule);
  });

  it("denies git push, rm -rf, gh, and recursive or forced git rm", () => {
    for (const rule of [
      '"git push*": deny',
      '"rm -rf*": deny',
      '"gh *": deny',
      '"git rm -r*": deny',
      '"git rm -f*": deny',
    ]) {
      expect(text).toContain(rule);
    }
    expect(text).not.toMatch(/"(rm|rm \*|git rm \*|git rm\*)": allow/);
  });
});

describe("templates/claude/settings.edit.json", () => {
  const settings = JSON.parse(readFileSync("templates/claude/settings.edit.json", "utf8")) as {
    env: Record<string, string>;
    permissions: { allow: string[]; deny: string[] };
  };
  const settingsEnv = settings.env;

  it.each([
    "Bash(npm run *)",
    "Bash(npx prettier *)",
    "Bash(npx markdownlint-cli2 *)",
    "Bash(npx eslint *)",
    "Bash(npx tsc *)",
    "Bash(npx vitest *)",
  ])("allows %s", (rule) => {
    expect(settings.permissions.allow).toContain(rule);
  });

  it("keeps the Bash working directory at the project root after cd", () => {
    expect(settingsEnv.CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR).toBe("1");
  });

  it.each(["Bash(git status*)", "Bash(git rm *)"])("allows %s", (rule) => {
    expect(settings.permissions.allow).toContain(rule);
  });

  // The destination of git mv is not checked against the Edit deny rules.
  it("does not allow git mv", () => {
    expect(settings.permissions.allow.filter((rule) => rule.includes("git mv"))).toEqual([]);
  });

  it("routes diff, log, show, and grep through the guarded Git entry point", () => {
    expect(settings.permissions.allow).toContain("Bash(npx specdojo *)");
    expect(settings.permissions.allow).toContain("Bash(specdojo *)");
    expect(settings.permissions.deny).toContain("Bash(git difftool*)");
    expect(
      settings.permissions.allow.some((rule) => /Bash\(git (diff|log|show|grep)/u.test(rule)),
    ).toBe(false);
  });

  it("does not allow push, reset, checkout, commit, rm, or gh and denies forced or recursive removal", () => {
    const bashAllows = settings.permissions.allow.filter((rule) => rule.startsWith("Bash("));

    expect(
      bashAllows.some((rule) =>
        /git (push|reset|checkout|commit|add|clean)|rm |gh /.test(rule.replace("git rm *", "")),
      ),
    ).toBe(false);
    expect(bashAllows).not.toContain("Bash(rm *)");
    expect(bashAllows).not.toContain("Bash(*)");
    for (const rule of [
      "Bash(git push *)",
      "Bash(gh *)",
      "Bash(git rm -r *)",
      "Bash(git rm -f *)",
      "Bash(git rm --force *)",
      "Bash(git mv -f *)",
    ]) {
      expect(settings.permissions.deny).toContain(rule);
    }
  });

  it("keeps protected configuration Edit denied", () => {
    expect(settings.permissions.deny).toContain("Edit(.specdojo/**)");
    expect(settings.permissions.deny).toContain("Edit(.claude/**)");
  });
});

describe("shipped Git read permissions", () => {
  function bashRules(name: string): Record<string, string> {
    const text = readFileSync(`templates/opencode/agents/${name}.md`, "utf8");
    const agent = load(text.split("---")[1]) as {
      permission: { bash: Record<string, string> };
    };
    return agent.permission.bash;
  }

  // OpenCode applies the last matching wildcard rule.
  function permitted(rules: Record<string, string>, command: string): boolean {
    let decision = "deny";
    for (const [pattern, value] of Object.entries(rules)) {
      const regex = pattern
        .split("*")
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join(".*");
      if (new RegExp(`^${regex}$`, "u").test(command)) decision = value;
    }
    return decision === "allow";
  }

  // `sed -n` can still write a file (w) or start a command (e) from its script.
  it.each(["opencode-executor", "opencode-review-executor"])("refuses sed for %s", (name) => {
    expect(permitted(bashRules(name), "sed -n 1,3p README.md")).toBe(false);
  });

  it.each(["opencode-executor", "opencode-review-executor"])(
    "keeps reads through the guarded entry point and refuses bare Git shortcuts for %s",
    (name) => {
      const rules = bashRules(name);
      expect(permitted(rules, "git status --short")).toBe(true);
      for (const prefix of ["specdojo", "npx specdojo", "./node_modules/.bin/specdojo"]) {
        expect(permitted(rules, `${prefix} git -- diff --stat`)).toBe(true);
        expect(permitted(rules, `${prefix} guarded-push --project example`)).toBe(false);
        if (name === "opencode-review-executor") {
          expect(permitted(rules, `${prefix} catalog build`)).toBe(false);
          expect(permitted(rules, `${prefix} git commit`)).toBe(false);
        }
      }
      for (const command of [
        "git diff --output=probe.txt",
        "git difftool -x echo",
        "git log --output=probe.txt",
        "git show HEAD",
        "git grep -Oecho pattern",
        "git commit -m probe",
        "git push",
      ])
        expect(permitted(rules, command)).toBe(false);
    },
  );

  function copilotAllows(text: string): string[] {
    return [...text.matchAll(/--allow-tool '([^']+)'/gu)].map((match) => match[1]);
  }

  it("keeps Copilot snippets, init defaults, and both guides on the same allowlist", () => {
    const snippet = readFileSync("templates/copilot/exec-defaults-snippet.yaml", "utf8");
    const expected = copilotAllows(snippet);
    expect(expected).toContain("shell(specdojo:*)");
    expect(expected).toContain("shell(git status:*)");
    expect(expected.some((rule) => /shell\(git (diff|log|show|grep)/u.test(rule))).toBe(false);
    expect(copilotAllows(readFileSync("templates/init-exec-defaults.yaml", "utf8"))).toEqual(
      expected,
    );
    for (const file of [
      "docs/ja/specdojo/guides/exec-config-guide.md",
      "docs/en/specdojo/guides/exec-config-guide.md",
    ]) {
      const guide = readFileSync(file, "utf8");
      const blocks = [...guide.matchAll(/```yaml\n([\s\S]*?)\n```/gu)].map((match) => match[1]);
      const copilotBlock = blocks.find((block) =>
        /\n  copilot:\n    command_template:/u.test(block),
      );
      expect(copilotBlock, `Copilot configuration block in ${file}`).toBeDefined();
      const allowLines = (copilotBlock ?? "")
        .split("\n")
        .filter((line) => /^\s*--allow-tool\s/u.test(line))
        .join("\n");
      const actual = copilotAllows(allowLines);
      expect(actual.length, `Copilot allowlist in ${file}`).toBeGreaterThan(0);
      expect(actual).toEqual(expected);
    }
  });

  it("ships every lefthook name and protected directory in Antigravity edit denials", () => {
    const settings = JSON.parse(
      readFileSync("templates/antigravity/settings.edit.json", "utf8"),
    ) as {
      permissions: { deny: string[] };
    };
    for (const name of LEFTHOOK_CONFIG_FILES) {
      expect(settings.permissions.deny).toContain(`write_file(${name})`);
    }
    for (const name of [
      ".husky/",
      ".lefthook/",
      ".lefthook-local/",
      ".github/actions/",
      ".github/copilot/",
    ]) {
      expect(settings.permissions.deny).toContain(`write_file(${name})`);
    }
  });

  it.each(["review", "report"])(
    "keeps all commands denied in the shipped Antigravity %s profile",
    (role) => {
      const settings = JSON.parse(
        readFileSync(`templates/antigravity/settings.${role}.json`, "utf8"),
      ) as {
        permissions: { allow: string[]; deny: string[] };
      };
      expect(settings.permissions.allow).toEqual(["command(git status)"]);
      expect(settings.permissions.deny).toEqual(
        expect.arrayContaining([
          "command(*)",
          "write_file(*)",
          "unsandboxed(*)",
          "mcp(*)",
          "execute_url(*)",
        ]),
      );
    },
  );
});
