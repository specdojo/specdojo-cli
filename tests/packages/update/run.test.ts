import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Command } from "../../../packages/update/src/package-manager.js";
import {
  EXIT_FAILED,
  EXIT_OK,
  EXIT_STOPPED,
  runUpdate,
  type UpdateDeps,
  type UpdateOptions,
} from "../../../packages/update/src/run.js";

const repositoryRoot = path.resolve(import.meta.dirname, "../../..");
const NOTICE = "register-sync-removal-0-19";
const step = (n: number): string => `prj-0001:${NOTICE}#${n}`;

let base: string;
let repo: string;
let packageRoot: string;

function write(filePath: string, content: string): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function writeJson(filePath: string, value: unknown): void {
  write(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function installedManifest(version: string): void {
  writeJson(path.join(repo, "node_modules/specdojo/package.json"), {
    name: "specdojo",
    version,
    bin: { specdojo: "dist/specdojo.js" },
  });
}

function configText(): string {
  return readFileSync(path.join(repo, ".specdojo/specdojo.config.json"), "utf8");
}

beforeEach(() => {
  base = mkdtempSync(path.join(tmpdir(), "specdojo-update-run-"));
  repo = path.join(base, "repo");
  packageRoot = path.join(base, "next/package");
  writeJson(path.join(repo, "package.json"), { devDependencies: { specdojo: "^0.18.0" } });
  write(path.join(repo, "package-lock.json"), "{}\n");
  installedManifest("0.18.0");
  writeJson(path.join(repo, ".specdojo/specdojo.config.json"), {
    projects: { "prj-0001": { base_path: "docs", register_sync: { enabled: true } } },
  });
  // 上げる先の版: register_sync のお知らせ（新しい形）だけを持つパッケージ。
  writeJson(path.join(packageRoot, "package.json"), { name: "specdojo", version: "0.19.0" });
  write(
    path.join(packageRoot, "CHANGELOG.md"),
    "# Changelog\n\n## [0.19.0] - 2026-12-24\n\n- Removed register_sync.\n\n## [0.18.0]\n\n- Old.\n",
  );
  mkdirSync(path.join(packageRoot, "templates/notices"), { recursive: true });
  copyFileSync(
    path.join(repositoryRoot, `templates/notices/${NOTICE}.yaml`),
    path.join(packageRoot, `templates/notices/${NOTICE}.yaml`),
  );
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

interface FakeDeps extends UpdateDeps {
  output: string[];
  commands: Command[];
  answers: string[];
  removed: string[];
}

function fakeDeps(
  overrides: { interactive?: boolean; answers?: string[]; exitCodes?: Record<string, number> } = {},
): FakeDeps {
  const deps: FakeDeps = {
    output: [],
    commands: [],
    answers: [...(overrides.answers ?? [])],
    removed: [],
    write: (text) => {
      deps.output.push(text);
    },
    ask: (question) => {
      deps.output.push(question);
      return Promise.resolve(deps.answers.shift() ?? "");
    },
    interactive: overrides.interactive ?? false,
    resolveRegistryVersion: (name, spec) =>
      Promise.resolve(name === "specdojo" && spec === "latest" ? "0.19.0" : spec),
    readTarballVersion: () => Promise.reject(new Error("no tarball")),
    materializePackage: () => Promise.resolve(packageRoot),
    makeTempDir: () => Promise.resolve(path.join(base, "next")),
    removeDir: (dir) => {
      deps.removed.push(dir);
      return Promise.resolve();
    },
    runCommand: (command) => {
      deps.commands.push(command);
      const key = label(command);
      const exitCode = overrides.exitCodes?.[key] ?? 0;
      // npm install で新しい版が入ったことにする。
      if (command.command === "npm" && exitCode === 0) installedManifest("0.19.0");
      return Promise.resolve(exitCode);
    },
  };
  return deps;
}

/** 流したコマンドを、specdojo のサブコマンドなら `specdojo ...` の形で返す。 */
function label(command: Command): string {
  if (command.command === process.execPath) {
    expect(command.args[0]).toBe(path.join(repo, "node_modules/specdojo/dist/specdojo.js"));
    return `specdojo ${command.args.slice(1).join(" ")}`;
  }
  return `${command.command} ${command.args.join(" ")}`;
}

function options(overrides: Partial<UpdateOptions> = {}): UpdateOptions {
  return { repoRoot: repo, dryRun: false, yes: true, done: [], ...overrides };
}

const ALL_MANUAL_DONE = [step(1), step(3), step(6)];

describe("runUpdate", () => {
  it("runs the steps in order: before installing, settings, install, after installing", async () => {
    const deps = fakeDeps();

    const outcome = await runUpdate(options({ done: ALL_MANUAL_DONE }), deps);

    expect(outcome.exitCode).toBe(EXIT_OK);
    expect(deps.commands.map(label)).toEqual([
      "specdojo register branch-merge --project prj-0001",
      "npm install --save-dev specdojo@^0.19.0",
      "specdojo register branch-push --project prj-0001 --dry-run",
      "specdojo update --files-only --no-interactive",
    ]);
    expect(outcome.completed).toEqual([
      step(1),
      step(2),
      step(3),
      step(4),
      "install",
      step(5),
      step(6),
      "distributed-files",
    ]);
    expect(JSON.parse(configText())).toEqual({
      projects: { "prj-0001": { base_path: "docs", sync: { enabled: true } } },
    });
    const text = deps.output.join("");
    expect(text).toContain("specdojo: 0.18.0 (installed) -> 0.19.0 (npm specdojo@latest)");
    expect(text).toContain("## [0.19.0] - 2026-12-24");
    expect(text).not.toContain("## [0.18.0]");
    expect(text).toContain("Done. Next steps:");
    expect(text).toContain("Restart the orchestrator");
    expect(text).toContain(
      "package.json, package-lock.json, .specdojo/specdojo.config.json, and the files updated",
    );
    expect(text).toContain(
      `Confirm (prj-0001: ${NOTICE}): \`npx specdojo config show --project prj-0001\` がエラーにならない。`,
    );
    expect(deps.removed).toEqual([path.join(base, "next")]);
  });

  it("changes nothing with --dry-run", async () => {
    const before = configText();
    const deps = fakeDeps();

    const outcome = await runUpdate(options({ dryRun: true, yes: false }), deps);

    expect(outcome.exitCode).toBe(EXIT_OK);
    expect(deps.commands).toEqual([]);
    expect(configText()).toBe(before);
    expect(readFileSync(path.join(repo, "package.json"), "utf8")).toContain('"^0.18.0"');
    const text = deps.output.join("");
    expect(text).toContain(
      `[${step(2)}] run: npx specdojo register branch-merge --project prj-0001`,
    );
    expect(text).toContain("[dry-run] Nothing was run and no files were changed.");
  });

  it("stops before a step done by hand even with --yes, and shows how to continue", async () => {
    const before = configText();
    const deps = fakeDeps();

    const outcome = await runUpdate(options(), deps);

    expect(outcome.exitCode).toBe(EXIT_STOPPED);
    expect(outcome.completed).toEqual([]);
    expect(deps.commands).toEqual([]);
    expect(configText()).toBe(before);
    const text = deps.output.join("");
    expect(text).toContain(`Stopped before step 1 [${step(1)}], which is done by hand:`);
    expect(text).toContain(`npx @specdojo/update --to 0.19.0 --done ${step(1)}`);
  });

  it("stops at the next step done by hand and carries the confirmed ones over", async () => {
    const deps = fakeDeps();

    const outcome = await runUpdate(options({ done: [step(1)] }), deps);

    expect(outcome.exitCode).toBe(EXIT_STOPPED);
    expect(outcome.completed).toEqual([step(1), step(2)]);
    expect(deps.commands.map(label)).toEqual(["specdojo register branch-merge --project prj-0001"]);
    expect(deps.output.join("")).toContain(
      `npx @specdojo/update --to 0.19.0 --done ${step(1)} --done ${step(3)}`,
    );
  });

  it("asks before running and for each step done by hand in a terminal", async () => {
    const deps = fakeDeps({ interactive: true, answers: ["y", "y", "y", "y"] });

    const outcome = await runUpdate(options({ yes: false }), deps);

    expect(outcome.exitCode).toBe(EXIT_OK);
    expect(deps.output.join("")).toContain("Run this plan? [y/N]: ");
    // 端末で確かめるときは、配った写しの確かめも対話のまま流す。
    expect(deps.commands.map(label).at(-1)).toBe("specdojo update --files-only");
  });

  it("does not run without --yes outside a terminal, or when the plan is declined", async () => {
    const quiet = fakeDeps();
    expect((await runUpdate(options({ yes: false }), quiet)).exitCode).toBe(EXIT_STOPPED);
    expect(quiet.output.join("")).toContain("Run again with --yes");

    const declined = fakeDeps({ interactive: true, answers: ["n"] });
    expect((await runUpdate(options({ yes: false }), declined)).exitCode).toBe(EXIT_STOPPED);
    expect(declined.commands).toEqual([]);
  });

  it("shows that nothing was installed when a step before installing fails", async () => {
    const before = configText();
    const deps = fakeDeps({
      exitCodes: { "specdojo register branch-merge --project prj-0001": 3 },
    });

    const outcome = await runUpdate(options({ done: ALL_MANUAL_DONE }), deps);

    expect(outcome.exitCode).toBe(EXIT_FAILED);
    expect(configText()).toBe(before);
    const text = deps.output.join("");
    expect(text).toContain(
      `Failed at step 2 [${step(2)}]: exit code 3: npx specdojo register branch-merge --project prj-0001`,
    );
    expect(text).toContain(
      "specdojo was not installed; it stays at 0.18.0 and package.json is unchanged.",
    );
    expect(text).toContain("The settings were not rewritten.");
    expect(text).toContain("Steps not run yet:");
  });

  it("shows how to go back to the previous version when installing fails", async () => {
    const deps = fakeDeps({ exitCodes: { "npm install --save-dev specdojo@^0.19.0": 1 } });

    const outcome = await runUpdate(options({ done: ALL_MANUAL_DONE }), deps);

    expect(outcome.exitCode).toBe(EXIT_FAILED);
    const text = deps.output.join("");
    expect(text).toContain("Failed at step 5 [install]");
    expect(text).toContain("Go back to specdojo 0.18.0: npm install --save-dev specdojo@^0.18.0");
    expect(text).toContain(
      "The settings were rewritten. Restore them with: git checkout -- .specdojo/specdojo.config.json",
    );
    expect(text).toContain("The specdojo commands listed above are not undone");
  });

  it("shows how to go back when a step after installing fails", async () => {
    const deps = fakeDeps({
      exitCodes: { "specdojo register branch-push --project prj-0001 --dry-run": 1 },
    });

    const outcome = await runUpdate(options({ done: ALL_MANUAL_DONE }), deps);

    expect(outcome.exitCode).toBe(EXIT_FAILED);
    expect(outcome.completed).toContain("install");
    expect(deps.output.join("")).toContain(
      "Go back to specdojo 0.18.0: npm install --save-dev specdojo@^0.18.0",
    );
  });

  it("keeps going with a warning when checking the distributed files fails", async () => {
    const deps = fakeDeps({
      exitCodes: { "specdojo update --files-only --no-interactive": 1 },
    });

    const outcome = await runUpdate(options({ done: ALL_MANUAL_DONE }), deps);

    expect(outcome.exitCode).toBe(EXIT_OK);
    expect(deps.output.join("")).toContain(
      "WARN: checking the distributed files ended with exit code 1.",
    );
  });

  it("stops the settings edit when register_sync.branch has no single replacement", async () => {
    writeJson(path.join(repo, ".specdojo/specdojo.config.json"), {
      projects: { "prj-0001": { register_sync: { enabled: true, branch: "custom" } } },
    });
    const before = configText();
    const deps = fakeDeps();

    const outcome = await runUpdate(options({ done: ALL_MANUAL_DONE }), deps);

    expect(outcome.exitCode).toBe(EXIT_FAILED);
    expect(configText()).toBe(before);
    expect(deps.output.join("")).toContain(
      "projects.prj-0001.register_sync.branch is present. register_sync.branch has no single replacement.",
    );
    expect(deps.commands.map(label)).toEqual(["specdojo register branch-merge --project prj-0001"]);
  });

  it("refuses when the migration must be finished with an older version", async () => {
    installedManifest("0.19.0");
    const deps = fakeDeps({});
    deps.resolveRegistryVersion = () => Promise.resolve("0.19.1");
    writeJson(path.join(packageRoot, "package.json"), { name: "specdojo", version: "0.19.1" });

    const outcome = await runUpdate(options({ done: ALL_MANUAL_DONE }), deps);

    expect(outcome.exitCode).toBe(EXIT_FAILED);
    expect(deps.commands).toEqual([]);
    expect(deps.output.join("")).toContain("Cannot run this plan:");
  });

  it("only checks the distributed files when nothing applies and the version is current", async () => {
    installedManifest("0.19.0");
    writeJson(path.join(repo, ".specdojo/specdojo.config.json"), {
      projects: { "prj-0001": { sync: { enabled: true } } },
    });
    // 版を変えないときは、入っている版のお知らせを読む。
    mkdirSync(path.join(repo, "node_modules/specdojo/templates/notices"), { recursive: true });
    const deps = fakeDeps();

    const outcome = await runUpdate(options(), deps);

    expect(outcome.exitCode).toBe(EXIT_OK);
    expect(deps.commands.map(label)).toEqual(["specdojo update --files-only --no-interactive"]);
    expect(deps.removed).toEqual([]);
  });
});
