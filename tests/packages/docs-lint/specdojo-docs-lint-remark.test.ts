import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createRepositoryDirectory } from "../../helpers/repository-directory.js";

// .remarkignore はリポジトリの root から照合するため、検査する文書はリポジトリの中に置く。
// 後片付けで文書と、置くために作ったディレクトリを消す。
const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function writeDummy(path: string): string {
  const dummyPath = resolve(path);
  const directory = createRepositoryDirectory(dirname(dummyPath));
  writeFileSync(
    dummyPath,
    "---\nspecdojo:\n  id: invalid-id\n  type: invalid-type\n---\n\n# Dummy\n",
    "utf8",
  );
  cleanups.push(() => {
    rmSync(dummyPath, { force: true });
    directory.remove();
  });
  return dummyPath;
}

describe("specdojo-docs-lint remark with .remarkignore", () => {
  it("silently ignores files matching .remarkignore under generated directories", () => {
    const dummyPath = writeDummy(
      "docs/ja/projects/prj-0001/execution/grade/generated/runs/pjr-ftrc-dummy-generated.md",
    );

    const result = spawnSync(
      process.execPath,
      [
        resolve("packages/docs-lint/bin/specdojo-docs-lint.js"),
        "remark",
        dummyPath,
        "--quiet",
        "--frail",
      ],
      { encoding: "utf8" },
    );

    expect(result.status).toBe(0);
  });

  it("still flags schema errors in non-ignored markdown files", () => {
    const dummyPath = writeDummy(
      "docs/ja/projects/prj-0001/controls/project-register/pjr-ftrc-dummy-tracked.md",
    );

    const result = spawnSync(
      process.execPath,
      [
        resolve("packages/docs-lint/bin/specdojo-docs-lint.js"),
        "remark",
        dummyPath,
        "--quiet",
        "--frail",
      ],
      { encoding: "utf8" },
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain("Frontmatter schema error");
  });
});
