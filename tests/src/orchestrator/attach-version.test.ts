import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import {
  createAttachVersionProbe,
  readAttachVersion,
} from "../../../src/orchestrator/attach-version.js";

const directories: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  for (const dir of directories.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function installation(version: string): string {
  const dir = mkdtempSync(join(tmpdir(), "attach-version-"));
  directories.push(dir);
  mkdirSync(join(dir, "dist/orchestrator"), { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "specdojo", version }));
  writeFileSync(join(dir, "dist/specdojo.js"), "// entry");
  writeFileSync(join(dir, "dist/orchestrator/attach-watch-process.js"), "// watch");
  return dir;
}
function probeFor(root: string) {
  return createAttachVersionProbe({ packagePath: join(root, "package.json"), extension: ".js" });
}
it("ignores other installs in cwd node_modules and PATH, including link replacement", () => {
  const own = installation("0.19.0");
  const other = installation("0.18.0");
  const project = installation("0");
  mkdirSync(join(project, "node_modules"));
  const link = join(project, "node_modules/specdojo");
  symlinkSync(other, link);
  mkdirSync(join(project, "bin"));
  symlinkSync(join(other, "dist/specdojo.js"), join(project, "bin/specdojo"));
  vi.spyOn(process, "cwd").mockReturnValue(project);
  vi.stubEnv("PATH", join(project, "bin"));
  const probe = probeFor(own);
  expect(probe()).toBeUndefined();
  writeFileSync(
    join(other, "package.json"),
    JSON.stringify({ name: "specdojo", version: "0.20.0" }),
  );
  rmSync(link);
  symlinkSync(installation("0.21.0"), link);
  for (let i = 0; i < 3; i++) expect(probe()).toBeUndefined();
});
it.each(["dist/specdojo.js", "dist/orchestrator/attach-watch-process.js", "package.json"])(
  "reports own %s update once before and after watch restarts",
  (file) => {
    const own = installation("0.19.0");
    const probe = probeFor(own);
    expect(probe()).toBeUndefined();
    const versionChange = file === "package.json";
    writeFileSync(
      join(own, file),
      versionChange
        ? JSON.stringify({ name: "specdojo", version: "0.20.0" })
        : "// rebuilt with the same package version",
    );
    const updates = [];
    // 子の差し替え前に繰り返し確認しても通知は増えない。
    for (let i = 0; i < 3; i++) {
      const update = probe();
      if (update) {
        updates.push(update);
      }
    }
    expect(probeFor(own)()).toBeUndefined();
    expect(updates).toEqual([
      {
        before: "0.19.0",
        after: versionChange ? "0.20.0" : "0.19.0",
        modulePath: join(own, "dist/orchestrator/attach-watch-process.js"),
        fingerprint: readAttachVersion(join(own, "package.json")).fingerprint,
      },
    ]);
  },
);
it("keeps watching the own package through an incomplete rebuild", () => {
  const own = installation("0.19.0");
  const probe = probeFor(own);
  rmSync(join(own, "dist/specdojo.js"));
  expect(probe()).toBeUndefined();
  writeFileSync(join(own, "dist/specdojo.js"), "// rebuilt and ready");
  expect(probe()).toMatchObject({ before: "0.19.0", after: "0.19.0" });
  expect(probeFor(own)()).toBeUndefined();
});

it("advances the baseline for successive rebuilds and version changes", () => {
  const own = installation("0.19.0");
  const probe = probeFor(own);
  writeFileSync(join(own, "dist/specdojo.js"), "// first rebuild");
  const first = probe();
  expect(first).toMatchObject({ before: "0.19.0", after: "0.19.0" });
  expect(probe()).toBeUndefined();
  writeFileSync(join(own, "package.json"), JSON.stringify({ version: "0.19.1" }));
  const second = probe();
  expect(second).toMatchObject({ before: "0.19.0", after: "0.19.1" });
  expect(second?.fingerprint).not.toBe(first?.fingerprint);
  expect(probe()).toBeUndefined();
  writeFileSync(join(own, "package.json"), JSON.stringify({ version: "0.19.2" }));
  expect(probe()).toMatchObject({ before: "0.19.1", after: "0.19.2" });
  expect(probe()).toBeUndefined();
});
