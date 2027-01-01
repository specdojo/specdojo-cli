import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  planConventionsFiles,
  readPlanFile,
  storePlanConventions,
} from "../../../../src/shared/plan-conventions.js";
import {
  appendScopeWaitNotes,
  ChangeScopeGate,
  inferChangeScope,
  normalizeScopePath,
  parseUnknownScopePolicy,
  readOnlyChangeScope,
  scopeOverlap,
  type ChangeScopeLease,
  type ScopeOwnerInspection,
} from "../../../../src/exec/run/change-scope.js";
import { formatChangeScopeReport } from "../../../../src/exec/run/change-scope-report.js";

let root: string;
let leases: ChangeScopeLease[];
const known = (path: string) => ({ paths: [`project:${path}`], unknown: false });
const registerTemplate = readFileSync(
  join(__dirname, "../../../../docs/ja/specdojo/exec-templates/xep-register-template.md"),
  "utf8",
);
const remember = (lease: ChangeScopeLease) => {
  leases.push(lease);
  return lease;
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-change-scope-"));
  leases = [];
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
});
afterEach(async () => {
  for (const lease of leases) await lease.finish(true);
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("change scope inference", () => {
  const unchangedConditions =
    "保護された設定（lefthook.yml・.agents/・.claude/・.codex/・package.json・.specdojo/ など）は変えない。" +
    "`CHANGELOG.md` は変えず、個票の対応結果に文案を書く（PJR-EPQ3）。";

  it.each([
    "docs/",
    "src/",
    "./docs/",
    "project:docs/",
    "app:src/",
    "./",
    "app:./",
    "src/nested/../",
    ".agents/",
    "release.v1/",
  ])("ignores bare top-level prose path %s and warns once even when repeated", (path) => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: `\`${path}\` の説明。 ${path} の記述。`,
      }),
    ).toEqual({ paths: [], unknown: true });
    expect(process.stderr.write).toHaveBeenCalledTimes(1);
    expect(process.stderr.write).toHaveBeenCalledWith(
      expect.stringContaining(
        `[scope] warning: ignored broad prose path ${normalizeScopePath(path)}`,
      ),
    );
  });

  it("allows independent files beside broad prose but still waits for the same file", async () => {
    const infer = (file: string) =>
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: [`## 1. 課題内容\n\n\`docs/\` と src/ に関する修正。`, `\`${file}\` を直す。`],
      });
    const firstScope = infer("docs/first.md");
    const secondScope = infer("docs/second.md");
    expect(firstScope).toEqual(known("docs/first.md"));
    expect(secondScope).toEqual(known("docs/second.md"));
    const gate = new ChangeScopeGate(root);
    const first = remember(await gate.acquire("PJR-FIRST", firstScope));
    const second = await gate.tryAcquire("PJR-SECOND", secondScope);
    expect(second).not.toBeNull();
    remember(second!);
    expect(await gate.tryAcquire("PJR-SAME", infer("docs/first.md"))).toBeNull();
    await first.finish(true);
    const same = remember(await gate.acquire("PJR-SAME", infer("docs/first.md")));
    expect(same.waits).toMatchObject([{ blocker: "PJR-FIRST" }]);
  });

  it.each(["targets", "targetPath"] as const)(
    "keeps broad explicit %s despite narrower prose and warns before reservation",
    async (field) => {
      const scope = inferChangeScope({
        projectId: "test",
        repoRoot: root,
        ...(field === "targets" ? { targets: ["docs/"] } : { targetPath: "docs/" }),
        text: "`docs/` にある `docs/first.md` を直す。",
      });
      expect(scope).toEqual({
        paths: ["project:docs", "project:docs/first.md"],
        unknown: false,
      });
      expect(process.stderr.write).toHaveBeenCalledTimes(1);
      expect(process.stderr.write).toHaveBeenCalledWith(
        expect.stringContaining("[scope] warning: broad change scope project:docs retained"),
      );
      expect(existsSync(join(root, "exec/.locks/change-scopes"))).toBe(false);
      const gate = new ChangeScopeGate(root);
      remember(await gate.acquire("PJR-ALL", scope));
      expect(await gate.tryAcquire("PJR-FILE", known("docs/other.md"))).toBeNull();
    },
  );

  it.each(["`docs/**/*.md`", "docs/*.md", "`app:src/*`", "`./**/*.ts`"])(
    "preserves intentional broad glob %s and warns",
    (text) => {
      const scope = inferChangeScope({ projectId: "test", repoRoot: root, text });
      expect(scope.unknown).toBe(false);
      expect(scope.paths).toEqual([normalizeScopePath(text.replaceAll("`", ""))]);
      expect(process.stderr.write).toHaveBeenCalledWith(
        expect.stringContaining("[scope] warning: broad change scope"),
      );
      const [repo, path] = scope.paths[0]!.split(":");
      expect(
        scopeOverlap(scope, {
          paths: [`${repo}:${path === "." ? "" : `${path}/`}file.md`],
          unknown: false,
        }),
      ).toBeDefined();
    },
  );

  it.each(["`docs/guides/`", "docs/guides/", "`docs/guides/*.md`"])(
    "keeps lower directory %s and detects file overlaps without warnings",
    (text) => {
      const scope = inferChangeScope({ projectId: "test", repoRoot: root, text });
      expect(scope).toEqual(known("docs/guides"));
      expect(scopeOverlap(scope, known("docs/guides/run.md"))).toBeDefined();
      expect(scopeOverlap(scope, known("docs/guides-other/run.md"))).toBeUndefined();
      expect(process.stderr.write).not.toHaveBeenCalled();
    },
  );

  it("preserves root files and unresolved target uncertainty beside broad prose", () => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        targets: ["test:missing"],
        documentPaths: {},
        text: "`docs/` の説明。 `./README.md` と `package.json` を直す。",
      }),
    ).toEqual({ paths: ["project:README.md", "project:package.json"], unknown: true });
  });

  it("distinguishes extensionless root files from existing top-level directories", () => {
    writeFileSync(join(root, "Dockerfile"), "FROM scratch\n");
    mkdirSync(join(root, "docs"));
    mkdirSync(join(root, "release.v1"));
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: "`./Dockerfile` と `./LICENSE` を変更する。 `./docs` と `./release.v1` の説明。",
      }),
    ).toEqual({ paths: ["project:Dockerfile", "project:LICENSE"], unknown: false });
    expect(process.stderr.write).toHaveBeenCalledTimes(2);
  });

  it("serializes broad-only unknown input when the conservative policy is selected", async () => {
    const scope = inferChangeScope({ projectId: "test", repoRoot: root, text: "`docs/`" });
    const gate = new ChangeScopeGate(root, "serialize");
    remember(await gate.acquire("PJR-UNKNOWN", scope));
    expect(await gate.tryAcquire("PJR-FILE", known("src/run.ts"))).toBeNull();
  });

  it("finishes quickly on a long run of path characters that never forms a path", () => {
    const text = `\`${".-/".repeat(5000)}!\` ${".-/".repeat(5000)}!`;
    const started = Date.now();

    inferChangeScope({ projectId: "test", repoRoot: root, text });

    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("excludes backticked branch and tag names that match Git refs", () => {
    const refs = new Set(["feature/prj-0001/foo", "origin/feature/prj-0001/bar", "v0.10.0"]);
    const scope = inferChangeScope({
      projectId: "test",
      repoRoot: root,
      gitRefNames: () => refs,
      text: "`feature/prj-0001/foo` と `origin/feature/prj-0001/bar` と `v0.10.0` で `src/run.ts` を直す。",
    });

    expect(scope).toEqual(known("src/run.ts"));
  });

  it("keeps a path in any available declared repository even if another repository has the ref", () => {
    const app = join(root, "app");
    const other = join(root, "other");
    mkdirSync(join(root, ".specdojo"));
    mkdirSync(join(app, "feature"), { recursive: true });
    mkdirSync(other);
    writeFileSync(join(app, "feature/release.md"), "content");
    writeFileSync(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: {
          test: {
            repos: [
              { name: "app", path: "app" },
              { name: "other", path: "other" },
              { name: "missing", path: "missing" },
            ],
          },
        },
      }),
    );
    for (const refRoot of [root, other]) {
      expect(
        inferChangeScope({
          projectId: "test",
          repoRoot: root,
          gitRefNames: (repo) => new Set(repo === refRoot ? ["feature/release.md"] : []),
          text: "`feature/release.md` を直す。",
        }),
      ).toEqual(known("feature/release.md"));
    }
  });

  it.each(["`feature/release.md`", "feature/release.md", "`origin/feature/release.md`"])(
    "does not reintroduce Git ref %s through the prose path extractor",
    (text) => {
      const gitRefNames = vi.fn(() => new Set(["feature/release.md", "origin/feature/release.md"]));
      expect(inferChangeScope({ projectId: "test", repoRoot: root, gitRefNames, text })).toEqual({
        paths: [],
        unknown: true,
      });
      expect(gitRefNames).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ["feature/next-0230", "directory"],
    ["feature/release.md", "file"],
    ["origin/feature/remote", "directory"],
    ["README.md", "file"],
  ] as const)("keeps an existing %s path even when it is also a Git ref", (path, kind) => {
    if (kind === "directory") mkdirSync(join(root, path), { recursive: true });
    else {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), "content\n");
    }
    const scope = inferChangeScope({
      projectId: "test",
      repoRoot: root,
      gitRefNames: () => new Set([path]),
      text: `\`${path}\` を直す。 ${path} も対象。`,
    });
    expect(scope).toEqual(known(path));
    expect(scopeOverlap(scope, known(path))).toBeDefined();
  });

  it.each(["targets", "targetPath"] as const)(
    "keeps explicit %s even when it names a Git ref without an existing path",
    (field) => {
      expect(
        inferChangeScope({
          projectId: "test",
          repoRoot: root,
          ...(field === "targets"
            ? { targets: ["feature/next-0230"] }
            : { targetPath: "feature/next-0230" }),
          gitRefNames: () => new Set(["feature/next-0230"]),
          text: "`feature/next-0230` を使う。",
        }),
      ).toEqual(known("feature/next-0230"));
    },
  );

  it("preserves paths and non-path words that do not match Git refs", () => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        gitRefNames: () => new Set(["feature/known"]),
        text: "`feature/unknown` と `docs/new.md` を直す。 executor/reporter と `it.fails` を使う。",
      }),
    ).toEqual({ paths: ["project:docs/new.md", "project:feature/unknown"], unknown: false });
  });

  it("does not block independent edits that mention the same branch", async () => {
    const infer = (file: string) =>
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        gitRefNames: () => new Set(["feature/next-0230"]),
        text: `\`feature/next-0230\` で \`${file}\` を直す。`,
      });
    const gate = new ChangeScopeGate(root);
    const first = remember(await gate.acquire("PJR-FIRST", infer("src/first.ts")));
    await first.finish(false);
    const second = await gate.tryAcquire("PJR-SECOND", infer("src/second.ts"));
    expect(second).not.toBeNull();
    remember(second!);
  });

  it("keeps backticked branch-like paths when Git refs cannot be listed", () => {
    const scope = inferChangeScope({
      projectId: "test",
      repoRoot: root,
      gitRefNames: () => undefined,
      text: "`feature/prj-0001/foo` を使う。",
    });

    expect(scope).toEqual(known("feature/prj-0001/foo"));
  });

  it("falls back to keeping branch-like paths outside a Git repository", () => {
    const scope = inferChangeScope({
      projectId: "test",
      repoRoot: root,
      text: "`feature/prj-0001/foo` を使う。",
    });

    expect(scope).toEqual(known("feature/prj-0001/foo"));
  });

  it("ignores root code words but keeps existing root files and known extensions", () => {
    writeFileSync(join(root, "notes.custom"), "x\n");
    const scope = inferChangeScope({
      projectId: "test",
      repoRoot: root,
      gitRefNames: () => new Set(),
      text: "`it.fails` と `vi.mock` を使い、`notes.custom`・`CHANGELOG.md`・`tsconfig.json`・`setup.sh` を直す。",
    });

    expect(scope).toEqual({
      paths: [
        "project:CHANGELOG.md",
        "project:notes.custom",
        "project:setup.sh",
        "project:tsconfig.json",
      ],
      unknown: false,
    });
  });

  it("reads item inputs but not generated register plan procedures and conventions", () => {
    const scope = inferChangeScope({
      projectId: "test",
      repoRoot: root,
      text: registerTemplate
        .replace("_PJR_DESCRIPTION_", "`src/exec/run.ts#resume` を変更する。")
        .replace("_REGISTER_INPUT_", "## 個票の入力（前提）\n\n`src/input.ts`")
        .replace("_GRADE_FINDINGS_", "- `src/finding.ts` を修正する。")
        .replace("_COMMON_CONVENTIONS_", "## 共通: 規約\n\n`package.json` を読む。"),
    });
    expect(scope).toEqual({
      paths: ["project:src/exec/run.ts", "project:src/finding.ts", "project:src/input.ts"],
      unknown: false,
    });
    expect(inferChangeScope({ projectId: "test", repoRoot: root, text: registerTemplate })).toEqual(
      { paths: [], unknown: true },
    );
  });

  it("keeps later additional conditions and ignores headings inside fenced examples", () => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: [
          "# Edit Plan: task",
          "## 1. 対象成果物",
          "```md",
          "## 共通: this is an example, not a section boundary",
          "```",
          "`docs/output.md`",
          "## 2. 進め方",
          "`src/common-procedure.ts` を読む。",
          "### grade result から展開された finding",
          "`src/finding.ts` を修正する。",
          "### 2.1. 判断根拠の記録",
          "`src/common-record.ts` を読む。",
          "## 3. 完了手順",
          "`pjr-index.md` の状態は変更しない。",
          "## 個票の追加完了条件",
          "`src/additional.ts` を変更する。",
        ].join("\n"),
      }),
    ).toEqual({
      paths: ["project:docs/output.md", "project:src/additional.ts", "project:src/finding.ts"],
      unknown: false,
    });
  });

  it.each(["新しく作る型", "新しく作る実践の型"])(
    "reads the authoring plan section titled %s, including the deprecated heading",
    (title) => {
      expect(
        inferChangeScope({
          projectId: "test",
          repoRoot: root,
          text: [
            "# Edit Plan: task",
            `## 2. ${title}`,
            "`docs/new-rulebook.md`",
            "## 3. 進め方",
            "`src/common-procedure.ts` を読む。",
          ].join("\n"),
        }),
      ).toEqual({ paths: ["project:docs/new-rulebook.md"], unknown: false });
    },
  );

  it.each(["完了条件", "Done criteria", "Completion criteria"])(
    "reads the done criteria section titled %s, including the former English heading",
    (title) => {
      expect(
        inferChangeScope({
          projectId: "test",
          repoRoot: root,
          text: [
            "# Edit Plan: task",
            `## 2. ${title}`,
            "`docs/output.md`",
            "## 3. 進め方",
            "`src/common-procedure.ts` を読む。",
          ].join("\n"),
        }),
      ).toEqual({ paths: ["project:docs/output.md"], unknown: false });
    },
  );

  it("excludes normalized generated paths from explicit targets and item prose", () => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        targets: ["docs/./generated/index.md", "app:generated/view.md"],
        targetPath: "docs/generated/new.md",
        text: "`docs/other/../generated/list.md` と `src/real.ts` を変更する。",
      }),
    ).toEqual(known("src/real.ts"));
  });

  it("runs independent register items sharing only template instructions concurrently", async () => {
    const infer = (path: string) =>
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: registerTemplate.replace("_PJR_DESCRIPTION_", `\`${path}\` を変更する。`),
      });
    const firstScope = infer("src/catalog.ts");
    const secondScope = infer("src/exec.ts");
    expect(scopeOverlap(firstScope, secondScope)).toBeUndefined();
    const gate = new ChangeScopeGate(root);
    remember(await gate.acquire("PJR-V0FQ", firstScope));
    const second = await gate.tryAcquire("PJR-981V", secondScope);
    expect(second).not.toBeNull();
    expect(remember(second!).waits).toEqual([]);
  });

  it.each(["ticket", "plan"])(
    "allows independent items sharing unchanged settings in a %s, even after a failure",
    async (format) => {
      const infer = (path: string) => {
        const conditions = `\`${path}\` を修正する。${unchangedConditions}`;
        const text =
          format === "ticket"
            ? `## 4. 対応方針\n\n| 項目 | 内容 |\n| --- | --- |\n| 完了条件 | ${conditions} |`
            : registerTemplate.replace("_REGISTER_INPUT_", `## 完了条件\n\n- ${conditions}`);
        return inferChangeScope({ projectId: "test", repoRoot: root, text });
      };
      const firstScope = infer("src/exec/smoke.ts");
      const secondScope = infer("src/exec/parent-validation.ts");
      expect(firstScope).toEqual(known("src/exec/smoke.ts"));
      expect(secondScope).toEqual(known("src/exec/parent-validation.ts"));
      expect(scopeOverlap(firstScope, secondScope)).toBeUndefined();
      const gate = new ChangeScopeGate(root);
      const first = remember(await gate.acquire("PJR-8NB8", firstScope));
      const second = await gate.tryAcquire("PJR-C07H", secondScope);
      expect(second).not.toBeNull();
      expect(remember(second!).waits).toEqual([]);
      await second!.finish(true);
      await first.finish(false);
      const afterFailure = await gate.tryAcquire("PJR-9JN6", secondScope);
      expect(afterFailure).not.toBeNull();
      expect(remember(afterFailure!).waits).toEqual([]);
    },
  );

  it.each([
    "変えない",
    "変えず",
    "変更しない",
    "変更しません",
    "変更せず",
    "編集しない",
    "更新しないこと",
    "触らない",
  ])("excludes backticked settings explicitly marked %s", (predicate) => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: `## 完了条件\n\n保護された設定（\`lefthook.yml\`、\`.agents/\`、\`.claude/\`、\`.codex/\`、\`package.json\`、\`.specdojo/\`）は${predicate}。`,
      }),
    ).toEqual({ paths: [], unknown: true });
  });

  it.each([
    "`src/real.ts` を修正する。`CHANGELOG.md` は変更しない。",
    "`CHANGELOG.md` は変えず、`src/real.ts` を修正する。",
    "`CHANGELOG.md` は変更しないが、`src/real.ts` を修正する。",
    "`src/real.ts` を修正し、`CHANGELOG.md` は変更しない。",
    "`src/real.ts` を修正するが、`CHANGELOG.md` は変更しない。",
    "src/real.ts を修正する。`CHANGELOG.md` は変えない（PJR-EPQ3）。",
    "`package.json`、`.agents/` は変更しない。`src/real.ts` を修正する。",
    "`CHANGELOG.md` は変えない。\n`src/real.ts` を修正する。",
    "| 制約 | `CHANGELOG.md` は変更しない | 対象 | `src/real.ts` を修正する |",
    "`src/real.ts` は変えない。別の条件では `src/real.ts` を修正する。",
  ])("preserves positive paths beside negative clauses: %s", (text) => {
    expect(inferChangeScope({ projectId: "test", repoRoot: root, text })).toEqual(
      known("src/real.ts"),
    );
  });

  it.each([
    "must not be changed",
    "should not be edited",
    "are not changed",
    "stay unchanged",
    "remain as they are",
    "need no changes",
  ])("excludes backticked settings that %s", (predicate) => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: `## 3. Done criteria\n\nProtected settings (\`lefthook.yml\`, \`.agents/\`, \`package.json\`, and so on) ${predicate}.`,
      }),
    ).toEqual({ paths: [], unknown: true });
  });

  it.each([
    "Fix `src/real.ts`. Do not change `CHANGELOG.md`.",
    "Do not change `CHANGELOG.md`, and fix `src/real.ts`.",
    "Do not change `CHANGELOG.md`, but fix `src/real.ts`.",
    "Do not change `CHANGELOG.md`; fix `src/real.ts`.",
    "Fix `src/real.ts` and do not touch `CHANGELOG.md`.",
    "Fix `src/real.ts` without changing `CHANGELOG.md`.",
    "Don't edit, rename, or delete `CHANGELOG.md`. Fix `src/real.ts`.",
    "Do **not** update `CHANGELOG.md`. Fix `src/real.ts`.",
    "Never modify CHANGELOG.md. Fix src/real.ts.",
    "Do not change any file except `src/real.ts`.",
    "`CHANGELOG.md`: do not change it. Fix `src/real.ts`.",
    "`CHANGELOG.md` must not be changed. Fix `src/real.ts`.",
    "`package.json`, `.agents/`, and `lefthook.yml` must not be changed; fix `src/real.ts`.",
    "`src/real.ts` handles the empty input, and `package.json` must not be changed.",
    "Fix `src/real.ts`, and `CHANGELOG.md` is not changed.",
    "`CHANGELOG.md` stays unchanged, and `src/real.ts` gets the fix.",
    "Leave `CHANGELOG.md` unchanged and fix `src/real.ts`.",
    "Keep `CHANGELOG.md` as is. Fix `src/real.ts`.",
    "No changes to `CHANGELOG.md`. Fix `src/real.ts`.",
    "- Do not change `CHANGELOG.md`.\n- Fix `src/real.ts`.",
    "Do not change the protected settings (`package.json`,\n`lefthook.yml`, and so on). Fix `src/real.ts`.",
    "| Constraint | Do not change `CHANGELOG.md` | Target | Fix `src/real.ts` |",
    "Do not change `src/real.ts` here. Fix `src/real.ts` in the other case.",
  ])("preserves positive paths beside negative English clauses: %s", (text) => {
    expect(inferChangeScope({ projectId: "test", repoRoot: root, text })).toEqual(
      known("src/real.ts"),
    );
  });

  // 迷う形は外さない。外し過ぎると、同じファイルを並行して変えてしまう。
  it.each([
    "Runs that do not update `src/real.ts` are wrong.",
    "`src/real.ts` does not change when the option is set.",
    "The command cannot update `src/real.ts`.",
    "Fix `src/real.ts` so that callers do not change the API.",
    "When you fix `src/real.ts`, do not change the API.",
  ])("keeps a path in English prose that is not an instruction to leave it: %s", (text) => {
    expect(inferChangeScope({ projectId: "test", repoRoot: root, text })).toEqual(
      known("src/real.ts"),
    );
  });

  it("reads item inputs but not the procedures of a plan made from the English template", () => {
    const template = readFileSync(
      join(__dirname, "../../../../docs/en/specdojo/exec-templates/xep-register-template.md"),
      "utf8",
    );
    const infer = (text: string) => inferChangeScope({ projectId: "test", repoRoot: root, text });

    expect(
      infer(
        template
          .replace("_PJR_DESCRIPTION_", "Change `src/exec/run.ts#resume`.")
          .replace("_REGISTER_INPUT_", "## Ticket inputs (premises)\n\n`src/input.ts`")
          .replace("_GRADE_FINDINGS_", "- Fix `src/finding.ts`.")
          .replace("_COMMON_CONVENTIONS_", "## Common: conventions\n\nRead `package.json`."),
      ),
    ).toEqual({
      paths: ["project:src/exec/run.ts", "project:src/finding.ts", "project:src/input.ts"],
      unknown: false,
    });
    expect(infer(template)).toEqual({ paths: [], unknown: true });
  });

  it("keeps later English sections and leaves out the shared procedures", () => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: [
          "# Edit Plan: task",
          "## 1. Target deliverable",
          "`docs/output.md`",
          "## 2. New kata to create",
          "`docs/new-rulebook.md`",
          "## 3. Approach",
          "Read `src/common-procedure.ts`.",
          "### Findings expanded from the grade result",
          "Fix `src/finding.ts`.",
          "### 3.1. Record the rationale",
          "Read `src/common-record.ts`.",
          "## 4. Completion steps",
          "Read `src/common-check.ts`.",
          "## Additional done criteria of the ticket",
          "Change `src/additional.ts`.",
        ].join("\n"),
      }),
    ).toEqual({
      paths: [
        "project:docs/new-rulebook.md",
        "project:docs/output.md",
        "project:src/additional.ts",
        "project:src/finding.ts",
      ],
      unknown: false,
    });
  });

  it("keeps explicit targets and positive protected paths despite negative prose", () => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        targets: [".agents/worker.md"],
        targetPath: "CHANGELOG.md",
        text: `${unchangedConditions}\n\`package.json\` を変更する。`,
      }),
    ).toEqual({
      paths: ["project:.agents/worker.md", "project:CHANGELOG.md", "project:package.json"],
      unknown: false,
    });
  });

  it("still waits for integration when inferred function references overlap", async () => {
    const infer = (reference: string) =>
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: `## 完了条件\n\n\`${reference}\` を修正する。${unchangedConditions}`,
      });
    const firstScope = infer("src/exec/run/lifecycle-commands.ts#resume");
    const secondScope = infer("src/exec/run/lifecycle-commands.ts:42:3");
    expect(scopeOverlap(firstScope, secondScope)).toBe(
      "project:src/exec/run/lifecycle-commands.ts <> project:src/exec/run/lifecycle-commands.ts",
    );
    const gate = new ChangeScopeGate(root);
    const first = remember(await gate.acquire("PJR-ED0K", firstScope));
    expect(await gate.tryAcquire("PJR-1GCD", secondScope)).toBeNull();
    await first.finish(true);
    const second = remember(await gate.acquire("PJR-1GCD", secondScope));
    expect(second.waits).toMatchObject([{ blocker: "PJR-ED0K" }]);
  });

  it("does not treat prose alternatives or per-item bookkeeping as implementation paths", () => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: "executor/reporter pipeline を使う。\n`docs/ja/projects/test/controls/project-register/pjr-ab12-topic.md`\n`docs/ja/projects/test/execution/runs/register/PJR-AB12/run/result.md`\n`docs/ja/projects/test/execution/conventions/snapshot.txt`",
      }),
    ).toEqual({ paths: [], unknown: true });
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        text: "`src/run.ts#resume` と `app:src/new.ts:42:3` と src/new.ts を変更する。",
      }),
    ).toEqual({
      paths: ["app:src/new.ts", "project:src/new.ts", "project:src/run.ts"],
      unknown: false,
    });
  });
  it("covers files, directories, glob prefixes and function/line references", () => {
    expect(normalizeScopePath("./src/exec/../exec/run/*.ts")).toBe("project:src/exec/run");
    expect(normalizeScopePath("src/exec/run.ts:48:3")).toBe("project:src/exec/run.ts");
    expect(normalizeScopePath("app:src/main.ts#resume")).toBe("app:src/main.ts");
    expect(normalizeScopePath("../../outside")).toBeUndefined();
    expect(normalizeScopePath("https://example.com/path")).toBeUndefined();
    expect(scopeOverlap(known("src/run"), known("src/run/a.ts"))).toContain("src/run");
    expect(scopeOverlap(known("src/run"), known("src/runner/a.ts"))).toBeUndefined();
    expect(
      scopeOverlap(known("src/a.ts"), { paths: ["app:src/a.ts"], unknown: false }),
    ).toBeUndefined();
  });

  it("resolves declared documents, uncreated target paths, and current prose without history", () => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        targets: ["test:design"],
        documentPaths: { "test:design": "docs/design.md:12" },
        text: "## 2. 入力\n\n`src/exec/run.ts` と src/exec/in-place.ts を変更する。\n\n## 5. 対応結果\n\n`src/old.ts`\n",
      }),
    ).toEqual({
      paths: ["project:docs/design.md", "project:src/exec/in-place.ts", "project:src/exec/run.ts"],
      unknown: false,
    });
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        targets: ["test:new"],
        targetPath: "docs/new.md",
      }),
    ).toEqual(known("docs/new.md"));
  });

  it("reserves authoring output without its sources or the whole kata directory", () => {
    const authoring = inferChangeScope({
      projectId: "test",
      repoRoot: root,
      targets: ["specdojo:new-template", "test:source"],
      approach: "template-authoring",
      documentPaths: {},
    });
    expect(authoring).toEqual(known("docs/ja/specdojo/templates/new-template.md"));
    const other = inferChangeScope({
      projectId: "test",
      repoRoot: root,
      targets: ["specdojo:other-template", "test:source"],
      approach: "template-authoring",
      documentPaths: {},
    });
    expect(scopeOverlap(authoring, other)).toBeUndefined();
  });

  it.each(["bootstrap", "bootstrap-finalize"] as const)(
    "reserves resolved kata files for %s without adding directory-wide scope",
    (approach) => {
      expect(
        inferChangeScope({
          projectId: "test",
          repoRoot: root,
          targets: ["test:design", "specdojo:design-rulebook"],
          approach,
          documentPaths: {
            "test:design": "docs/design.md",
            "specdojo:design-rulebook": "docs/ja/specdojo/rulebooks/design-rulebook.md",
          },
        }),
      ).toEqual({
        paths: ["project:docs/design.md", "project:docs/ja/specdojo/rulebooks/design-rulebook.md"],
        unknown: false,
      });
    },
  );

  it.each([
    ["rulebook-maintenance", "rulebooks", "rulebook"],
    ["recipe-maintenance", "recipes", "recipe"],
    ["sample-maintenance", "samples", "sample"],
    ["template-maintenance", "templates", "template"],
  ] as const)(
    "allows independent %s targets even after failure, but waits for the same kata file",
    async (approach, directory, kind) => {
      const path = (name: string) => `docs/ja/specdojo/${directory}/${name}-${kind}.md`;
      const infer = (name: string) =>
        inferChangeScope({
          projectId: "test",
          repoRoot: root,
          targets: [`specdojo:${name}-${kind}`],
          approach,
          documentPaths: { [`specdojo:${name}-${kind}`]: path(name) },
        });
      const firstScope = infer("first");
      const secondScope = infer("second");
      expect(firstScope).toEqual(known(path("first")));
      expect(secondScope).toEqual(known(path("second")));
      expect(scopeOverlap(firstScope, secondScope)).toBeUndefined();
      const gate = new ChangeScopeGate(root);
      const first = remember(await gate.acquire("T-FIRST", firstScope));
      const second = await gate.tryAcquire("T-SECOND", secondScope);
      expect(second).not.toBeNull();
      expect(remember(second!).waits).toEqual([]);
      const sameFile = inferChangeScope({
        projectId: "test",
        repoRoot: root,
        targetPath: path("first"),
        approach,
      });
      expect(scopeOverlap(firstScope, sameFile)).toBe(
        `project:${path("first")} <> project:${path("first")}`,
      );
      expect(await gate.tryAcquire("T-SAME", sameFile)).toBeNull();
      await first.finish(true);
      const same = remember(await gate.acquire("T-SAME", sameFile));
      expect(same.waits).toMatchObject([{ blocker: "T-FIRST" }]);
      await same.finish(false);
      await second!.finish(true);
      const afterFailure = await gate.tryAcquire("T-INDEPENDENT", secondScope);
      expect(afterFailure).not.toBeNull();
      expect(remember(afterFailure!).waits).toEqual([]);
    },
  );

  it("keeps explicitly declared kata directories and unresolved target uncertainty", () => {
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        targets: ["docs/ja/specdojo/rulebooks/"],
        approach: "rulebook-maintenance",
      }),
    ).toEqual(known("docs/ja/specdojo/rulebooks"));
    expect(
      inferChangeScope({
        projectId: "test",
        repoRoot: root,
        targets: ["test:missing"],
        approach: "rulebook-maintenance",
        documentPaths: {},
      }),
    ).toEqual({ paths: [], unknown: true });
  });

  it("reserves the shared catalog index and distinguishes independent strategy tracks", () => {
    const base = {
      projectId: "test",
      repoRoot: root,
      catalogPath: join(root, "catalog"),
      schedulePath: join(root, "schedule"),
    };
    const catalog = (id: string) =>
      inferChangeScope({ ...base, approach: "catalog-planning", targets: [`domain:${id}`] });
    expect(scopeOverlap(catalog("architecture"), catalog("business"))).toContain("project:catalog");
    const strategy = (id: string) =>
      inferChangeScope({ ...base, approach: "strategy-planning", targets: [`track:${id}`] });
    expect(strategy("one").unknown).toBe(false);
    expect(scopeOverlap(strategy("one"), strategy("two"))).toBeUndefined();
  });
});

