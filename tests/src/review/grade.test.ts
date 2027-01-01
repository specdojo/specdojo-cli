import { describe, expect, it, vi } from "vitest";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { dump } from "js-yaml";
import type { GradeResult } from "../../../src/shared/grade-result.js";
import { gradeContentHash } from "../../../src/shared/grade-result.js";
import {
  classifyReviewGrade,
  decideReviewGradeAction,
  ensureReviewGrade,
  REVIEW_GRADE_MAX_ATTEMPTS,
  renderReviewGradeSummary,
  reviewGradeArgs,
  reviewGradeRunId,
} from "../../../src/review/grade.js";
import type { ReviewGradeFreshness } from "../../../src/review/grade.js";

const CONTENT = "---\nspecdojo:\n  id: cdfd-action\n---\n\n# CDFD Action\n";
const SIDECAR_PATH = "docs/ja/projects/prj-test/execution/grade/results/cdfd-action.yaml";

function gradeResult(overrides: Partial<GradeResult> = {}): GradeResult {
  return {
    version: 1,
    document: "cdfd-action",
    path: "docs/ja/product/cdfd-action.md",
    target: "deliverable",
    rubric: "grade-rubric-v2",
    verdict: "needs-work",
    score: 69,
    graded_at: "2026-09-27T15:21:10.689Z",
    graded_by: "codex-expert-executor",
    content_hash: gradeContentHash(CONTENT),
    categories: { quality: { score: 56 } },
    viewpoints: {
      "vp-qe-done-criteria": { level: 2, score: 50 },
      "vp-arc-document-structure": { level: 4, score: 100 },
      "vp-po-purpose-alignment": { level: 4, score: 100 },
    },
    finding_counts: { blocker: 0, major: 1, minor: 0, note: 0 },
    findings: [
      {
        id: "F-001",
        severity: "major",
        rule: "vp-qe-done-criteria",
        line: 12,
        anchor: "## 2. 完了条件",
        message: "The rationale for the completion criteria is insufficient.",
        message_ja: "完了条件の\n判定根拠が不足している",
      },
    ],
    ...overrides,
  };
}

function sidecar(result: GradeResult): string {
  return dump(result);
}

describe("classifyReviewGrade", () => {
  it("content_hash が一致する評価結果を最新と判定する", () => {
    const actual = classifyReviewGrade({
      content: CONTENT,
      sidecarPath: SIDECAR_PATH,
      sidecarContent: sidecar(gradeResult()),
    });

    expect(actual.state).toBe("fresh");
  });

  it("content_hash が一致しない評価結果を最新でないと判定する", () => {
    const actual = classifyReviewGrade({
      content: `${CONTENT}\n追記\n`,
      sidecarPath: SIDECAR_PATH,
      sidecarContent: sidecar(gradeResult()),
    });

    expect(actual.state).toBe("stale");
  });

  it("サイドカーがない場合は missing と判定する", () => {
    const actual = classifyReviewGrade({
      content: CONTENT,
      sidecarPath: SIDECAR_PATH,
      sidecarContent: undefined,
    });

    expect(actual).toEqual({ state: "missing", sidecarPath: SIDECAR_PATH });
  });

  it("サイドカーを解釈できない場合は理由付きで unreadable と判定する", () => {
    const actual = classifyReviewGrade({
      content: CONTENT,
      sidecarPath: SIDECAR_PATH,
      sidecarContent: "version: 2\n",
    });

    expect(actual.state).toBe("unreadable");
    expect(actual.state === "unreadable" && actual.reason).toMatch(/invalid grade result/);
  });
});

describe("decideReviewGradeAction", () => {
  const fresh: ReviewGradeFreshness = {
    state: "fresh",
    sidecarPath: SIDECAR_PATH,
    result: gradeResult(),
  };
  const stale: ReviewGradeFreshness = {
    state: "stale",
    sidecarPath: SIDECAR_PATH,
    result: gradeResult(),
  };

  it("評価結果が最新なら grade を再実行せず既存の結果を使う", () => {
    const actual = decideReviewGradeAction({
      freshness: fresh,
      dryRun: false,
    });

    expect(actual).toEqual({ run: false, outcome: { action: "skipped" } });
  });

  it.each([
    ["stale", stale],
    ["missing", { state: "missing", sidecarPath: SIDECAR_PATH } as ReviewGradeFreshness],
    [
      "unreadable",
      { state: "unreadable", sidecarPath: SIDECAR_PATH, reason: "bad" } as ReviewGradeFreshness,
    ],
  ])("評価結果が %s なら grade を実行する", (_state, freshness) => {
    const actual = decideReviewGradeAction({ freshness, dryRun: false });

    expect(actual).toEqual({ run: true });
  });

  it("評価対象を解決できない場合は理由を残して実行しない", () => {
    const actual = decideReviewGradeAction({
      freshness: { state: "unresolved", reason: "評価対象が存在しない: a.md" },
      dryRun: false,
    });

    expect(actual).toEqual({
      run: false,
      outcome: { action: "not-run", detail: "評価対象が存在しない: a.md" },
    });
  });

  it("dry-run では実行せず、通常は外部スクリプトなしで実行する", () => {
    expect(decideReviewGradeAction({ freshness: stale, dryRun: true })).toEqual({
      run: false,
      outcome: { action: "not-run", detail: "dry-run のため実行しない" },
    });
    expect(decideReviewGradeAction({ freshness: stale, dryRun: false })).toEqual({ run: true });
  });
});

