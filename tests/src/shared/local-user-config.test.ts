import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  formatConfigShow,
  readLocalUserNickname,
  rosterNicknames,
} from "../../../src/shared/local-config.js";
import { setLocalUserNickname } from "../../../src/shared/local-user-config.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";

// PJR-EW25: 手元の設定のローカルだけのキー `user.nickname` と `config set-user`。

let parent: string;
let root: string;

function writeJson(path: string, value: unknown): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function localPath(dir: string): string {
  return join(dir, ".specdojo", "specdojo.local.config.json");
}

beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), "specdojo-local-user-"));
  root = join(parent, "app1-specdojo");
  mkdirSync(join(root, ".git"), { recursive: true });
  writeJson(join(root, ".specdojo", "specdojo.config.json"), {
    version: 1,
    current_project: "prj-0001",
    projects: {
      "prj-0001": {
        base_path: "docs/ja/projects/prj-0001",
        members_path: "030-project-management/pm-members.yaml",
      },
    },
  });
  const membersDir = join(root, "docs/ja/projects/prj-0001/030-project-management");
  mkdirSync(membersDir, { recursive: true });
  writeFileSync(
    join(membersDir, "pm-members.yaml"),
    [
      "id: prj-0001:pm-members",
      "type: project",
      "status: draft",
      "title: Test members",
      "rulebook: specdojo:pm-members-rulebook",
      "version: 1",
      "project_id: prj-0001",
      "members:",
      "  - nickname: indie",
      "    display_name: Indie",
      "    email: null",
      "    roles: [PO]",
      "    type: human",
      "  - nickname: hanako",
      "    display_name: Hanako",
      "    email: null",
      "    roles: [DEV]",
      "    type: human",
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(
    join(root, ".specdojo", "agent-members.yaml"),
    [
      "version: 1",
      "members:",
      "  - nickname: claude-edit",
      "    display_name: Claude",
      "    email: null",
      "    roles: [DEV]",
      "    type: agent",
      "    provider: claude",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 1",
      "    mode: edit",
      "    command: claude -p",
      "aliases:",
      "  - nickname: claude",
      "    alias_of: claude-edit",
      "",
    ].join("\n"),
    "utf8",
  );
});

afterEach(() => {
  rmSync(parent, { recursive: true, force: true });
});