/** A gate that sees the given remains of stopped runs; the others cannot be inspected. */
function inspecting(
  owners: Record<string, Partial<Omit<ScopeOwnerInspection, "changes">> & { changes?: string[] }>,
): ChangeScopeGate {
  return new ChangeScopeGate(root, "parallel", {}, undefined, inspector(owners));
}

function inspector(owners: Parameters<typeof inspecting>[0]) {
  return (item: string): ScopeOwnerInspection => ({
    releasable: false,
    removed: false,
    detail: "detail",
    releaseCommand: `release ${item}`,
    ...owners[item],
    changes: () => owners[item]?.changes,
  });
}

/** The reservation and lock left by a run whose process was killed while it held them. */
function writeCrashed(item: string, path: string, pid: number) {
  const directory = join(root, "exec/.locks/change-scopes");
  const key = createHash("sha256").update(item).digest("hex");
  const lock = join(directory, `${key}.lock`);
  const record = join(directory, `${key}.json`);
  mkdirSync(lock, { recursive: true });
  writeFileSync(record, JSON.stringify({ item, scope: known(path), state: "running" }));
  writeFileSync(
    join(lock, "owner.json"),
    JSON.stringify({ actor: "change-scope", token: "crashed", pid }),
  );
  const old = new Date(Date.now() - 60_000);
  utimesSync(lock, old, old);
  return { lock, record };
}
const printed = () =>
  vi
    .mocked(process.stdout.write)
    .mock.calls.map(([text]) => String(text))
    .join("");
