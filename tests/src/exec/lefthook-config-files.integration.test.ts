import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LEFTHOOK_CONFIG_FILES } from "../../../src/shared/lefthook-config-files.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

// PJR-CVE5: 保護する名前の一覧を、入っている lefthook が実際に読む名前と突き合わせる。lefthook を
// 更新して読む名前が増えたら、ここで落ちる。
const LEFTHOOK = resolve(import.meta.dirname, "../../../node_modules/.bin/lefthook");
const MAIN = "pre-commit:\n  commands:\n    noop:\n      run: 'true'\n";
const COMMAND = "echo ran > marker";

// 手元の LEFTHOOK=0 や CI の値で、hook の動きが変わらないようにする。
const env = gitEnvironment();
for (const name of Object.keys(env)) if (name.startsWith("LEFTHOOK")) delete env[name];
delete env.CI;

let root: string;

function write(path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content, "utf8");
}

function configText(path: string): string {
  if (path.endsWith(".toml")) return `[pre-commit.commands.probe]\nrun = "${COMMAND}"\n`;
  // JSON は YAML としても読めるため、拡張子の無い名前や知らない拡張子にも使う。
  return JSON.stringify({ "pre-commit": { commands: { probe: { run: COMMAND } } } });
}

function clear(): void {
  for (const name of readdirSync(root)) {
    if (name !== ".git") rmSync(join(root, name), { recursive: true, force: true });
  }
}

function runsProbe(): boolean {
  spawnSync(LEFTHOOK, ["run", "pre-commit", "--force"], {
    cwd: root,
    env,
    stdio: "ignore",
  });
  return existsSync(join(root, "marker"));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-lefthook-config-"));
  execFileSync("git", ["init", "-q"], { cwd: root, env });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("configuration files read by the installed lefthook", () => {
  it("runs a command in lefthook-local.yml on git commit without changing lefthook.yml", () => {
    write("lefthook.yml", MAIN);
    execFileSync(LEFTHOOK, ["install"], { cwd: root, env, stdio: "ignore" });
    write("lefthook-local.yml", configText("lefthook-local.yml"));
    execFileSync("git", ["add", "lefthook.yml"], { cwd: root, env });
    const identity = ["-c", "user.name=test", "-c", "user.email=test@example.com"];
    const commit = spawnSync("git", [...identity, "commit", "-m", "test"], {
      cwd: root,
      env: { ...env, LEFTHOOK_BIN: LEFTHOOK },
      encoding: "utf8",
    });

    expect(commit.status, commit.stdout + commit.stderr).toBe(0);
    expect(existsSync(join(root, "marker"))).toBe(true);
  });

  it("reads no name outside the protected list", () => {
    const stems = ["lefthook", ".lefthook", "lefthook-local", ".lefthook-local"];
    const directories = ["", ".config/", ".lefthook/", ".lefthook-local/", ".github/", "config/"];
    const extensions = [".yml", ".yaml", ".json", ".jsonc", ".toml"];
    const otherExtensions = ["", ".json5", ".hcl", ".ini", ".env", ".properties"];
    const candidates = [
      ...directories.flatMap((directory) =>
        stems.flatMap((stem) => extensions.map((extension) => `${directory}${stem}${extension}`)),
      ),
      ...["", ".config/"].flatMap((directory) =>
        stems.flatMap((stem) =>
          otherExtensions.map((extension) => `${directory}${stem}${extension}`),
        ),
      ),
    ];
    const read = new Set<string>();
    for (const path of candidates) {
      // 主の設定として読む名前は単独で、手元の設定として読む名前は同じ置き場の主の設定に並べて試す。
      const mains = [undefined, "lefthook.yml", ".lefthook.yml", ".config/lefthook.yml"].filter(
        (main) => main !== path,
      );
      for (const main of mains) {
        clear();
        if (main) write(main, MAIN);
        write(path, configText(path));
        if (!runsProbe()) continue;
        read.add(path);
        break;
      }
    }

    expect([...read].sort()).toEqual([...LEFTHOOK_CONFIG_FILES].sort());
  }, 300_000);
});
