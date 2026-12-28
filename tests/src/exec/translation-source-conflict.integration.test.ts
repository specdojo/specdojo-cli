import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { translationSourceHash } from "../../../src/docs/translation-staleness.js";
import { syncWorktreeWithIntegrationTarget } from "../../../src/exec/repo-integration-sync.js";
import {
  parentRevalidation,
  pendingTranslationSources,
  recomputeTranslationSourcesBeforeIntegration,
  type TranslationSourceSync,
} from "../../../src/exec/run/integration-translation-sources.js";
import {
  translationSourcesInHistory,
  withTranslationSourceNote,
} from "../../../src/exec/translation-source-conflict.js";
import { gitOutput } from "../../../src/shared/git.js";
import type { ExecWorktree } from "../../../src/exec/worktree.js";

// PJR-J834: 同じ原文を直した 2 つのブランチを合わせると、翻訳元の版（`source_hash`）の行だけが
// 衝突する。runner は合わさった原文から計算し直して解き、本文やほかのファイルの衝突では止まる。
const JA = "docs/ja/a.md";
const EN = "docs/en/a.md";
const LIST = "docs/en/translated-from.yaml";
const JA_YAML_A = "docs/ja/specdojo/a.yaml";
const JA_YAML_B = "docs/ja/specdojo/b.yaml";

let root: string;
let repo: string;
let worktree: string;

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function write(cwd: string, file: string, content: string): void {
  mkdirSync(dirname(join(cwd, file)), { recursive: true });
  writeFileSync(join(cwd, file), content);
}

function commitAll(cwd: string, message: string): void {
  git(cwd, "add", "-A");
  git(cwd, "commit", "-m", message);
}

// 先頭と末尾の段落だけを変えられる文書。間の行が、2 つの変更を別々の hunk に分ける。
function body(top: string, bottom: string): string {
  return [top, "", "one", "", "two", "", "three", "", "four", "", bottom, ""].join("\n");
}

function ja(top = "上", bottom = "下"): string {
  return `# 文書\n\n${body(top, bottom)}`;
}

function en(source: string, top = "top", bottom = "bottom", date = "2026-12-01"): string {
  return [
    "---",
    "specdojo:",
    "  id: a",
    "  translated_from:",
    "    locale: ja",
    `    source_hash: ${translationSourceHash(source)}`,
    `    date: "${date}"`,
    "---",
    "",
    "# Document",
    "",
    body(top, bottom),
  ].join("\n");
}

function list(entries: Record<string, { source: string; date: string }>): string {
  return [
    "files:",
    ...Object.entries(entries).flatMap(([file, { source, date }]) => [
      `  ${file}:`,
      `    source_hash: ${translationSourceHash(source)}`,
      `    date: "${date}"`,
    ]),
    "",
  ].join("\n");
}

function sync(
  options: { resolveTranslationSources?: boolean } = {},
): ReturnType<typeof syncWorktreeWithIntegrationTarget> {
  return syncWorktreeWithIntegrationTarget({
    repo: "project",
    cwd: worktree,
    target: "main",
    message: "merge integration target",
    ...options,
  });
}

