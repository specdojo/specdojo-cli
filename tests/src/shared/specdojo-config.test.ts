import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { specdojoPackageRootDir } from "../../../src/shared/package-paths.js";
import {
  assertRegisterActorMayPerform,
  assertValidActor,
  assertValidExecActor,
  getProjectCatalogPath,
  getKataAuthority,
  getOutputLocale,
  getProjectContext,
  getProjectMembersPath,
  getProjectExecutionPath,
  getProjectSchedulePath,
  loadConfig,
  loadMemberRoster,
  resolveAgentMember,
  resolveRegisterActor,
} from "../../../src/shared/specdojo-config.js";
import type {
  RegisterActorOperation,
  MemberRoster,
  SpecDojoConfig,
  SpecDojoProjectConfig,
} from "../../../src/shared/specdojo-config.js";

describe("kata authority", () => {
  it("uses an explicit repository-wide authority", () => {
    const config = {
      version: 1,
      kata_authority: "customer-docs",
      projects: {},
    } satisfies SpecDojoConfig;
    expect(getKataAuthority(config, "/tmp/ignored")).toBe("customer-docs");
  });

  it("derives a lowercase hyphenated authority from the repository directory", () => {
    expect(getKataAuthority(null, "/tmp/Customer Docs")).toBe("customer-docs");
    expect(getKataAuthority(null, "/tmp/123")).toBe("repo-123");
    expect(getKataAuthority(null, "/tmp/specdojo")).toBe("repo-specdojo");
    expect(getKataAuthority(null, "/tmp/prj-example")).toBe("repo-prj-example");
  });

  it.each(["Customer_Docs", "prj-example", "specdojo"])(
    "rejects invalid or reserved configured authority %s",
    (kataAuthority) => {
      const root = mkdtempSync(join(tmpdir(), "specdojo-kata-authority-"));
      const configPath = join(root, ".specdojo", "specdojo.config.json");
      mkdirSync(dirname(configPath), { recursive: true });
      writeFileSync(
        configPath,
        JSON.stringify({ version: 1, kata_authority: kataAuthority, projects: {} }),
        "utf8",
      );

      try {
        expect(() => loadConfig(root)).toThrow(/kata_authority must match/);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );
});

describe("output locale", () => {
  it("defaults to Japanese and is independent of kata_locale", () => {
    expect(getOutputLocale(null)).toBe("ja");
    expect(getOutputLocale({ version: 1, kata_locale: "en", projects: {} })).toBe("ja");
    expect(getOutputLocale({ version: 1, output_locale: "en", projects: {} })).toBe("en");
  });

  it("rejects an unsupported language when the config is loaded", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-output-locale-"));
    mkdirSync(join(root, ".specdojo"));
    writeFileSync(
      join(root, ".specdojo", "specdojo.config.json"),
      JSON.stringify({ version: 1, output_locale: "fr", projects: {} }),
      "utf8",
    );

    try {
      expect(() => loadConfig(root)).toThrow('output_locale must be one of ja | en (got "fr")');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

// PJR-PAA8: 後の版は最上位にリポジトリの値のキーを書く。この版はキーの名前を知らずに読み飛ばす。
it("ignores a top-level key written by a later version", () => {
  const root = mkdtempSync(join(tmpdir(), "specdojo-config-later-key-"));
  mkdirSync(join(root, ".specdojo"));
  writeFileSync(
    join(root, ".specdojo", "specdojo.config.json"),
    JSON.stringify({ version: 1, repository_value: "a1b2c3", projects: { "prj-0001": {} } }),
    "utf8",
  );

  try {
    expect(Object.keys(loadConfig(root).config?.projects ?? {})).toEqual(["prj-0001"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("repository_name", () => {
  function load(shared: object, local?: object): ReturnType<typeof loadConfig> {
    const root = mkdtempSync(join(tmpdir(), "specdojo-repository-name-"));
    mkdirSync(join(root, ".specdojo"));
    const write = (file: string, value: object): void =>
      writeFileSync(
        join(root, ".specdojo", file),
        JSON.stringify({ version: 1, projects: {}, ...value }),
        "utf8",
      );
    write("specdojo.config.json", shared);
    if (local) write("specdojo.local.config.json", local);
    try {
      return loadConfig(root);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  it("is optional and accepts a name usable as origin_repository", () => {
    expect(load({}).config?.repository_name).toBeUndefined();
    expect(load({ repository_name: "partner-a" }).config?.repository_name).toBe("partner-a");
  });

  it.each(["", "a b", "-a", "org/repo", "a".repeat(101), 1, null])("rejects %j", (name) => {
    expect(() => load({ repository_name: name })).toThrow("repository_name must match");
  });

  it("cannot be set in the local config, like the other repository-wide scalar keys", () => {
    expect(() => load({}, { repository_name: "partner-a" })).toThrow(
      'unknown key "repository_name"',
    );
  });
});

function makeRoster(nicknames: string[]): MemberRoster {
  return {
    version: 1,
    project_id: "prj-test",
    members: nicknames.map((nickname) => ({
      nickname,
      display_name: nickname,
      email: null,
      roles: [],
      type: "human" as const,
    })),
  };
}

describe("assertValidActor", () => {
  it("roster が null の場合は何もしない", () => {
    expect(() => assertValidActor("anyone", null)).not.toThrow();
  });

  it("roster に登録されているニックネームはエラーにならない", () => {
    const roster = makeRoster(["alice", "bob"]);
    expect(() => assertValidActor("alice", roster)).not.toThrow();
    expect(() => assertValidActor("bob", roster)).not.toThrow();
  });

  it("roster に存在しないニックネームはエラーを投げる", () => {
    const roster = makeRoster(["alice", "bob"]);
    expect(() => assertValidActor("charlie", roster)).toThrow("charlie");
  });

  it("エラーメッセージに既知のメンバー一覧が含まれる", () => {
    const roster = makeRoster(["alice", "bob"]);
    expect(() => assertValidActor("unknown", roster)).toThrow(/alice.*bob|bob.*alice/);
  });

  it("roster が空の場合は全てのニックネームでエラーを投げる", () => {
    const roster = makeRoster([]);
    expect(() => assertValidActor("alice", roster)).toThrow();
  });
});

describe("schedule and execution path defaults", () => {
  it("falls back to the conventional directory when the path is omitted", () => {
    const config = { base_path: "docs/ja/projects/prj-x" } as SpecDojoProjectConfig;

    expect(getProjectSchedulePath(config)).toBe("docs/ja/projects/prj-x/schedule");
    expect(getProjectExecutionPath(config)).toBe("docs/ja/projects/prj-x/execution");
  });

  it("keeps an explicit path so existing projects are unaffected", () => {
    const config = {
      base_path: "docs/ja/projects/prj-y",
      schedule_path: "sch",
      execution_path: "exe",
    } as SpecDojoProjectConfig;

    expect(getProjectSchedulePath(config)).toBe("docs/ja/projects/prj-y/sch");
    expect(getProjectExecutionPath(config)).toBe("docs/ja/projects/prj-y/exe");
  });

  it("treats a blank path as omitted", () => {
    const config = {
      base_path: "docs/ja/projects/prj-z",
      schedule_path: "   ",
      execution_path: "",
    } as SpecDojoProjectConfig;

    expect(getProjectSchedulePath(config)).toBe("docs/ja/projects/prj-z/schedule");
    expect(getProjectExecutionPath(config)).toBe("docs/ja/projects/prj-z/execution");
  });
});

describe("project path accessors with base_path", () => {
  function project(overrides: Partial<SpecDojoProjectConfig>): SpecDojoProjectConfig {
    return {
      schedule_path: "schedule",
      execution_path: "execution",
      ...overrides,
    };
  }

  it("joins base_path with each document path", () => {
    const config = project({
      base_path: "docs/ja/projects/prj-0001",
      catalog_path: "010-deliverables-catalog",
      members_path: "030-project-management/pm-members.yaml",
    });

    expect(getProjectSchedulePath(config)).toBe("docs/ja/projects/prj-0001/schedule");
    expect(getProjectCatalogPath(config)).toBe(
      "docs/ja/projects/prj-0001/010-deliverables-catalog",
    );
    expect(getProjectMembersPath(config)).toBe(
      "docs/ja/projects/prj-0001/030-project-management/pm-members.yaml",
    );
  });

  it("leaves paths unchanged when base_path is omitted", () => {
    const config = project({
      catalog_path: "docs/ja/projects/prj-0001/010-deliverables-catalog",
    });

    expect(getProjectSchedulePath(config)).toBe("schedule");
    expect(getProjectCatalogPath(config)).toBe(
      "docs/ja/projects/prj-0001/010-deliverables-catalog",
    );
  });

  it("returns undefined for optional paths that are not set", () => {
    const config = project({ base_path: "docs/ja/projects/prj-0001" });

    expect(getProjectCatalogPath(config)).toBeUndefined();
    expect(getProjectMembersPath(config)).toBeUndefined();
  });

  it("project_context は省略時に prj-overview、空配列で opt-out になる", () => {
    expect(getProjectContext(project({}))).toEqual(["prj-overview"]);
    expect(getProjectContext(project({ project_context: [] }))).toEqual([]);
    expect(
      getProjectContext(project({ project_context: ["project-why", "prj-shared:policy"] })),
    ).toEqual(["project-why", "prj-shared:policy"]);
  });
});

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

const humanRoster = `
id: prj-test:pm-members
type: project
status: draft
title: Members
rulebook: specdojo:pm-members-rulebook
version: 1
project_id: prj-test
members:
  - nickname: alice
    display_name: Alice
    email: null
    roles: [PO]
    type: human
`;

const agentMember = `
  - nickname: codex-executor
    display_name: Codex Executor
    email: null
    roles: []
    type: agent
    provider: codex
    capabilities: [exec]
    proficiency: expert
    priority: 1
    mode: edit
    stage_role: executor
`;

const modelAgentMember = `
  - nickname: sol-executor
    display_name: Sol Executor
    email: null
    roles: []
    type: agent
    provider: codex
    model: gpt-5.6-sol
    effort: high
    capabilities: [exec]
    proficiency: expert
    priority: 1
    mode: edit
    stage_role: executor
`;

describe("split human and agent member registries", () => {
  it("loads concrete model members and validated aliases without resolving them", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    write(
      join(root, ".specdojo", "agent-members.yaml"),
      `version: 1\nmembers:${modelAgentMember}aliases:\n  - nickname: codex-expert-executor\n    alias_of: sol-executor\n`,
    );

    const roster = loadMemberRoster(root, {});

    expect(roster?.members.map((member) => member.nickname)).toEqual(["sol-executor"]);
    expect(roster?.aliases).toEqual([
      { nickname: "codex-expert-executor", alias_of: "sol-executor" },
    ]);
  });

  it("loads the repository agent registry when the project has no human roster", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    write(join(root, ".specdojo", "agent-members.yaml"), `version: 1\nmembers:${agentMember}`);

    const roster = loadMemberRoster(root, {});

    expect(roster?.members.map((member) => member.nickname)).toEqual(["codex-executor"]);
    expect(roster?.project_id).toBeUndefined();
  });

  it("rejects an alias cycle and reports the roster file and alias name", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    const path = join(root, ".specdojo", "agent-members.yaml");
    write(
      path,
      `version: 1\nmembers:${modelAgentMember}aliases:\n  - nickname: old-a\n    alias_of: old-b\n  - nickname: old-b\n    alias_of: old-a\n`,
    );

    expect(() => loadMemberRoster(root, {})).toThrow(
      /Invalid agent alias 'old-a' in .*agent-members\.yaml: alias cycle/,
    );
  });

  it("rejects an alias whose target does not exist", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    const path = join(root, ".specdojo", "agent-members.yaml");
    write(
      path,
      `version: 1\nmembers:${modelAgentMember}aliases:\n  - nickname: missing-alias\n    alias_of: missing-member\n`,
    );

    expect(() => loadMemberRoster(root, {})).toThrow(
      /Invalid agent alias 'missing-alias' in .*agent-members\.yaml:.*missing-member/,
    );
  });

  it("rejects an alias that resolves to a disabled member", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    const path = join(root, ".specdojo", "agent-members.yaml");
    write(
      path,
      `version: 1\nmembers:${modelAgentMember.replace("    display_name", "    disabled: true\n    display_name")}aliases:\n  - nickname: disabled-alias\n    alias_of: sol-executor\n`,
    );

    expect(() => loadMemberRoster(root, {})).toThrow(
      /Invalid agent alias 'disabled-alias' in .*agent-members\.yaml:.*disabled/,
    );
  });

  it("loads a configured agent registry path when the project has no human roster", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    write(
      join(root, ".specdojo", "specdojo.config.json"),
      JSON.stringify({
        version: 1,
        agent_members_path: ".specdojo/custom-agents.yaml",
        projects: { "prj-test": {} },
      }),
    );
    write(join(root, ".specdojo", "custom-agents.yaml"), `version: 1\nmembers:${agentMember}`);

    const roster = loadMemberRoster(root, {});

    expect(roster?.members.map((member) => member.nickname)).toEqual(["codex-executor"]);
  });

  it("ships a schema-valid copilot agent registry snippet", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    const snippet = readFileSync(
      join(specdojoPackageRootDir(), "templates", "copilot", "agent-members-snippet.yaml"),
      "utf8",
    );
    write(join(root, ".specdojo", "agent-members.yaml"), snippet);

    expect(loadMemberRoster(root, {})?.members.length).toBeGreaterThan(0);
  });

  it.each([false, true])("accepts an antigravity member (disabled: %s)", (disabled) => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    write(
      join(root, ".specdojo", "agent-members.yaml"),
      `version: 1\nmembers:${agentMember}
  - nickname: flash-executor
    display_name: Flash Executor
    email: null
    roles: []
    type: agent
    provider: antigravity
    capabilities: [exec]
    proficiency: expert
    priority: 1
    disabled: ${disabled}
`,
    );

    try {
      expect(loadMemberRoster(root, {})?.members).toEqual(
        expect.arrayContaining([expect.objectContaining({ provider: "antigravity", disabled })]),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("ships a schema-valid antigravity registry snippet", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    try {
      write(
        join(root, ".specdojo", "agent-members.yaml"),
        readFileSync(
          join(specdojoPackageRootDir(), "templates/antigravity/agent-members-snippet.yaml"),
          "utf8",
        ),
      );
      expect(
        loadMemberRoster(root, {})?.members.every((member) => member.provider === "antigravity"),
      ).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("keeps returning null when neither human nor agent registry exists", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));

    expect(loadMemberRoster(root, {})).toBeNull();
  });

  it("validates and combines the project human roster with the repository agent registry", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    write(join(root, "members.yaml"), humanRoster);
    write(join(root, ".specdojo", "agent-members.yaml"), `version: 1\nmembers:${agentMember}`);

    const roster = loadMemberRoster(root, { members_path: "members.yaml" });

    expect(roster?.members.map((member) => member.nickname)).toEqual(["alice", "codex-executor"]);
  });

  it("reports duplicate nicknames across both files", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    write(join(root, "members.yaml"), humanRoster.replaceAll("alice", "codex-executor"));
    write(join(root, ".specdojo", "agent-members.yaml"), `version: 1\nmembers:${agentMember}`);

    expect(() => loadMemberRoster(root, { members_path: "members.yaml" })).toThrow(
      /Duplicate member nickname 'codex-executor'/,
    );
  });

  it("rejects an agent in pm-members.yaml and points to the agent members file", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    write(join(root, "members.yaml"), humanRoster.replace(/  - nickname:[\s\S]*$/, agentMember));

    expect(() => loadMemberRoster(root, { members_path: "members.yaml" })).toThrow(
      /codex-executor.*agent-members\.yaml/,
    );
  });

  it("rejects a human in agent-members.yaml", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-members-"));
    write(join(root, "members.yaml"), humanRoster);
    write(
      join(root, ".specdojo", "agent-members.yaml"),
      `version: 1\nmembers:\n  - nickname: bob\n    display_name: Bob\n    roles: []\n    type: human\n`,
    );

    expect(() => loadMemberRoster(root, { members_path: "members.yaml" })).toThrow(
      /human 'bob' is not allowed/,
    );
  });
});

describe("resolveAgentMember", () => {
  const concrete = {
    nickname: "sol-executor",
    display_name: "Sol Executor",
    email: null,
    roles: [],
    type: "agent" as const,
    provider: "codex" as const,
  };
  const roster: MemberRoster = {
    version: 1,
    members: [concrete],
    aliases: [
      { nickname: "codex-expert-executor", alias_of: "current-expert" },
      { nickname: "current-expert", alias_of: "sol-executor" },
    ],
  };

  it("resolves concrete names and alias chains to the concrete member", () => {
    expect(resolveAgentMember(roster, "sol-executor")?.nickname).toBe("sol-executor");
    expect(resolveAgentMember(roster, "codex-expert-executor")?.nickname).toBe("sol-executor");
  });

  it("returns undefined for an unknown name or malformed alias cycle", () => {
    expect(resolveAgentMember(roster, "unknown")).toBeUndefined();
    expect(
      resolveAgentMember(
        {
          version: 1,
          members: [concrete],
          aliases: [
            { nickname: "old-a", alias_of: "old-b" },
            { nickname: "old-b", alias_of: "old-a" },
          ],
        },
        "old-a",
      ),
    ).toBeUndefined();
  });
});

describe("assertValidExecActor", () => {
  it("予約名は名簿になくても受け付ける", () => {
    const roster = makeRoster(["alice"]);
    for (const name of ["SpecDojo", "specdojo-orchestrator", "night-orchestrator"]) {
      expect(() => assertValidExecActor(name, roster)).not.toThrow();
    }
  });

  it("名簿の人は受け付ける", () => {
    expect(() => assertValidExecActor("alice", makeRoster(["alice"]))).not.toThrow();
  });

  it("名簿にも予約名にもない名前はエラーを投げる", () => {
    expect(() => assertValidExecActor("charlie", makeRoster(["alice"]))).toThrow("charlie");
  });

  it("エラーの文に名簿の nickname と予約名の両方を並べる", () => {
    expect(() => assertValidExecActor("charlie", makeRoster(["alice"]))).toThrow(
      /alice.*SpecDojo.*specdojo-orchestrator.*night-orchestrator/,
    );
  });

  it("register の記帳のエラーの文にも名簿の nickname と予約名の両方を並べる", () => {
    const roster = makeRoster(["alice"]);

    for (const name of ["alice", "SpecDojo", "specdojo-orchestrator", "night-orchestrator"]) {
      expect(() => resolveRegisterActor("charlie", roster)).toThrow(name);
    }
  });

  it("coordinator-orchestrator は exec の記帳では拒否し、エラーの文にも並べない", () => {
    const roster = makeRoster(["alice"]);
    expect(() => assertValidExecActor("coordinator-orchestrator", roster)).toThrow(
      /not an execution actor/,
    );
    expect(() => assertValidExecActor("coordinator-orchestrator", null)).toThrow();
    let message = "";
    try {
      assertValidExecActor("charlie", roster);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("night-orchestrator");
    expect(message).not.toContain("coordinator-orchestrator");
  });

  it("登録簿の --by は coordinator-orchestrator を受け付け、予約名ごとに許す操作を絞る", () => {
    const roster = makeRoster(["alice"]);
    expect(resolveRegisterActor("coordinator-orchestrator", roster)).toBe(
      "coordinator-orchestrator",
    );
    const coordinator = "coordinator-orchestrator";
    const ok = (op: RegisterActorOperation) =>
      expect(() => assertRegisterActorMayPerform(coordinator, op)).not.toThrow();
    const ng = (op: RegisterActorOperation) =>
      expect(() => assertRegisterActorMayPerform(coordinator, op)).toThrow(/not allowed/);

    for (const itemType of ["todo", "question", "note"]) {
      ok({ command: "add", itemType, inCoordinatorProject: false });
    }
    for (const itemType of ["epic", "decision", "issue"]) {
      ng({ command: "add", itemType, inCoordinatorProject: false });
    }
    for (const itemType of ["epic", "decision", "todo"]) {
      ok({ command: "add", itemType, inCoordinatorProject: true });
      ok({ command: "update", itemType, inCoordinatorProject: true });
    }
    for (const itemType of ["question", "note"]) {
      ok({ command: "add", itemType, inCoordinatorProject: true });
      ng({ command: "update", itemType, inCoordinatorProject: true });
    }
    ng({ command: "add", itemType: "issue", inCoordinatorProject: true });
    ok({ command: "update", itemType: "todo", autopilotOnly: true, inCoordinatorProject: false });
    ng({ command: "update", itemType: "todo", autopilotOnly: false, inCoordinatorProject: false });
    for (const command of ["close", "reject", "defer", "reopen", "(unspecified)"]) {
      ng({ command, inCoordinatorProject: true });
    }
  });

  it("既存の予約名は全部の操作を許す", () => {
    for (const name of ["SpecDojo", "specdojo-orchestrator", "night-orchestrator"]) {
      for (const command of ["add", "update", "close", "reject", "defer", "reopen"]) {
        expect(() =>
          assertRegisterActorMayPerform(name, { command, itemType: "epic" }),
        ).not.toThrow();
      }
    }
    expect(() => assertRegisterActorMayPerform("alice", { command: "close" })).not.toThrow();
  });

  it("agent 限定の assertValidActor のエラーの文には予約名を並べない", () => {
    let message = "";
    try {
      assertValidActor("charlie", makeRoster(["alice"]));
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain("alice");
    expect(message).not.toContain("SpecDojo");
    expect(message).not.toContain("night-orchestrator");
  });
});
