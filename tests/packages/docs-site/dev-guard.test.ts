import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  acceptsExternalConnections,
  isVulnerableVite,
} from "../../../packages/docs-site/src/dev-guard.mjs";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function write(file: string, content: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

// bin を写し、VitePress を「引数を出力して終わる」偽物にする。サーバは起動しない。
function fixture(viteVersion?: string): string {
  const root = mkdtempSync(path.join(tmpdir(), "docs-site-dev-guard-"));
  roots.push(root);
  write(path.join(root, "package.json"), JSON.stringify({ type: "module" }));
  for (const file of ["bin/specdojo-docs-site.js", "src/dev-guard.mjs"]) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    copyFileSync(path.resolve("packages/docs-site", file), path.join(root, file));
  }
  const vitepress = path.join(root, "node_modules/vitepress");
  write(path.join(vitepress, "package.json"), JSON.stringify({ name: "vitepress" }));
  write(path.join(vitepress, "bin/vitepress.js"), 'console.log("STARTED");\n');
  if (viteVersion) {
    write(
      path.join(root, "node_modules/vite/package.json"),
      JSON.stringify({ name: "vite", version: viteVersion }),
    );
  }
  return root;
}

function run(root: string, ...args: string[]) {
  return spawnSync(process.execPath, [path.join(root, "bin/specdojo-docs-site.js"), ...args], {
    cwd: root,
    encoding: "utf8",
  });
}

describe("isVulnerableVite", () => {
  it.each([
    "4.0.0",
    "5.4.21",
    "6.4.5",
    "6.4.6-beta.0",
    "7.0.0",
    "7.3.7",
    "8.0.0",
    "8.1.6",
    "8.2.0",
    "8.2.4",
    "8.3.0",
    "8.3.6",
  ])("%s は脆弱", (version) => {
    expect(isVulnerableVite(version)).toBe(true);
  });

  it.each(["3.2.11", "6.4.6", "6.4.7", "7.3.8", "8.1.7", "8.2.5", "8.3.7", "8.4.0", "9.0.0"])(
    "%s は対象外",
    (version) => {
      expect(isVulnerableVite(version)).toBe(false);
    },
  );

  it("読み取れない版は判定しない", () => {
    expect(isVulnerableVite(undefined)).toBeUndefined();
    expect(isVulnerableVite("latest")).toBeUndefined();
  });
});

describe("acceptsExternalConnections", () => {
  it.each([
    ["--host"],
    ["--host", "--port", "5173"],
    ["--host", "0.0.0.0"],
    ["--host=0.0.0.0"],
    ["--host="],
    ["--host", "0"],
    ["--host", "::"],
    ["--host=192.168.1.10"],
    ["--host", "example.local"],
    ["--host", "127.example.com"],
    ["--host", "127.0.0.1", "--host", "127.0.0.1"],
    ["--host", "--port", "5173", "--host", "0.0.0.0"],
  ])("外部を受け付ける: %s %s %s %s %s", (...args) => {
    expect(acceptsExternalConnections(args)).toBe(true);
  });

  it.each([
    [],
    ["--port", "5173"],
    ["--no-host"],
    ["--host", "localhost"],
    ["--host=LOCALHOST"],
    ["--host", "127.0.0.1"],
    ["--host=127.10.20.30"],
    ["--host", "::1"],
    ["--host=[::1]"],
    ["--host", "0:0:0:0:0:0:0:1"],
    ["--", "--host"],
  ])("自分の端末だけ: %s %s", (...args) => {
    expect(acceptsExternalConnections(args)).toBe(false);
  });
});

describe("specdojo-docs-site dev", () => {
  it("脆弱な Vite のまま外部へ公開する指定は、起動の前に止める", () => {
    const result = run(fixture("5.4.21"), "dev", ".", "--host", "0.0.0.0", "--port", "5173");

    expect(result.status).toBe(1);
    expect(result.stdout).not.toContain("STARTED");
    expect(result.stderr).toContain("Vite 5.4.21");
    expect(result.stderr).toContain("GHSA-p4f5-76q4-ffq7");
    expect(result.stderr).toContain('"vite": "^6.4.6"');
    expect(result.stderr).toContain("--host 127.0.0.1");
  });

  it("workspace の指定を省いても止める", () => {
    const result = run(fixture("5.4.21"), "dev", "--host");

    expect(result.status).toBe(1);
    expect(result.stdout).not.toContain("STARTED");
  });

  it("Vite の版が分からないときは外部への公開を止める", () => {
    const result = run(fixture(), "dev", ".", "--host");

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("could not be determined");
  });

  it.each([
    ["修正済みの版で外部へ公開する", "6.4.6", ["dev", ".", "--host"]],
    ["脆弱な版でも待ち受けを指定しない", "5.4.21", ["dev", "."]],
    ["脆弱な版でも自分の端末だけで待ち受ける", "5.4.21", ["dev", ".", "--host", "localhost"]],
    ["build は判定しない", "5.4.21", ["build", ".", "--host"]],
    ["preview は判定しない", "5.4.21", ["preview", ".", "--host"]],
  ])("%s ときは起動する", (_label, version, args) => {
    const result = run(fixture(version), ...args);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("STARTED");
  });
});
