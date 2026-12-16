import { afterEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  resolveRecordPath,
  setGradeRecordRoot,
  toRecordPath,
  toRecordRoot,
} from "../../../src/grade/record-root.js";
import { repoRelativePath, workingRelativePath } from "../../../src/grade/targets.js";

// PJR-SNAT: worktree と in-place で、記録の path・ファイル名のハッシュが同じになる。
describe("grade record root", () => {
  const cwd = process.cwd();
  afterEach(() => {
    setGradeRecordRoot(undefined);
    process.chdir(cwd);
  });

  function layout() {
    const base = realpathSync(mkdtempSync(join(tmpdir(), "snat-")));
    const origin = join(base, "ws", "project");
    const worktree = join(base, "ws", "worktrees", "run", "project");
    for (const dir of [origin, worktree, join(base, "ws", "specdojo-cli")])
      mkdirSync(dir, { recursive: true });
    for (const root of [origin, worktree]) {
      mkdirSync(join(root, ".specdojo"), { recursive: true });
      writeFileSync(join(root, ".specdojo", "specdojo.config.json"), "{}");
    }
    return { base, origin, worktree };
  }

  it("worktree の grade でもプロダクトリポジトリの文書の path とハッシュが in-place と一致する", () => {
    const { base, origin, worktree } = layout();
    const product = join(base, "ws", "specdojo-cli", "docs", "kata.md");
    process.chdir(origin);
    const inPlace = repoRelativePath(product);
    expect(inPlace).toBe("../specdojo-cli/docs/kata.md");

    process.chdir(worktree);
    expect(repoRelativePath(product)).not.toBe(inPlace);
    setGradeRecordRoot({ worktree, origin });
    expect(repoRelativePath(product)).toBe(inPlace);
    const hash = (path: string) => createHash("sha256").update(path).digest("hex").slice(0, 10);
    expect(hash(repoRelativePath(product))).toBe(hash(inPlace));
  });

  it("project と同じリポジトリの文書の記録の形は変わらない", () => {
    const { origin, worktree } = layout();
    const doc = join(worktree, "docs", "a.md");
    process.chdir(worktree);
    const before = repoRelativePath(doc);
    setGradeRecordRoot({ worktree, origin });
    expect(repoRelativePath(doc)).toBe(before);
    expect(before).toBe("docs/a.md");
    expect(toRecordPath(doc)).toBe(join(origin, "docs", "a.md"));
    expect(toRecordRoot(worktree)).toBe(origin);
  });

  // PJR-QQRN: 記録の path は worktree からそのまま開けないため、開く path と分ける。
  it.each([
    { name: "プロダクトリポジトリ", file: ["specdojo-cli", "docs", "kata.md"], isProduct: true },
    { name: "project のリポジトリ", file: ["docs", "a.md"], isProduct: false },
  ])("worktree で$nameの文書を、作業用の path と記録の path の両方から開ける", (target) => {
    const { base, origin, worktree } = layout();
    const doc = target.isProduct
      ? join(base, "ws", ...target.file)
      : join(worktree, ...target.file);
    process.chdir(worktree);
    setGradeRecordRoot({ worktree, origin });

    expect(resolve(worktree, workingRelativePath(doc))).toBe(doc);
    expect(resolveRecordPath(repoRelativePath(doc), worktree)).toBe(doc);
  });

  it("元の作業ツリーで走るときは、作業用の path と記録の path が同じになる", () => {
    const { base, origin } = layout();
    const product = join(base, "ws", "specdojo-cli", "docs", "kata.md");
    process.chdir(origin);

    expect(workingRelativePath(product)).toBe(repoRelativePath(product));
    expect(resolveRecordPath(repoRelativePath(product), origin)).toBe(product);
  });
});