describe("grade を実行しない理由の言語", () => {
  const notRun = async (subjectPath: string, locale?: "ja" | "en") =>
    ensureReviewGrade({
      taskId: "T-1",
      projectId: "prj-test",
      subjectPath,
      target: "deliverable",
      repoRoot: path.join(tmpdir(), "specdojo-review-grade-missing"),
      dryRun: true,
      ...(locale ? { locale } : {}),
    });

  it.each([
    [undefined, "評価対象のパスを解決できない", "評価対象が存在しない: a.md"],
    [
      "en",
      "cannot resolve the path of the grade subject",
      "the grade subject does not exist: a.md",
    ],
  ] as const)("%s の設定で画面に出す", async (locale, unresolved, missing) => {
    expect(await notRun("", locale)).toEqual({ action: "not-run", detail: unresolved });
    expect(await notRun("a.md", locale)).toEqual({ action: "not-run", detail: missing });
  });

  it("dry-run の理由を英語で返す", () => {
    expect(
      decideReviewGradeAction({
        freshness: { state: "missing", sidecarPath: SIDECAR_PATH },
        dryRun: true,
        locale: "en",
      }),
    ).toEqual({
      run: false,
      outcome: { action: "not-run", detail: "not executed because this is a dry run" },
    });
  });
});

describe("reviewGradeArgs", () => {
  it("deliverable は評価対象 1 件だけを grade パイプラインへ渡す", () => {
    const actual = reviewGradeArgs({
      runId: "review-T-1-20260928T000000Z",
      projectId: "prj-test",
      target: "deliverable",
      subjectPath: "docs/ja/product/cdfd-action.md",
    });

    expect(actual).toEqual([
      "grade",
      "run",
      "--isolate-pipeline-state",
      "--in-place",
      "--if-busy",
      "wait",
      "--run-id",
      "review-T-1-20260928T000000Z",
      "--project",
      "prj-test",
      "--target",
      "deliverable",
      "--path",
      "docs/ja/product/cdfd-action.md",
    ]);
  });

  it("kata は種類を問わず受け付けるよう --kind all を付ける", () => {
    const actual = reviewGradeArgs({
      runId: "r",
      projectId: "prj-test",
      target: "kata",
      subjectPath: "docs/ja/specdojo/rulebooks/cdfd-rulebook.md",
    });

    expect(actual).toContain("--kind");
    expect(actual[actual.indexOf("--kind") + 1]).toBe("all");
  });
});

describe("reviewGradeRunId", () => {
  it("タスク ID の記号を除き UTC 時刻を付ける", () => {
    const actual = reviewGradeRunId("prj-0001:PJR-KCMH", new Date("2026-09-28T09:15:15.123Z"));

    expect(actual).toBe("review-prj-0001-PJR-KCMH-20260928T091515Z");
  });
});

