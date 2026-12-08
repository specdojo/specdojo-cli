import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  KATA_STAGING_DIR_NAME,
  isStagingSkippedFile,
  stageBundledKata,
} from "../../../packages/docs-site/.vitepress/kata-staging.js";

describe("docs-site kata staging", () => {
  const originalPackageRoot = process.env.SPECDOJO_PACKAGE_ROOT;
  let root: string | undefined;

  afterEach(() => {
    if (originalPackageRoot === undefined) delete process.env.SPECDOJO_PACKAGE_ROOT;
    else process.env.SPECDOJO_PACKAGE_ROOT = originalPackageRoot;
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  it("core の直下文書だけをステージし authority サブディレクトリを除外する", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-kata-staging-"));
    const workspaceRoot = join(root, "workspace");
    const packageRoot = join(root, "package");
    const corePath = "docs/ja/specdojo/rulebooks/core-rulebook.md";
    const userPath = "docs/ja/specdojo/rulebooks/customer/user-rulebook.md";
    mkdirSync(join(workspaceRoot, ".specdojo"), { recursive: true });
    for (const relativePath of [corePath, userPath]) {
      const absolutePath = join(packageRoot, relativePath);
      mkdirSync(join(absolutePath, ".."), { recursive: true });
      writeFileSync(absolutePath, relativePath, "utf8");
    }
    process.env.SPECDOJO_PACKAGE_ROOT = packageRoot;

    const result = stageBundledKata(workspaceRoot);

    expect(result.staged).toBe(1);
    expect(existsSync(join(workspaceRoot, KATA_STAGING_DIR_NAME, corePath))).toBe(true);
    expect(existsSync(join(workspaceRoot, KATA_STAGING_DIR_NAME, userPath))).toBe(false);
    expect(result.stagingRoot).toBe(join(workspaceRoot, ".vitepress/kata-staging"));
    expect(existsSync(join(workspaceRoot, "specdojo-kata-staging"))).toBe(false);
  });

  it("利用側 docs と同梱文書を重ね、eject・編集・削除・再起動を反映する", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-kata-staging-"));
    const workspace = join(root, "workspace");
    const bundled = join(root, "package");
    const relative = "docs/ja/specdojo/rulebooks/core-rulebook.md";
    const local = join(workspace, relative);
    const project = join(workspace, "docs/ja/projects/example.md");
    for (const directory of [
      join(local, ".."),
      join(project, ".."),
      join(bundled, relative, ".."),
    ]) {
      mkdirSync(directory, { recursive: true });
    }
    writeFileSync(join(bundled, relative), "bundled");
    writeFileSync(local, "ejected");
    writeFileSync(project, "project");
    process.env.SPECDOJO_PACKAGE_ROOT = bundled;

    const result = stageBundledKata(workspace);
    const staged = join(result.stagingRoot, relative);
    expect(result.ejected).toBe(1);
    expect(readFileSync(staged, "utf8")).toBe("ejected");
    expect(readFileSync(join(result.stagingRoot, "docs/ja/projects/example.md"), "utf8")).toBe(
      "project",
    );
    expect(readFileSync(join(result.stagingRoot, ".gitignore"), "utf8")).toContain("\n*\n");

    writeFileSync(local, "edited");
    result.syncFile(local);
    expect(readFileSync(staged, "utf8")).toBe("edited");
    rmSync(local);
    result.syncFile(local);
    expect(readFileSync(staged, "utf8")).toBe("bundled");
    writeFileSync(local, "ejected again");
    result.syncFile(local);
    expect(readFileSync(staged, "utf8")).toBe("ejected again");

    rmSync(project);
    result.syncFile(project);
    expect(existsSync(join(result.stagingRoot, "docs/ja/projects/example.md"))).toBe(false);
    writeFileSync(join(result.stagingRoot, "obsolete.md"), "old");
    stageBundledKata(workspace);
    expect(existsSync(join(result.stagingRoot, "obsolete.md"))).toBe(false);
    expect(readFileSync(local, "utf8")).toBe("ejected again");
  });

  it("同梱 package がない workspace も docs だけを閲覧用ツリーに置く", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-kata-staging-"));
    mkdirSync(join(root, "docs"));
    writeFileSync(join(root, "docs/index.md"), "# local");
    writeFileSync(join(root, "README.md"), "not a page");
    process.env.SPECDOJO_PACKAGE_ROOT = root;

    const result = stageBundledKata(root);
    expect(result.packageRoot).toBeUndefined();
    expect(readFileSync(join(result.stagingRoot, "docs/index.md"), "utf8")).toBe("# local");
    expect(existsSync(join(result.stagingRoot, "README.md"))).toBe(false);
  });

  it("execution/ の log・json・plan・result は複製せず、ページと画像は複製する", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-kata-staging-"));
    const run = "docs/ja/projects/p/execution/runs/register/X/r1";
    const files: Record<string, boolean> = {
      [`${run}/plan.md`]: false,
      [`${run}/result.md`]: false,
      [`${run}/agent.log`]: false,
      [`${run}/evidence.json`]: false,
      [`${run}/note.md`]: true,
      [`${run}/chart.png`]: true,
      "docs/ja/projects/p/guide.md": true,
      "docs/ja/projects/p/data.json": true,
    };
    for (const relative of Object.keys(files)) {
      mkdirSync(join(root, relative, ".."), { recursive: true });
      writeFileSync(join(root, relative), "x");
    }
    process.env.SPECDOJO_PACKAGE_ROOT = root;

    const result = stageBundledKata(root);

    for (const [relative, copied] of Object.entries(files)) {
      expect(existsSync(join(result.stagingRoot, relative)), relative).toBe(copied);
    }
    expect(isStagingSkippedFile("docs/ja/projects/p/execution/runs/a/b/c/plan.md")).toBe(true);
  });

  it("syncFile は実行の記録の json を写さず、消えたファイルで落ちずに閲覧用ツリーからも消し、md は写す", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-kata-staging-"));
    mkdirSync(join(root, "docs"));
    process.env.SPECDOJO_PACKAGE_ROOT = root;
    const result = stageBundledKata(root);
    const lock = "docs/ja/projects/p/execution/exec/.locks/change-scopes/registry.lock/owner.json";
    const page = "docs/ja/projects/p/guide.md";
    for (const relative of [lock, page]) {
      mkdirSync(join(root, relative, ".."), { recursive: true });
      writeFileSync(join(root, relative), "x");
    }

    result.syncFile(join(root, lock));
    result.syncFile(join(root, page));
    expect(existsSync(join(result.stagingRoot, lock))).toBe(false);
    expect(readFileSync(join(result.stagingRoot, page), "utf8")).toBe("x");

    const lockPath = join(root, lock);
    const pagePath = join(root, page);
    rmSync(lockPath);
    expect(() => result.syncFile(lockPath)).not.toThrow();
    rmSync(pagePath);
    expect(() => result.syncFile(pagePath)).not.toThrow();
    expect(existsSync(join(result.stagingRoot, page))).toBe(false);
  });

  it("再起動では変更のないファイルを複製し直さず、変更・削除は反映する", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-kata-staging-"));
    mkdirSync(join(root, "docs"));
    writeFileSync(join(root, "docs/a.md"), "a");
    writeFileSync(join(root, "docs/b.md"), "b");
    process.env.SPECDOJO_PACKAGE_ROOT = root;
    const first = stageBundledKata(root);
    const stagedA = join(first.stagingRoot, "docs/a.md");
    // 複製し直されないことを、ステージング側だけ書き換えた内容が残ることで確かめる
    writeFileSync(stagedA, "a", "utf8");
    utimesSync(
      stagedA,
      statSync(join(root, "docs/a.md")).atime,
      statSync(join(root, "docs/a.md")).mtime,
    );

    writeFileSync(join(root, "docs/b.md"), "bb");
    rmSync(join(root, "docs/a.md"));
    const second = stageBundledKata(root);

    expect(readFileSync(join(second.stagingRoot, "docs/b.md"), "utf8")).toBe("bb");
    expect(existsSync(stagedA)).toBe(false);
  });

  it("更新時刻の 1 ミリ秒未満の端数が違うだけのファイルは複製し直さない", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-kata-staging-"));
    mkdirSync(join(root, "docs"));
    writeFileSync(join(root, "docs/a.md"), "a");
    process.env.SPECDOJO_PACKAGE_ROOT = root;
    const first = stageBundledKata(root);
    const stagedA = join(first.stagingRoot, "docs/a.md");
    const sourceMtimeSeconds = Math.floor(statSync(join(root, "docs/a.md")).mtimeMs / 1000);
    utimesSync(join(root, "docs/a.md"), sourceMtimeSeconds, sourceMtimeSeconds + 0.0006);
    utimesSync(stagedA, sourceMtimeSeconds, sourceMtimeSeconds + 0.0001);
    writeFileSync(stagedA, "a", "utf8");
    utimesSync(stagedA, sourceMtimeSeconds, sourceMtimeSeconds + 0.0001);
    utimesSync(join(root, "docs/a.md"), sourceMtimeSeconds, sourceMtimeSeconds + 0.0006);
    // 内容の違いを目印にして、複製されないことを確かめる
    writeFileSync(stagedA, "S", "utf8");
    utimesSync(stagedA, sourceMtimeSeconds, sourceMtimeSeconds + 0.0001);

    stageBundledKata(root);

    expect(readFileSync(stagedA, "utf8")).toBe("S");
  });
});