describe("local config user.nickname", () => {
  it("still rejects unknown nicknames when the human roster exists but is empty", () => {
    writeFileSync(
      join(root, "docs/ja/projects/prj-0001/030-project-management/pm-members.yaml"),
      "version: 1\nmembers: []\n",
    );
    writeJson(localPath(root), { version: 1, user: { nickname: "alice" } });

    expect(() => loadConfig(root)).toThrow(/user\.nickname "alice" is not a nickname or alias/);
  });

  it("accepts a human nickname and shows it in config show", () => {
    writeJson(localPath(root), { version: 1, user: { nickname: "indie" } });

    const loaded = loadConfig(root);

    expect(loaded.userNickname).toBe("indie");
    expect(formatConfigShow(loaded)).toContain("local-user: nickname = indie\n");
    expect(readLocalUserNickname(root)).toBe("indie");
  });

  it("rejects an agent nickname or agent alias and lists only human nicknames", () => {
    for (const agentName of ["claude-edit", "claude"]) {
      writeJson(localPath(root), { version: 1, user: { nickname: agentName } });

      let message = "";
      try {
        loadConfig(root);
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
      }
      expect(message).toContain(
        `user.nickname "${agentName}" is not a nickname or alias in the human member roster (members_path): hanako, indie`,
      );
      expect(message).not.toContain("agent_members_path");
      expect(message.split(": ").at(-1)).not.toContain("claude");
    }
  });

  it("collects only human nicknames and human aliases from rosters", () => {
    const names = rosterNicknames([
      {
        version: 1,
        members: [
          {
            nickname: "indie",
            display_name: "Indie",
            email: null,
            roles: ["PO"],
            type: "human",
          },
          {
            nickname: "claude-edit",
            display_name: "Claude",
            email: null,
            roles: ["DEV"],
            type: "agent",
          },
        ],
        aliases: [
          { nickname: "indie-alias", alias_of: "indie" },
          { nickname: "claude", alias_of: "claude-edit" },
        ],
      },
    ]);

    expect([...names].sort()).toEqual(["indie", "indie-alias"]);
  });

  it("rejects a nickname that is not in the human roster and lists only humans", () => {
    writeJson(localPath(root), { version: 1, user: { nickname: "stranger" } });

    let message = "";
    try {
      loadConfig(root);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain(
      'user.nickname "stranger" is not a nickname or alias in the human member roster (members_path): hanako, indie',
    );
    expect(message).not.toContain("claude-edit");
    expect(message).not.toContain("claude");
    // brief は検査せずに読む。
    expect(readLocalUserNickname(root)).toBe("stranger");
  });

  it("rejects unknown keys and an empty nickname", () => {
    writeJson(localPath(root), { version: 1, user: { nickname: "", email: "x" } });

    expect(() => loadConfig(root)).toThrow(/user: unknown key "email" \(allowed: nickname\)/);
    expect(() => loadConfig(root)).toThrow(/user\.nickname must be a non-empty string/);
  });

  it("rejects user in a linked worktree's own local config", () => {
    const worktree = join(parent, "worktrees", "wt");
    mkdirSync(join(root, ".git", "worktrees", "wt"), { recursive: true });
    mkdirSync(worktree, { recursive: true });
    writeFileSync(join(worktree, ".git"), `gitdir: ${join(root, ".git", "worktrees", "wt")}\n`);
    writeJson(
      join(worktree, ".specdojo", "specdojo.config.json"),
      JSON.parse(readFileSync(join(root, ".specdojo", "specdojo.config.json"), "utf8")),
    );
    writeJson(localPath(worktree), { version: 1, user: { nickname: "indie" } });

    expect(() => loadConfig(worktree)).toThrow(
      /user can only be set in the main working tree's \.specdojo\/specdojo\.local\.config\.json/,
    );
    expect(readLocalUserNickname(worktree)).toBeUndefined();
  });
});

describe("setLocalUserNickname (config set-user)", () => {
  it("creates the local config with user.nickname", () => {
    const result = setLocalUserNickname(root, "indie");

    expect(result).toEqual({ path: localPath(root), nickname: "indie", created: true });
    expect(JSON.parse(readFileSync(localPath(root), "utf8"))).toEqual({
      version: 1,
      user: { nickname: "indie" },
    });
    expect(loadConfig(root).userNickname).toBe("indie");
  });

  it("keeps the other keys and replaces a wrong nickname", () => {
    writeJson(localPath(root), {
      version: 1,
      sync_worktree_root: join(parent, "fast"),
      user: { nickname: "stranger" },
    });

    setLocalUserNickname(root, "hanako");

    expect(JSON.parse(readFileSync(localPath(root), "utf8"))).toEqual({
      version: 1,
      sync_worktree_root: join(parent, "fast"),
      user: { nickname: "hanako" },
    });
  });

  it("refuses an agent nickname or alias without writing and lists only humans", () => {
    for (const agentName of ["claude-edit", "claude"]) {
      let message = "";
      try {
        setLocalUserNickname(root, agentName);
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
      }
      expect(message).toBe(
        `user.nickname "${agentName}" is not a nickname or alias in the human member roster (members_path): hanako, indie`,
      );
      expect(() => readFileSync(localPath(root), "utf8")).toThrow();
    }
  });

  it("refuses a nickname outside the rosters without writing", () => {
    expect(() => setLocalUserNickname(root, "stranger")).toThrow(/human member roster/);
    expect(() => readFileSync(localPath(root), "utf8")).toThrow();
  });

  it("uses the roster of the linked worktree when the main working tree has none", () => {
    const worktree = join(parent, "app1-specdojo-prj-0001");
    mkdirSync(join(root, ".git", "worktrees", "wt"), { recursive: true });
    mkdirSync(join(worktree, ".specdojo"), { recursive: true });
    writeFileSync(join(worktree, ".git"), `gitdir: ${join(root, ".git", "worktrees", "wt")}\n`);
    cpSync(
      join(root, ".specdojo", "specdojo.config.json"),
      join(worktree, ".specdojo", "specdojo.config.json"),
    );
    renameSync(join(root, "docs"), join(worktree, "docs"));

    expect(() => setLocalUserNickname(worktree, "stranger")).toThrow(/hanako, indie/);
    expect(setLocalUserNickname(worktree, "indie").path).toBe(localPath(root));
    expect(loadConfig(worktree).userNickname).toBe("indie");
  });

  it("writes nothing with dryRun", () => {
    const result = setLocalUserNickname(root, "indie", { dryRun: true });

    expect(result.created).toBe(true);
    expect(() => readFileSync(localPath(root), "utf8")).toThrow();
  });
});
