import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findAgentReadDeny } from "../../../src/shared/agent-read-deny.js";

const TICKET = "docs/ja/projects/p/controls/project-register/pjr-ab12-default-secrets.md";

let root = "";

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-read-deny-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content, "utf8");
}

function claudeDeny(...rules: string[]): void {
  write(".claude/settings.json", JSON.stringify({ permissions: { deny: rules } }));
}

describe("findAgentReadDeny", () => {
  it.each([
    "Read(./**/*secret*)",
    "Read(**/*secret*)",
    "Read(*secret*)",
    "Read(/docs/**)",
    "Read(docs)",
    "Read(./**/*secret*.md)",
  ])("claude の %s は個票の読み取りを拒む", (rule) => {
    claudeDeny(rule);
    expect(findAgentReadDeny(root, TICKET)).toEqual({
      provider: "claude",
      source: ".claude/settings.json",
      pattern: rule.slice("Read(".length, -1),
    });
  });

  it.each([
    "Read(./.env)",
    "Read(./.env.*)",
    "Read(./secrets/**)",
    "Read(*secret*/)",
    "Edit(./**/*secret*)",
  ])("claude の %s は個票に当たらない", (rule) => {
    claudeDeny(rule);
    expect(findAgentReadDeny(root, TICKET)).toBeUndefined();
  });

  it("opencode は agent 定義の後ろの規則を優先する", () => {
    write(
      ".opencode/agents/opencode-executor.md",
      '---\npermission:\n  read:\n    "*": allow\n    "*secret*": deny\n---\n',
    );
    expect(findAgentReadDeny(root, TICKET)?.provider).toBe("opencode");

    write(
      ".opencode/agents/opencode-executor.md",
      '---\npermission:\n  read:\n    "*secret*": deny\n    "docs/**": allow\n---\n',
    );
    expect(findAgentReadDeny(root, TICKET)).toBeUndefined();
  });

  it("指定した provider の設定だけを調べる", () => {
    claudeDeny("Read(*secret*)");
    expect(findAgentReadDeny(root, TICKET, new Set(["codex"]))).toBeUndefined();
    expect(findAgentReadDeny(root, TICKET, new Set(["claude"]))).toBeDefined();
  });

  it("配布する雛形の拒否は個票の名前に当たらない", () => {
    for (const [from, to] of [
      ["templates/claude/settings.edit.json", ".specdojo/claude/settings.edit.json"],
      ["templates/antigravity/settings.edit.json", ".specdojo/antigravity/settings.edit.json"],
      ["templates/opencode/agents/opencode-executor.md", ".opencode/agents/opencode-executor.md"],
    ]) {
      write(to!, readFileSync(from!, "utf8"));
    }
    expect(findAgentReadDeny(root, TICKET)).toBeUndefined();
  });
});
