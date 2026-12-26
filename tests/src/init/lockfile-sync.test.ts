import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runInit, type InitOptions } from "../../../src/init/init.js";
import type { LockfileNpmResult } from "../../../src/init/lockfile-sync.js";

type Manifest = { devDependencies?: Record<string, string> };
type Lock = { packages: Record<string, Record<string, unknown>> };

const originalCwd = process.cwd();
const existing = { version: "1.0.0", resolved: "https://registry/a.tgz", integrity: "sha512-a" };
let repo: string;
let output: string[];

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "specdojo-lockfile-sync-"));
  mkdirSync(join(repo, ".git"));
  writeJson("package.json", { name: "fixture", dependencies: { a: "^1.0.0" } });
  writeJson("package-lock.json", {
    lockfileVersion: 3,
    packages: { "": { dependencies: { a: "^1.0.0" } }, "node_modules/a": existing },
  });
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

function read(file: string): string {
  return readFileSync(join(repo, file), "utf8");
}

/** npm の代わりに、package.json の依存を lock へ足す。 */
function lockAdditions(edit?: (lock: Lock) => void): LockfileNpmResult {
  const manifest = JSON.parse(read("package.json")) as Manifest;
  const lock = JSON.parse(read("package-lock.json")) as Lock;
  lock.packages[""].devDependencies = manifest.devDependencies;
  for (const name of Object.keys(manifest.devDependencies ?? {})) {
    lock.packages[`node_modules/${name}`] ??= { version: "9.0.0" };
  }
  edit?.(lock);
  writeJson("package-lock.json", lock);
  return { ok: true };
}

async function init(
  options: InitOptions,
  runLockfileNpm: (root: string) => LockfileNpmResult,
): Promise<string> {
  await runInit(
    { yes: true, provider: "none", kataLocale: "en", ...options },
    { runLockfileNpm: vi.fn(runLockfileNpm) },
  );
  return output.join("");
}

const NEXT_STEP = "  1. Run npm install on the host";
const unexpectedNpm = (): never => {
  throw new Error("npm must not run");
};

describe("init and package-lock.json", () => {
  it.each<{ options: InitOptions; added: number }>([
    { options: { devcontainer: true, devcontainerPreset: "full" }, added: 3 },
    { options: { slidev: true }, added: 3 },
    { options: { lefthook: true }, added: 3 },
    { options: { slidev: true, lefthook: true }, added: 5 },
  ])("adds the new dependencies with $options and reports it", async ({ options, added }) => {
    const text = await init(options, () => lockAdditions());
    expect(text).toContain(`Updated: package-lock.json (added ${added} entries`);
    expect(text).not.toContain(NEXT_STEP);
    const lock = JSON.parse(read("package-lock.json")) as Lock;
    expect(lock.packages["node_modules/a"]).toEqual(existing);

    // 2 回目は lock が合っているため、npm を流さない。
    await init(options, unexpectedNpm);
  });

  it.each<InitOptions>([
    { devcontainer: true, devcontainerPreset: "minimal" },
    { devcontainer: true, devcontainerPreset: "recommended" },
    { devcontainer: true, devcontainerPreset: "full", slidev: false },
  ])("does not touch the lock with %o", async (options) => {
    const before = read("package-lock.json");
    await init(options, unexpectedNpm);
    expect(read("package-lock.json")).toBe(before);
  });

  it("creates no lock when there is none", async () => {
    rmSync(join(repo, "package-lock.json"));
    await init({ slidev: true }, unexpectedNpm);
    expect(existsSync(join(repo, "package-lock.json"))).toBe(false);
  });

  it.each<{ name: string; npm: () => LockfileNpmResult; reason: string }>([
    {
      name: "npm fails",
      npm: () => ({ ok: false, reason: "code ENOTFOUND" }),
      reason: "ENOTFOUND",
    },
    {
      name: "an existing version would change",
      npm: () => lockAdditions((lock) => (lock.packages["node_modules/a"].version = "1.1.0")),
      reason: "1 existing entries (node_modules/a)",
    },
    {
      name: "an existing entry would disappear",
      npm: () => lockAdditions((lock) => delete lock.packages["node_modules/a"]),
      reason: "1 existing entries (node_modules/a)",
    },
    { name: "npm adds nothing", npm: () => ({ ok: true }), reason: "did not add" },
  ])("restores the lock and guides the user when $name", async ({ npm, reason }) => {
    const before = read("package-lock.json");
    const text = await init({ slidev: true }, npm);
    expect(read("package-lock.json")).toBe(before);
    expect(text).toContain("Warning: left package-lock.json unchanged");
    expect(text).toContain(reason);
    expect(output.at(-1)).toContain(NEXT_STEP);
  });

  it("leaves a lockfileVersion 1 lock to the user", async () => {
    writeJson("package-lock.json", { lockfileVersion: 1, dependencies: { a: existing } });
    const before = read("package-lock.json");
    const text = await init({ slidev: true }, unexpectedNpm);
    expect(read("package-lock.json")).toBe(before);
    expect(text).toContain("lockfileVersion 1");
    expect(output.at(-1)).toContain(NEXT_STEP);
  });

  it("only announces the update in a dry run", async () => {
    const before = read("package-lock.json");
    const text = await init({ slidev: true, dryRun: true }, unexpectedNpm);
    expect(read("package-lock.json")).toBe(before);
    expect(text).toContain("[dry-run] would update: package-lock.json");
  });

  it("keeps the bytes of package.json when npm rewrites it", async () => {
    let written = "";
    await init({ slidev: true }, () => {
      written = read("package.json");
      const result = lockAdditions();
      writeFileSync(join(repo, "package.json"), JSON.stringify(JSON.parse(written)));
      return result;
    });
    expect(read("package.json")).toBe(written);
  });
});
