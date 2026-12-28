import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ChangeScopeGate,
  inferChangeScope,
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