describe("ensureReviewGrade", () => {
  it("runs the packaged CLI without tools/grade and forwards the selected actor", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "specdojo-review-native-"));
    const previous = process.cwd();
    try {
      await mkdir(path.join(root, ".specdojo"));
      await writeFile(
        path.join(root, ".specdojo/specdojo.config.json"),
        JSON.stringify({
          version: 1,
          current_project: "test",
          projects: { test: { execution_path: "execution" } },
        }),
      );
      await writeFile(
        path.join(root, "subject.md"),
        "---\nspecdojo:\n  id: test:subject\n---\n\n# Subject\n",
      );
      process.chdir(root);
      const invoke = vi.fn().mockResolvedValue({ exitCode: 0, stderr: "" });
      const outcome = await ensureReviewGrade({
        taskId: "T-1",
        projectId: "test",
        subjectPath: "subject.md",
        target: "deliverable",
        repoRoot: root,
        dryRun: false,
        by: "grader-alias",
        invoke,
      });
      expect(outcome.action).toBe("executed");
      expect(invoke).toHaveBeenCalledWith(
        process.execPath,
        expect.arrayContaining(["grade", "run", "--by", "grader-alias", "--path", "subject.md"]),
        root,
      );
      await writeFile(
        path.join(root, "other.md"),
        "---\nspecdojo:\n  id: test:other\n---\n\n# Other\n",
      );
      const now = new Date("2026-11-14T00:00:00Z");
      const first = await ensureReviewGrade({
        taskId: "T-1",
        projectId: "test",
        subjectPath: "subject.md",
        target: "kata",
        repoRoot: root,
        dryRun: false,
        now,
        invoke,
      });
      const second = await ensureReviewGrade({
        taskId: "T-1",
        projectId: "test",
        subjectPath: "other.md",
        target: "kata",
        repoRoot: root,
        dryRun: false,
        now,
        invoke,
      });
      expect(
        first.action === "executed" && second.action === "executed" && first.runId !== second.runId,
      ).toBe(true);
      invoke
        .mockResolvedValueOnce({ exitCode: 1, stderr: "agent failed\n" })
        .mockResolvedValueOnce({ exitCode: 1, stderr: "agent failed\n" })
        .mockResolvedValueOnce({ exitCode: 1, stderr: "agent failed\n" });
      expect(
        await ensureReviewGrade({
          taskId: "T-1",
          projectId: "test",
          subjectPath: "subject.md",
          target: "deliverable",
          repoRoot: root,
          dryRun: false,
          invoke,
        }),
      ).toMatchObject({
        action: "failed",
        detail: "subject.md: exit 1: agent failed",
        attempts: REVIEW_GRADE_MAX_ATTEMPTS,
      });
    } finally {
      process.chdir(previous);
      await rm(root, { recursive: true, force: true });
    }
  });

  it("grade が失敗すると別の run id で再試行し、成功した試行の run id を返す", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "specdojo-review-retry-"));
    const previous = process.cwd();
    try {
      await mkdir(path.join(root, ".specdojo"));
      await writeFile(
        path.join(root, ".specdojo/specdojo.config.json"),
        JSON.stringify({
          version: 1,
          current_project: "test",
          projects: { test: { execution_path: "execution" } },
        }),
      );
      await writeFile(
        path.join(root, "subject.md"),
        "---\nspecdojo:\n  id: test:subject\n---\n\n# Subject\n",
      );
      process.chdir(root);
      const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
      const invoke = vi
        .fn()
        .mockResolvedValueOnce({ exitCode: 1, stderr: "CAUSE requires a preceding FINDING\n" })
        .mockResolvedValueOnce({ exitCode: 0, stderr: "" });

      const outcome = await ensureReviewGrade({
        taskId: "T-1",
        projectId: "test",
        subjectPath: "subject.md",
        target: "deliverable",
        repoRoot: root,
        dryRun: false,
        now: new Date("2026-11-15T00:00:00Z"),
        invoke,
      });

      expect(invoke).toHaveBeenCalledTimes(2);
      const runIds = invoke.mock.calls.map(([, args]) => {
        const list = args as string[];
        return list[list.indexOf("--run-id") + 1];
      });
      expect(runIds[1]).toBe(`${runIds[0]}-a2`);
      expect(outcome).toEqual({ action: "executed", runId: runIds[1] });
      expect(stderr).toHaveBeenCalledWith(
        expect.stringContaining("[grade] attempt 1/3 failed; retrying"),
      );
    } finally {
      vi.restoreAllMocks();
      process.chdir(previous);
      await rm(root, { recursive: true, force: true });
    }
  });

  it("評価対象が存在しない場合は grade を起動せず理由を返す", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "specdojo-review-grade-"));
    try {
      const invoke = vi.fn();

      const actual = await ensureReviewGrade({
        taskId: "T-1",
        projectId: "prj-test",
        subjectPath: "docs/missing.md",
        target: "deliverable",
        repoRoot: root,
        dryRun: false,
        invoke,
      });

      expect(actual).toEqual({
        action: "not-run",
        detail: "評価対象が存在しない: docs/missing.md",
      });
      expect(invoke).not.toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("renderReviewGradeSummary", () => {
  it("最新の評価結果を確定済みの事実として verdict と findings 付きで提示する", () => {
    const actual = renderReviewGradeSummary(
      { state: "fresh", sidecarPath: SIDECAR_PATH, result: gradeResult() },
      { action: "skipped" },
    );

    expect(actual).toContain("grade が確定済みの事実であり");
    expect(actual).toContain("観点を評価し直したり、同じ finding を改めて指摘したりしない");
    expect(actual).toContain("- runner の grade 実行: 省略した");
    expect(actual).toContain("- 鮮度: 最新");
    expect(actual).toContain("- `verdict`: `needs-work`");
    expect(actual).toContain("- `score`: 69");
    expect(actual).toContain("- finding 件数: blocker 0 / major 1 / minor 0 / note 0");
    expect(actual).toContain(
      "- `F-001` [major/`vp-qe-done-criteria`; line=12]: 完了条件の 判定根拠が不足している",
    );
  });

  it.each([
    ["ja", "依存先・型・観点・突き合わせ先の変化も見つからない"],
    ["en", "no change was found in the dependencies, the kata, the viewpoints"],
  ] as const)("最新と示すときに、内容のほかに確かめたものを示す（%s）", (locale, expected) => {
    const actual = renderReviewGradeSummary(
      { state: "fresh", sidecarPath: SIDECAR_PATH, result: gradeResult() },
      undefined,
      locale,
    );

    expect(actual).toContain(expected);
  });

  it.each([
    ["ja", "- 鮮度: 最新でない（評価の根拠が", "- 鮮度: 最新と確かめられない"],
    ["en", "- Freshness: not current (sources", "- Freshness: could not be confirmed as current"],
  ] as const)("変わった根拠と、比べられない理由を示す（%s）", (locale, changed, unchecked) => {
    const stale = { state: "stale", sidecarPath: SIDECAR_PATH, result: gradeResult() } as const;

    const actual = renderReviewGradeSummary(
      { ...stale, changedSources: ["dependency:doc-b", "rulebook"] },
      undefined,
      locale,
    );
    expect(actual).toContain(changed);
    expect(actual).toContain("`dependency:doc-b`, `rulebook`");

    const failed = renderReviewGradeSummary(
      { ...stale, sourceError: "broken catalog" },
      undefined,
      locale,
    );
    expect(failed).toContain(unchecked);
    expect(failed).toContain("broken catalog");
  });

  it("要再確認の観点と採点し直すコマンドを提示する", () => {
    const render = (result: GradeResult) =>
      renderReviewGradeSummary({ state: "fresh", sidecarPath: SIDECAR_PATH, result });
    const actual = render(
      gradeResult({
        recheck: [
          {
            viewpoint: "vp-po-purpose-alignment",
            level: 2,
            findings: [{ severity: "major", reason: "no-quote", message: "目的がない" }],
          },
        ],
      }),
    );
    expect(actual).toContain("- `vp-po-purpose-alignment`: 外す前の level 2（major/no-quote）");
    expect(actual).toContain("--without-previous-findings");
    expect(render(gradeResult())).not.toContain("要再確認");
  });

  it("判断待ちの印を finding と分けて提示する", () => {
    const render = (result: GradeResult) =>
      renderReviewGradeSummary({ state: "fresh", sidecarPath: SIDECAR_PATH, result });
    const actual = render(
      gradeResult({
        pending_decisions: [{ marker: "_ASSUMPTION_", line: 12, anchor: "_ASSUMPTION_: 上限" }],
      }),
    );
    expect(actual).toContain("判断待ちの印");
    expect(actual).toContain("- `_ASSUMPTION_` [line=12]");
    expect(render(gradeResult())).not.toContain("判断待ちの印");
  });

  it("evaluation 区分で絞らず、grade が判定した全観点を ID 順に提示する", () => {
    const actual = renderReviewGradeSummary({
      state: "fresh",
      sidecarPath: SIDECAR_PATH,
      result: gradeResult(),
    });

    const rows = actual.split("\n").filter((line) => line.startsWith("| `vp-"));
    expect(rows).toEqual([
      "| `vp-arc-document-structure` | 4 | 100 |",
      "| `vp-po-purpose-alignment` | 4 | 100 |",
      "| `vp-qe-done-criteria` | 2 | 50 |",
    ]);
  });

  it("content_hash が一致しない場合はその旨と変更前の評価であることを示す", () => {
    const actual = renderReviewGradeSummary(
      { state: "stale", sidecarPath: SIDECAR_PATH, result: gradeResult() },
      { action: "failed", runId: "review-T-1-a3", detail: "exit 1: agent limit", attempts: 3 },
    );

    expect(actual).toContain(
      "- runner の grade 実行: 3 回試して失敗した（最後の run id: `review-T-1-a3`; exit 1: agent limit）。runner はこの review タスクを完了にせず blocked にする",
    );
    expect(actual).toContain(
      "- 鮮度: 最新でない（評価対象の `content_hash` が評価結果の `content_hash` と一致しない）",
    );
    expect(actual).toContain("変更前の内容に対する評価結果");
    expect(actual).toContain("- `verdict`: `needs-work`");
  });

  it("評価結果がない場合は評価値を出さずに不在を示す", () => {
    const actual = renderReviewGradeSummary({ state: "missing", sidecarPath: SIDECAR_PATH });

    expect(actual).toContain("- 鮮度: 評価結果がない");
    expect(actual).not.toContain("`verdict`");
  });
});
