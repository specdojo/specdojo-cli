import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  ChangeScopeGate,
  inferChangeScope,
  listGitRefNames,
  type ChangeScopeLease,
} from "../../../../src/exec/run/change-scope.js";
import { gitEnvironment } from "../../../../src/shared/git-environment.js";

describe("change scope across joined run processes", () => {
  it("excludes gitignored derived lists outside generated directories", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-scope-ignored-"));
    try {
      execFileSync("git", ["init", "--quiet", root], { env: gitEnvironment() });
      writeFileSync(join(root, ".gitignore"), "derived-list.md\n");
      expect(
        inferChangeScope({
          projectId: "test",
          repoRoot: root,
          targets: ["derived-list.md", "src/new.ts"],
          text: "`derived-list.md` を再生成する。",
        }),
      ).toEqual({ paths: ["project:src/new.ts"], unknown: false });
      expect(
        inferChangeScope({
          projectId: "test",
          repoRoot: root,
          targets: ["derived-list.md"],
        }),
      ).toEqual({ paths: [], unknown: true });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("excludes local and remote-tracking refs unless a same-named path exists", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-scope-refs-"));
    try {
      const git = (...args: string[]) =>
        execFileSync("git", args, { cwd: root, env: gitEnvironment() });
      git("init", "--quiet");
      git("commit", "--quiet", "--allow-empty", "-m", "init");
      git("branch", "feature/prj-0001/foo");
      git("branch", "feature/release.md");
      git("branch", "feature/existing");
      git("branch", "feature/existing.md");
      git("update-ref", "refs/remotes/upstream/feature/remote.md", "HEAD");
      git("tag", "v0.10.0");
      mkdirSync(join(root, "feature/existing"), { recursive: true });
      writeFileSync(join(root, "feature/existing.md"), "content\n");
      expect(
        inferChangeScope({
          projectId: "test",
          repoRoot: root,
          text: [
            "`feature/prj-0001/foo` と `v0.10.0` と `feature/release.md` で `src/run.ts` を直す。",
            "`upstream/feature/remote.md` と `feature/remote.md` も使う。",
            "feature/release.md と upstream/feature/remote.md と feature/remote.md の説明。",
            "`feature/existing` と `feature/existing.md` と `feature/new` を直す。",
          ],
        }),
      ).toEqual({
        paths: [
          "project:feature/existing",
          "project:feature/existing.md",
          "project:feature/new",
          "project:src/run.ts",
        ],
        unknown: false,
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("ignores refs that only a declared repository has, so two items do not block each other", async () => {
    const base = mkdtempSync(join(tmpdir(), "specdojo-scope-product-refs-"));
    const project = join(base, "project");
    const app = join(base, "app");
    const leases: ChangeScopeLease[] = [];
    try {
      const git = (cwd: string, ...args: string[]) =>
        execFileSync("git", args, { cwd, env: gitEnvironment() });
      for (const root of [project, app]) {
        mkdirSync(root);
        git(root, "init", "--quiet");
        git(root, "commit", "--quiet", "--allow-empty", "-m", "init");
      }
      const branches = [
        "feature/next-0230",
        "hotfix/0.22.4",
        "feature/in-app",
        "feature/in-project",
      ];
      for (const branch of branches) git(app, "branch", branch);
      git(app, "tag", "release/v1.0.md");
      mkdirSync(join(app, "feature/in-app"), { recursive: true });
      mkdirSync(join(project, "feature/in-project"), { recursive: true });
      mkdirSync(join(project, ".specdojo"));
      const repos = [
        { name: "missing", path: "../missing" },
        { name: "app", path: "../app" },
      ];
      writeFileSync(
        join(project, ".specdojo/specdojo.config.json"),
        JSON.stringify({ version: 1, projects: { test: { repos } } }),
      );
      const gitRefNames = vi.fn(listGitRefNames);
      const infer = (text: string) =>
        inferChangeScope({ projectId: "test", repoRoot: project, gitRefNames, text });

      const mention = "`feature/next-0230` と `hotfix/0.22.4` と `release/v1.0.md` を使い、";
      const first = infer(`${mention}\`src/first.ts\` を直す。`);
      expect(first).toEqual({ paths: ["project:src/first.ts"], unknown: false });
      // Each available repository is listed once; the one that is not cloned is skipped.
      expect(gitRefNames.mock.calls).toEqual([[project], [app]]);

      const gate = new ChangeScopeGate(join(base, "execution"));
      const lease = await gate.acquire("PJR-FIRST", first);
      leases.push(lease);
      await lease.finish(false);
      const second = await gate.tryAcquire("PJR-SECOND", infer(`${mention}\`src/second.ts\``));
      expect(second).not.toBeNull();
      leases.push(second!);

      // A same-named path in either repository keeps the word, and so does a word that is no ref.
      expect(infer("`feature/in-app` と `feature/in-project` と `feature/unknown`").paths).toEqual([
        "project:feature/in-app",
        "project:feature/in-project",
        "project:feature/unknown",
      ]);

      // No refs are listed while every word is an existing path of the project.
      gitRefNames.mockClear();
      infer("`feature/in-project` を直す。");
      expect(gitRefNames).not.toHaveBeenCalled();
    } finally {
      for (const lease of leases) await lease.finish(true);
      rmSync(base, { recursive: true, force: true });
    }
  });

  it(
    "atomically reserves overlapping scope across processes and waits for integration",
    { timeout: 30_000 },
    async () => {
      const execution = mkdtempSync(join(tmpdir(), "specdojo-joined-scope-"));
      const module = pathToFileURL(
        resolve(__dirname, "../../../../src/exec/run/change-scope.ts"),
      ).href;
      let child: ChildProcess | undefined;
      const leases: ChangeScopeLease[] = [];
      try {
        child = spawn(
          process.execPath,
          [
            "--import",
            "tsx",
            "--input-type=module",
            "-e",
            `
        import { ChangeScopeGate } from ${JSON.stringify(module)};
        const gate = new ChangeScopeGate(${JSON.stringify(execution)});
        const lease = await gate.acquire("PJR-ED0K", { paths: ["project:src/exec/run"], unknown: false });
        process.stdout.write("reserved\\n");
        await new Promise(resolve => process.stdin.once("data", resolve));
        await lease.finish(true);
      `,
          ],
          { stdio: ["pipe", "pipe", "pipe"] },
        );
        const output = await Promise.race([
          once(child.stdout!, "data").then(([chunk]) => String(chunk)),
          once(child, "exit").then(([code]) => {
            throw new Error(`scope holder exited early: ${code}`);
          }),
        ]);
        expect(output).toContain("reserved");
        const gate = new ChangeScopeGate(execution);
        const scope = { paths: ["project:src/exec/run/lifecycle-commands.ts"], unknown: false };
        expect(await gate.tryAcquire("PJR-1GCD", scope)).toBeNull();
        leases.push(
          await gate.acquire("PJR-INDEPENDENT", { paths: ["project:src/catalog"], unknown: false }),
        );
        const exited = once(child, "exit");
        child.stdin!.end("integrated\n");
        expect((await exited)[0]).toBe(0);
        const second = await gate.acquire("PJR-1GCD", scope);
        leases.push(second);
        expect(second.waits).toMatchObject([
          { blocker: "PJR-ED0K", overlap: expect.stringContaining("src/exec/run") },
        ]);
      } finally {
        child?.kill();
        for (const lease of leases) await lease.finish(true);
        rmSync(execution, { recursive: true, force: true });
      }
    },
  );
});