// Above the largest PID that Linux and macOS assign, so no such process can exist.
const EXITED_PID = 2 ** 30;

describe("reservations left by a stopped run", () => {
  it("releases the reservation and the lock of a killed run that left nothing, and says so", async () => {
    const { lock, record } = writeCrashed("T-OLD", "src/run.ts", EXITED_PID);
    const gate = inspecting({ "T-OLD": { releasable: true } });
    const next = remember(await gate.acquire("T-NEXT", known("src/run.ts")));
    expect(next.waits).toEqual([]);
    expect(existsSync(record)).toBe(false);
    expect(existsSync(lock)).toBe(false);
    expect(printed()).toContain("[scope] released: T-OLD");
  });

  it("keeps a stale reservation whole while its process still exists", async () => {
    const { record } = writeCrashed("T-OLD", "src/run.ts", process.pid);
    const gate = inspecting({ "T-OLD": { releasable: true, changes: [] } });
    await expect(gate.tryAcquire("T-NEXT", known("src/run.ts"))).rejects.toThrow(
      /unintegrated T-OLD/,
    );
    expect(existsSync(record)).toBe(true);
    // A PID can be reused, so a person who knows that the run ended can still release it.
    expect((await gate.release("T-OLD")).released).toBe(true);
    expect(existsSync(record)).toBe(false);
  });

  it("waits only for the files that a stopped run changed", async () => {
    const gate = inspecting({
      "PJR-STOP": { changes: ["project:src/changed.ts"] },
      "PJR-NONE": { changes: [] },
    });
    const scope = {
      paths: ["project:package.json", "project:src/changed.ts"],
      unknown: false,
    };
    await (await gate.acquire("PJR-STOP", scope)).finish(false);
    await (await gate.acquire("PJR-NONE", known("docs"))).finish(false);
    remember(await gate.acquire("PJR-NEXT", known("package.json")));
    remember(await gate.acquire("PJR-DOCS", known("docs/a.md")));
    await expect(gate.acquire("PJR-SAME", known("src/changed.ts"))).rejects.toThrow(
      "resume/retry PJR-STOP first (detail)",
    );
    // A resumed run reserves its whole estimated scope again.
    expect(await gate.tryAcquire("PJR-STOP", scope)).toBeNull();
  });

  it("keeps the whole scope when the changes cannot be determined", async () => {
    const gate = inspecting({});
    await (await gate.acquire("PJR-STOP", known("package.json"))).finish(false);
    await expect(gate.acquire("PJR-NEXT", known("package.json"))).rejects.toThrow(
      /unintegrated PJR-STOP/,
    );
  });

  it("tells how to release a task that left the schedule, and releases only such a task", async () => {
    const gate = inspecting({ "T-GONE": { removed: true } });
    await (await gate.acquire("T-GONE", known("docs/a.md"))).finish(false);
    await (await gate.acquire("T-STOP", known("docs/b.md"))).finish(false);
    await expect(gate.acquire("T-NEXT", known("docs/a.md"))).rejects.toThrow(
      /T-GONE is no longer in the schedule.*release T-GONE/,
    );
    expect(await gate.release("T-STOP")).toEqual({
      released: false,
      message: "T-STOP was not released (detail); resume T-STOP and integrate it",
    });
    expect((await gate.release("T-GONE")).released).toBe(true);
    const next = remember(await gate.acquire("T-NEXT", known("docs/a.md")));
    expect(next.waits).toMatchObject([{ blocker: "T-GONE" }]);
    expect((await gate.release("T-NEXT")).message).toContain("is running");
    expect((await gate.release("T-GONE")).message).toContain("no reservation");
  });

  it("reports each reservation with the items waiting for it until they start", async () => {
    const owners = { "T-STOP": { changes: ["project:docs/b.md"] }, "T-GONE": { removed: true } };
    const gate = inspecting(owners);
    const report = () => formatChangeScopeReport(root, inspector(owners));
    expect(report()).toBe("change scope reservations: 0\n");

    const running = await gate.acquire("T-RUN", known("docs/a.md"));
    expect(await gate.tryAcquire("T-NEXT", known("docs/a.md"))).toBeNull();
    await (await gate.acquire("T-STOP", known("docs/b.md"))).finish(false);
    await (await gate.acquire("T-GONE", known("docs/c.md"))).finish(false);
    await expect(gate.tryAcquire("T-LATE", known("docs/b.md"))).rejects.toThrow();
    const text = report();
    expect(text).toContain("change scope reservations: 3");
    expect(text).toContain(`T-RUN: running (pid ${process.pid})`);
    expect(text).toContain("waiting: T-NEXT — project:docs/a.md <> project:docs/a.md (since ");
    expect(text).toContain("waiting: T-LATE — project:docs/b.md");
    expect(text).toContain("next: resume T-STOP and integrate it");
    expect(text).toContain(
      "no longer in the schedule; if its changes are not needed, run: release",
    );

    // The waiters survive a failure of the blocking run, and leave the list once they start.
    await running.finish(false);
    expect(report()).toContain("waiting: T-NEXT");
    remember(await gate.acquire("T-NEXT", known("docs/other.md")));
    expect(report()).not.toContain("waiting: T-NEXT");
  });
});

