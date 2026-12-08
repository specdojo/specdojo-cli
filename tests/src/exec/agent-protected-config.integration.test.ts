import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  captureAgentProtectedConfigSnapshot,
  changedAgentProtectedConfigPaths,
} from "../../../src/exec/agent-protected-config.js";

const roots: string[] = [];

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop()!, { recursive: true, force: true });
});

// PJR-917V: agy の command の経路は write_file の deny を通らない。runner の検出はファイル内容の
// 前後比較なので、書き込んだ手段（option の順序や結合を含む）によらず保護設定の変更を止める。
describe("agent protected configuration written through shell commands", () => {
  it.each([
    [
      "sed with -i after the script",
      "package.json",
      ["sed", "-e", "s/before/after/", "-i", "package.json"],
    ],
    [
      "sed with --in-place=suffix",
      "package.json",
      ["sed", "--in-place=.bak", "s/before/after/", "package.json"],
    ],
    [
      "sort with -o after the input",
      "package.json",
      ["sort", "package.json", "-o", "package.json"],
    ],
    [
      "find with -delete after the start path",
      ".specdojo/exec-defaults.yaml",
      ["find", ".specdojo", "-name", "*.yaml", "-delete"],
    ],
    [
      "find with -exec after the start path",
      "AGENTS.md",
      [
        "find",
        ".",
        "-maxdepth",
        "1",
        "-name",
        "AGENTS.md",
        "-exec",
        "sed",
        "-i",
        "s/a/b/",
        "{}",
        ";",
      ],
    ],
  ])("detects a protected file changed by %s", (_name, changed, command) => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-command-"));
    roots.push(root);
    write(join(root, "package.json"), '{"z":1}\n{"scripts":{"test":"before"}}\n');
    write(join(root, ".specdojo", "exec-defaults.yaml"), "providers: {}\n");
    write(join(root, "AGENTS.md"), "# a\n");
    const before = captureAgentProtectedConfigSnapshot(root);

    const [file, ...args] = command;
    execFileSync(file, args, { cwd: root, stdio: "ignore" });

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([changed]);
  });
});
