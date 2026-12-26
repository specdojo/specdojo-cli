import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { runInit } from "../../../src/init/init.js";
import { npmExecutable, spawnInvocation } from "../../../src/shared/platform-spawn.js";

// 実物の npm を、通信の要らない手元の registry（別のプロセス）に向けて流す。`npm ci --dry-run` は
// post-create.sh の `npm ci` と同じく、package.json と合わない lock を EUSAGE で拒む。
const REGISTRY = `
const http = require("node:http");
const versions = {
  "@slidev/cli": "53.0.1", "prettier-plugin-slidev": "1.0.5", prettier: "3.99.0",
  lefthook: "2.99.0", "markdownlint-cli": "0.50.1",
};
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.slice(1));
  const version = versions[name];
  if (!version) { res.statusCode = 404; res.end("{}"); return; }
  const tarball = "http://127.0.0.1:" + server.address().port + "/" + name + "/-/x.tgz";
  const integrity = "sha512-" + Buffer.alloc(64).toString("base64");
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ name, "dist-tags": { latest: version },
    versions: { [version]: { name, version, dist: { tarball, integrity } } } }));
});
server.listen(0, "127.0.0.1", () => console.log(server.address().port));
`;

const originalCwd = process.cwd();
let registry: ChildProcess;
let registryUrl: string;
let repo: string;
let output: string[];

beforeAll(async () => {
  registry = spawn(process.execPath, ["-e", REGISTRY], { stdio: ["ignore", "pipe", "inherit"] });
  const [port] = (await once(registry.stdout!, "data")) as [Buffer];
  registryUrl = `http://127.0.0.1:${port.toString().trim()}/`;
});

afterAll(() => {
  registry.kill();
});

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "specdojo-init-lockfile-"));
  mkdirSync(join(repo, ".git"));
  writeJson("package.json", { name: "fixture", version: "1.0.0" });
  writeJson("package-lock.json", {
    name: "fixture",
    version: "1.0.0",
    lockfileVersion: 3,
    requires: true,
    packages: { "": { name: "fixture", version: "1.0.0" } },
  });
  useRegistry(registryUrl);
  output = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  process.chdir(repo);
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  rmSync(repo, { recursive: true, force: true });
});

function writeJson(file: string, value: unknown): void {
  writeFileSync(join(repo, file), `${JSON.stringify(value, null, 2)}\n`);
}

function useRegistry(url: string): void {
  writeFileSync(
    join(repo, ".npmrc"),
    `registry=${url}\ncache=${join(repo, ".npm-cache").replaceAll("\\", "/")}\nfetch-retry-mintimeout=1\n`,
  );
}

function npmCi(): { status: number | null; stderr: string } {
  const invocation = spawnInvocation(npmExecutable(), ["ci", "--dry-run", "--no-audit"]);
  return spawnSync(invocation.command, invocation.args, {
    cwd: repo,
    encoding: "utf8",
    ...invocation.options,
  });
}

describe("npm ci right after init", () => {
  it.each([
    { name: "minimal", options: { devcontainer: true, devcontainerPreset: "minimal" } },
    { name: "recommended", options: { devcontainer: true, devcontainerPreset: "recommended" } },
    { name: "full", options: { devcontainer: true, devcontainerPreset: "full" } },
    { name: "--slidev", options: { slidev: true } },
    { name: "--lefthook", options: { lefthook: true } },
  ])("succeeds with $name", async ({ options }) => {
    await runInit({ yes: true, provider: "none", ...options });
    const result = npmCi();
    expect(result.stderr).not.toContain("EUSAGE");
    expect(result.status).toBe(0);
    expect(output.join("")).not.toContain("npm install を実行し、package-lock.json");
  });

  it("keeps the lock and names the command when the registry is unreachable", async () => {
    useRegistry("http://127.0.0.1:1/");
    const before = readFileSync(join(repo, "package-lock.json"), "utf8");
    await runInit({ yes: true, provider: "none", devcontainer: true, devcontainerPreset: "full" });
    expect(readFileSync(join(repo, "package-lock.json"), "utf8")).toBe(before);
    expect(output.at(-1)).toContain("1. ホストで npm install を実行し");

    // 通信が戻っても lock は合わないまま。init を流し直すと合う。
    useRegistry(registryUrl);
    expect(npmCi().stderr).toContain("EUSAGE");
    await runInit({ yes: true, provider: "none", slidev: true });
    expect(npmCi().status).toBe(0);
  });
});