describe("change scope reservations", () => {
  it.each([false, true])(
    "preserves convention expansion and checkpoint snapshots after wait notes (legacy: %s)",
    (legacy) => {
      mkdirSync(join(root, ".git"));
      const plan = join(root, "plan.md");
      const conventions = "## 共通規約\n\nresult の必須セクションを記入する。\n";
      const stored = storePlanConventions(conventions, root, plan);
      const ref = legacy
        ? stored.replace(/^`共通規約 sha256:([^`]+)` `([^`]+)`$/, "[共通規約 sha256:$1]($2)")
        : stored;
      writeFileSync(plan, `# Edit Plan\n\n${ref}\n`);
      const snapshots = planConventionsFiles(readFileSync(plan, "utf8"), root);
      appendScopeWaitNotes(plan, [
        {
          item: "PJR-1GCD",
          blocker: "PJR-ED0K",
          overlap: "project:src/run.ts",
          at: "2026-11-17T00:00:00Z",
        },
      ]);
      expect(planConventionsFiles(readFileSync(plan, "utf8"), root)).toEqual(snapshots);
      expect(snapshots).toHaveLength(1);
      const prompt = readPlanFile(plan);
      expect(prompt).toContain(conventions.trimEnd());
      expect(prompt).toContain("変更範囲による実行待ち");
      expect(prompt).not.toContain("共通規約 sha256:");
    },
  );
  it("keeps overlap blocked through integration while allowing unrelated work, and records why", async () => {
    const a = new ChangeScopeGate(root);
    const b = new ChangeScopeGate(root);
    const first = remember(await a.acquire("PJR-ED0K", known("src/exec/run")));
    const independent = remember(await b.acquire("PJR-OTHER", known("src/catalog")));
    expect(independent.waits).toEqual([]);
    expect(await b.tryAcquire("PJR-1GCD", known("src/exec/run/lifecycle-commands.ts"))).toBeNull();
    // Executor completion alone cannot release the reservation.
    expect(await b.tryAcquire("PJR-1GCD", known("src/exec/run/lifecycle-commands.ts"))).toBeNull();
    await first.finish(true);
    leases = leases.filter((lease) => lease !== first);
    const second = remember(
      await b.acquire("PJR-1GCD", known("src/exec/run/lifecycle-commands.ts")),
    );
    expect(second.waits).toMatchObject([
      { item: "PJR-1GCD", blocker: "PJR-ED0K", overlap: expect.stringContaining("src/exec/run") },
    ]);
    const plan = join(root, "plan.md");
    writeFileSync(plan, "# Plan\n");
    appendScopeWaitNotes(plan, second.waits);
    expect(readFileSync(plan, "utf8")).toContain("PJR-ED0K");
    expect(readFileSync(join(root, "exec/.locks/change-scopes/waits.jsonl"), "utf8")).toContain(
      "PJR-1GCD",
    );
  });

  it("retains a failed integration barrier and permits the same item to resume", async () => {
    const gate = new ChangeScopeGate(root);
    const first = await gate.acquire("PJR-ED0K", known("src/exec/run.ts"));
    await first.finish(false);
    await expect(gate.acquire("PJR-1GCD", known("src/exec/run.ts"))).rejects.toThrow(
      /unintegrated PJR-ED0K/,
    );
    const resumed = await gate.acquire("PJR-ED0K", known("src/exec/run.ts"));
    await resumed.finish(true);
    remember(await gate.acquire("PJR-1GCD", known("src/exec/run.ts")));
  });

  // PJR-65DF
  it.each(["parallel", "serialize"] as const)(
    "runs a read-only item beside overlapping, unknown and unintegrated work (%s)",
    async (policy) => {
      const gate = new ChangeScopeGate(root, policy);
      remember(await gate.acquire("PJR-READ", readOnlyChangeScope()));
      const writer = remember(await gate.acquire("PJR-ED0K", known("src/exec/run.ts")));
      const second = remember(await gate.acquire("PJR-REA2", readOnlyChangeScope()));
      expect(writer.waits).toEqual([]);
      expect(second.waits).toEqual([]);
      // The same item still runs only once at a time.
      expect(await gate.tryAcquire("PJR-READ", readOnlyChangeScope())).toBeNull();
      await writer.finish(false);
      leases = leases.filter((lease) => lease !== writer);
      const third = remember(await gate.acquire("PJR-REA3", readOnlyChangeScope()));
      expect(third.waits).toEqual([]);
      await expect(gate.acquire("PJR-1GCD", known("src/exec/run.ts"))).rejects.toThrow(
        /unintegrated PJR-ED0K/,
      );
    },
  );

  it("does not inherit the scope of a run made before the read-only declaration", async () => {
    const gate = new ChangeScopeGate(root);
    await (await gate.acquire("PJR-READ", known("src/exec/run.ts"))).finish(false);
    await (await gate.acquire("PJR-READ", readOnlyChangeScope())).finish(false);
    remember(await gate.acquire("PJR-1GCD", known("src/exec/run.ts")));
    remember(await gate.acquire("PJR-READ", readOnlyChangeScope()));
  });

  it("releases a reservation and its lock when preparation fails", async () => {
    const gate = new ChangeScopeGate(root);
    const lease = await gate.acquire("T-SETUP", known("src/run.ts"));
    await lease.cancelPreparation();
    await lease.cancelPreparation();
    const key = createHash("sha256").update("T-SETUP").digest("hex");
    expect(existsSync(join(root, "exec/.locks/change-scopes", `${key}.json`))).toBe(false);
    expect(existsSync(join(root, "exec/.locks/change-scopes", `${key}.lock`))).toBe(false);
    remember(await gate.acquire("T-NEXT", known("src/run.ts")));
  });

  it("restores the prior barrier when preparation of a retry fails", async () => {
    const gate = new ChangeScopeGate(root);
    const first = await gate.acquire("T-RETRY", known("src/old.ts"));
    await first.finish(false);
    const retry = await gate.acquire("T-RETRY", known("src/new.ts"));
    await retry.cancelPreparation();
    await expect(gate.tryAcquire("T-NEXT", known("src/old.ts"))).rejects.toThrow(
      /unintegrated T-RETRY/,
    );
    remember(await gate.acquire("T-OTHER", known("src/new.ts")));
  });

  it.each(["blocked", "running"])(
    "removes an unstarted legacy %s reservation without a lock",
    async (state) => {
      const gate = inspecting({ "T-OLD": { releasable: true } });
      const key = createHash("sha256").update("T-OLD").digest("hex");
      const record = join(root, "exec/.locks/change-scopes", `${key}.json`);
      mkdirSync(join(root, "exec/.locks/change-scopes"), { recursive: true });
      writeFileSync(record, JSON.stringify({ item: "T-OLD", scope: known("src/run.ts"), state }));
      const next = remember(await gate.acquire("T-NEXT", known("src/run.ts")));
      expect(next.waits).toEqual([]);
      expect(existsSync(record)).toBe(false);
    },
  );

  it("does not inherit an unstarted item's obsolete scope when retrying it", async () => {
    const firstGate = new ChangeScopeGate(root);
    const old = await firstGate.acquire("T-OLD", known("src/old.ts"));
    await old.finish(false);
    const gate = inspecting({ "T-OLD": { releasable: true } });
    remember(await gate.acquire("T-OLD", known("src/new.ts")));
    remember(await gate.acquire("T-NEXT", known("src/old.ts")));
  });

  // Without a recorded owner, a stale lock does not prove that the process has ended.
  it.each([false, true])("retains an unstarted item's existing lock (stale: %s)", async (stale) => {
    const gate = inspecting({ "T-OLD": { releasable: true } });
    const key = createHash("sha256").update("T-OLD").digest("hex");
    const directory = join(root, "exec/.locks/change-scopes");
    const lock = join(directory, `${key}.lock`);
    mkdirSync(lock, { recursive: true });
    writeFileSync(
      join(directory, `${key}.json`),
      JSON.stringify({ item: "T-OLD", scope: known("src/run.ts"), state: "running" }),
    );
    if (stale) {
      const old = new Date(Date.now() - 60_000);
      utimesSync(lock, old, old);
      await expect(gate.tryAcquire("T-NEXT", known("src/run.ts"))).rejects.toThrow(
        /unintegrated T-OLD/,
      );
    } else {
      expect(await gate.tryAcquire("T-NEXT", known("src/run.ts"))).toBeNull();
    }
    expect(existsSync(join(directory, `${key}.json`))).toBe(true);
  });

  it("ignores and removes a blocked reservation of an item that reached a terminal status", async () => {
    const terminal = new Set(["PJR-SGFC"]);
    const gate = new ChangeScopeGate(root, "parallel", {}, (item) => terminal.has(item));
    const rejected = await gate.acquire("PJR-SGFC", known("src/exec/run.ts"));
    await rejected.finish(false);
    const next = remember(await gate.acquire("PJR-YS9M", known("src/exec/run.ts")));
    expect(next.waits).toEqual([]);
    const key = createHash("sha256").update("PJR-SGFC").digest("hex");
    expect(existsSync(join(root, "exec/.locks/change-scopes", `${key}.json`))).toBe(false);
  });

  it("keeps blocking on a blocked reservation of an item that is not terminal", async () => {
    const gate = new ChangeScopeGate(root, "parallel", {}, () => false);
    const waiting = await gate.acquire("PJR-WAIT", known("src/exec/run.ts"));
    await waiting.finish(false);
    await expect(gate.acquire("PJR-NEXT", known("src/exec/run.ts"))).rejects.toThrow(
      /unintegrated PJR-WAIT/,
    );
  });

  it("clears a failure barrier after a standalone schedule resume integrates", async () => {
    const gate = new ChangeScopeGate(root);
    const failed = await gate.acquire("T-ONE", known("docs/design.md"));
    await failed.finish(false);
    await gate.clearIntegrated("T-ONE");
    remember(await gate.acquire("T-TWO", known("docs/design.md")));
  });

  it("treats a crashed holder as unintegrated until the same item resumes", async () => {
    const gate = new ChangeScopeGate(root);
    const key = createHash("sha256").update("PJR-ED0K").digest("hex");
    const directory = join(root, "exec/.locks/change-scopes");
    const lock = join(directory, `${key}.lock`);
    mkdirSync(lock, { recursive: true });
    writeFileSync(
      join(directory, `${key}.json`),
      JSON.stringify({ item: "PJR-ED0K", scope: known("src/run.ts"), state: "running" }),
    );
    writeFileSync(
      join(lock, "owner.json"),
      JSON.stringify({ actor: "change-scope", token: "crashed", pid: 999999 }),
    );
    const old = new Date(Date.now() - 60_000);
    utimesSync(lock, old, old);
    await expect(gate.tryAcquire("PJR-1GCD", known("src/run.ts"))).rejects.toThrow(
      /unintegrated PJR-ED0K/,
    );
    const resumed = remember(await gate.acquire("PJR-ED0K", known("src/run.ts")));
    expect(await gate.tryAcquire("PJR-1GCD", known("src/run.ts"))).toBeNull();
    await resumed.finish(true);
    remember(await gate.acquire("PJR-1GCD", known("src/run.ts")));
  });

  it("allows choosing whether unknown scope blocks other items", async () => {
    expect(parseUnknownScopePolicy()).toBe("parallel");
    expect(() => parseUnknownScopePolicy("invalid")).toThrow(/unknown-scope/);
    const unknown = { paths: [], unknown: true };
    const parallel = new ChangeScopeGate(root);
    const optedOut = remember(await parallel.acquire("unknown-parallel", unknown));
    const first = remember(await parallel.acquire("known", known("src/a.ts")));
    await optedOut.finish(true);
    leases = leases.filter((lease) => lease !== optedOut);
    const serial = new ChangeScopeGate(root, "serialize");
    expect(await serial.tryAcquire("unknown-serial", unknown)).toBeNull();
    await first.finish(true);
    leases = leases.filter((lease) => lease !== first);
    // The unknown parallel item opts out; the serial item itself blocks subsequent known work.
    const second = remember(await serial.acquire("unknown-serial", unknown));
    expect(second.waits[0]?.blocker).toBe("known");
    expect(await parallel.tryAcquire("other-known", known("src/b.ts"))).toBeNull();
  });
});