// 止まった後は、exec branch も worktree も取り込みの前のままで、merge の途中でもない。
function expectUnchanged(head: string): void {
  expect(git(worktree, "rev-parse", "HEAD")).toBe(head);
  expect(() => git(worktree, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
  expect(git(worktree, "status", "--porcelain")).toBe("");
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-translation-source-")));
  repo = join(root, "repo");
  worktree = join(root, "exec");
  mkdirSync(repo);
  git(repo, "init", "--initial-branch=main");
  write(repo, "README.md", "readme\n");
  write(repo, JA, ja());
  write(repo, EN, en(ja()));
  commitAll(repo, "base");
  git(repo, "worktree", "add", "-b", "exec/task", worktree);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("sync with conflicts on the translation source version only", () => {
  it("recomputes the hash of a translation from the merged source", () => {
    write(worktree, JA, ja("上2"));
    write(worktree, EN, en(ja("上2"), "top2", "bottom", "2026-12-27"));
    commitAll(worktree, "exec change");
    write(repo, JA, ja("上", "下2"));
    write(repo, EN, en(ja("上", "下2"), "top", "bottom2", "2026-12-28"));
    commitAll(repo, "target change");

    const synced = sync();

    expect(synced).toMatchObject({ status: "merged", translationSources: [EN] });
    expect(synced.detail).toContain(EN);
    expect(readFileSync(join(worktree, JA), "utf8")).toBe(ja("上2", "下2"));
    // 訳の本文は両方の変更を持ち、版は合わさった原文のハッシュと、新しいほうの日付になる。
    expect(readFileSync(join(worktree, EN), "utf8")).toBe(
      en(ja("上2", "下2"), "top2", "bottom2", "2026-12-28"),
    );
    expect(git(worktree, "status", "--porcelain")).toBe("");
    expect(git(worktree, "log", "-1", "--format=%B")).toContain(`- ${EN}`);
    expect(translationSourcesInHistory(repo, "main..exec/task")).toEqual([EN]);
  });

  it("recomputes an entry of translated-from.yaml and keeps a one-sided entry", () => {
    const yamlA = (top: string, bottom: string): string => `a:\n${body(top, bottom)}`;
    const base = { source: "b: 1\n", date: "2026-12-01" };
    write(repo, JA_YAML_A, yamlA("x", "y"));
    write(repo, JA_YAML_B, base.source);
    write(
      repo,
      LIST,
      list({
        "specdojo/a.yaml": { source: yamlA("x", "y"), date: "2026-12-01" },
        "specdojo/b.yaml": base,
      }),
    );
    commitAll(repo, "add the list");
    git(worktree, "merge", "--ff-only", "main");
    write(worktree, JA_YAML_A, yamlA("x2", "y"));
    write(worktree, JA_YAML_B, "b: 2\n");
    write(
      worktree,
      LIST,
      list({
        "specdojo/a.yaml": { source: yamlA("x2", "y"), date: "2026-12-27" },
        "specdojo/b.yaml": { source: "b: 2\n", date: "2026-12-27" },
      }),
    );
    commitAll(worktree, "exec change");
    write(repo, JA_YAML_A, yamlA("x", "y2"));
    write(
      repo,
      LIST,
      list({
        "specdojo/a.yaml": { source: yamlA("x", "y2"), date: "2026-12-28" },
        "specdojo/b.yaml": base,
      }),
    );
    commitAll(repo, "target change");

    expect(sync().translationSources).toEqual([LIST]);

    expect(readFileSync(join(worktree, LIST), "utf8")).toBe(
      list({
        "specdojo/a.yaml": { source: yamlA("x2", "y2"), date: "2026-12-28" },
        "specdojo/b.yaml": { source: "b: 2\n", date: "2026-12-27" },
      }),
    );
  });

  it("stops when the text of the translation conflicts", () => {
    write(worktree, JA, ja("上2"));
    write(worktree, EN, en(ja("上2"), "top by exec"));
    commitAll(worktree, "exec change");
    write(repo, JA, ja("上", "下2"));
    write(repo, EN, en(ja("上", "下2"), "top by target"));
    commitAll(repo, "target change");
    const head = git(worktree, "rev-parse", "HEAD");

    expect(() => sync()).toThrow(
      /merge conflicts with main: docs\/en\/a\.md; translation source versions were not recomputed: docs\/en\/a\.md: conflicts remain/u,
    );
    expectUnchanged(head);
  });

  it("stops when the source conflicts", () => {
    write(worktree, JA, ja("上 exec"));
    write(worktree, EN, en(ja("上 exec"), "top2"));
    commitAll(worktree, "exec change");
    write(repo, JA, ja("上 target"));
    write(repo, EN, en(ja("上 target"), "top", "bottom2"));
    commitAll(repo, "target change");
    const head = git(worktree, "rev-parse", "HEAD");

    expect(() => sync()).toThrow(/merge conflicts with main: .*docs\/ja\/a\.md/u);
    expectUnchanged(head);
  });

  it("stops when another file conflicts as well", () => {
    write(worktree, JA, ja("上2"));
    write(worktree, EN, en(ja("上2"), "top2"));
    write(worktree, "README.md", "readme by exec\n");
    commitAll(worktree, "exec change");
    write(repo, JA, ja("上", "下2"));
    write(repo, EN, en(ja("上", "下2"), "top", "bottom2"));
    write(repo, "README.md", "readme by target\n");
    commitAll(repo, "target change");
    const head = git(worktree, "rev-parse", "HEAD");

    expect(() => sync()).toThrow(/merge conflicts with main: .*README\.md/u);
    expectUnchanged(head);
  });

  it("does not present a stale translation as up to date", () => {
    // exec branch は原文を直したが、訳の版には原文と合わない値を書いた。
    write(worktree, JA, ja("上2"));
    write(worktree, EN, en("something else\n", "top2"));
    commitAll(worktree, "exec change");
    write(repo, JA, ja("上", "下2"));
    write(repo, EN, en(ja("上", "下2"), "top", "bottom2"));
    commitAll(repo, "target change");
    const head = git(worktree, "rev-parse", "HEAD");

    expect(() => sync()).toThrow(/not up to date with docs\/ja\/a\.md on the exec branch/u);
    expectUnchanged(head);
  });

  it("stops as before when the recomputation is turned off", () => {
    write(worktree, JA, ja("上2"));
    write(worktree, EN, en(ja("上2"), "top2"));
    commitAll(worktree, "exec change");
    write(repo, JA, ja("上", "下2"));
    write(repo, EN, en(ja("上", "下2"), "top", "bottom2"));
    commitAll(repo, "target change");

    expect(() => sync({ resolveTranslationSources: false })).toThrow(
      /merge conflicts with main: docs\/en\/a\.md$/u,
    );
  });
});

describe("recomputation before the integration", () => {
  let app: string;
  let appWorktree: string;
  let execWorktree: ExecWorktree;

  function context(): { repoRoot: string; schedulePath: string; executionPath: string } {
    return {
      repoRoot: repo,
      schedulePath: join(repo, "schedule"),
      executionPath: join(repo, "execution"),
    };
  }

  // プロダクトの exec branch と統合先が、同じ原文と訳の別の段落を直している。
  function divergeProduct(execTop = "top2"): void {
    write(appWorktree, JA, ja("上2"));
    write(appWorktree, EN, en(ja("上2"), execTop, "bottom", "2026-12-27"));
    commitAll(appWorktree, "exec change");
    write(app, JA, ja("上", "下2"));
    write(app, EN, en(ja("上", "下2"), "top", "bottom2", "2026-12-28"));
    commitAll(app, "target change");
  }

  function recompute(
    revalidate:
      ((resolved: readonly TranslationSourceSync[]) => Promise<string | undefined>) | undefined,
    records: string[] = [],
    commits: string[] = [],
  ): Promise<TranslationSourceSync[]> {
    return recomputeTranslationSourcesBeforeIntegration({
      context: context(),
      worktree: execWorktree,
      message: "merge integration target before integration",
      projectOwnedPaths: [],
      revalidate,
      commitProject: () => {
        commits.push("commit");
        return Promise.resolve();
      },
      record: (name, patch) => records.push(`${name}: ${patch.status}: ${patch.error}`),
    });
  }

  beforeEach(() => {
    app = join(root, "app");
    appWorktree = join(root, "exec-app");
    mkdirSync(app);
    git(app, "init", "--initial-branch=develop");
    write(app, JA, ja());
    write(app, EN, en(ja()));
    commitAll(app, "base");
    git(app, "worktree", "add", "-b", "exec/task", appWorktree);
    execWorktree = {
      path: worktree,
      branch: "exec/task",
      name: "task",
      created: false,
      repos: [
        {
          name: "app",
          repoRoot: app,
          path: appWorktree,
          branch: "exec/task",
          created: false,
          integrationBranch: "develop",
        },
      ],
    };
  });

  it("merges the target, validates the result and lets the product merge cleanly", async () => {
    divergeProduct();
    const validated: (readonly TranslationSourceSync[])[] = [];
    const commits: string[] = [];

    const resolved = await recompute(
      (entries) => {
        validated.push(entries);
        return Promise.resolve(undefined);
      },
      [],
      commits,
    );

    expect(resolved).toEqual([{ repo: "app", target: "develop", files: [EN] }]);
    expect(validated).toEqual([resolved]);
    expect(commits).toEqual(["commit"]);
    expect(pendingTranslationSources({ context: context(), worktree: execWorktree })).toEqual({
      all: [`app:${EN}`],
      products: new Map([["app", [EN]]]),
    });
    git(app, "merge", "--no-ff", "-m", "integrate", "exec/task");
    expect(readFileSync(join(app, EN), "utf8")).toBe(
      en(ja("上2", "下2"), "top2", "bottom2", "2026-12-28"),
    );
  });

  it("stops before the integration when the validation of the result fails", async () => {
    divergeProduct();
    const commits: string[] = [];

    await expect(
      recompute(() => Promise.resolve("npm run lint:fm failed"), [], commits),
    ).rejects.toThrow(
      /parent validation failed after recomputing translation source versions \(app: docs\/en\/a\.md\): npm run lint:fm failed/u,
    );
    expect(commits).toEqual([]);
    expect(git(app, "rev-parse", "develop")).not.toBe(git(app, "rev-parse", "exec/task"));
  });

  it("names the files and the way to continue when the text conflicts", async () => {
    divergeProduct("top by exec");
    write(app, EN, en(ja("上", "下2"), "top by target", "bottom2", "2026-12-28"));
    commitAll(app, "target changes the same paragraph");
    const head = git(appWorktree, "rev-parse", "HEAD");
    const records: string[] = [];

    await expect(recompute(() => Promise.resolve(undefined), records)).rejects.toThrow(
      /app: merge conflicts with develop: docs\/en\/a\.md; .*to continue, merge develop into the exec branch in .*resume the run/u,
    );
    expect(records).toHaveLength(1);
    expect(records[0]).toMatch(/^app: failed: merge conflicts with develop/u);
    expect(git(appWorktree, "rev-parse", "HEAD")).toBe(head);
  });

  it("leaves the branches alone when the result cannot be validated", async () => {
    divergeProduct();
    const head = git(appWorktree, "rev-parse", "HEAD");

    expect(await recompute(undefined)).toEqual([]);
    expect(git(appWorktree, "rev-parse", "HEAD")).toBe(head);
    // 親の検証が設定されているのに executor の記録が無い run では、確かめる手段が無い。
    expect(
      parentRevalidation({
        execDefaults: { pipeline: { parent_validations: ["lint-md"] } },
        worktree: execWorktree,
        pipelineStatePath: undefined,
      }),
    ).toBeUndefined();
  });
});

describe("withTranslationSourceNote", () => {
  it("puts the note before the closing trailers", () => {
    const message = withTranslationSourceNote("feat: change\n\nBody.\n\nRefs: prj:PJR-0001", [EN]);

    expect(message.split("\n\n")).toEqual([
      "feat: change",
      "Body.",
      expect.stringMatching(/^Translation source versions recomputed[\s\S]*\n- docs\/en\/a\.md$/u),
      "Refs: prj:PJR-0001",
    ]);
    expect(withTranslationSourceNote("feat: change", [])).toBe("feat: change");
    expect(
      withTranslationSourceNote("feat: change", [EN]).startsWith("feat: change\n\nTranslation"),
    ).toBe(true);
  });
});
