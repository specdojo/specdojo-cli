import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import {
  createAttachVersionProbe,
  resolveAttachPackage,
} from "../../../src/orchestrator/attach-version.js";

const directories: string[] = [];
afterEach(() => {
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
it("detects package replacement and an equal-version rebuild, retrying an incomplete build", () => {
  const old = installation("0.18.0");
  const next = installation("0.19.0");
  let current = old;
  const probe = createAttachVersionProbe({
    packagePath: join(old, "package.json"),
    extension: ".js",
    resolvePackage: () => join(current, "package.json"),
  });
  expect(probe()).toBeUndefined();
  writeFileSync(join(old, "dist/specdojo.js"), "// rebuilt entry with same version");
  expect(probe()).toMatchObject({ before: "0.18.0", after: "0.18.0" });
  current = next;
  rmSync(join(next, "dist/specdojo.js"));
  expect(probe()).toBeUndefined();
  writeFileSync(join(next, "dist/specdojo.js"), "// ready");
  expect(probe()).toMatchObject({
    before: "0.18.0",
    after: "0.19.0",
    modulePath: join(next, "dist/orchestrator/attach-watch-process.js"),
  });
  const restarted = createAttachVersionProbe({
    packagePath: join(next, "package.json"),
    extension: ".js",
    resolvePackage: () => join(current, "package.json"),
  });
  expect(restarted()).toBeUndefined();
});
it("resolves a replaced local package symlink without a module cache", () => {
  const first = installation("1");
  const second = installation("2");
  const project = installation("0");
  mkdirSync(join(project, "node_modules"));
  const link = join(project, "node_modules/specdojo");
  symlinkSync(first, link);
  expect(resolveAttachPackage(project, "")).toBe(join(first, "package.json"));
  rmSync(link);
  symlinkSync(second, link);
  expect(resolveAttachPackage(project, "")).toBe(join(second, "package.json"));
});
