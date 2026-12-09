import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { targetedProductRepos } from "../../../../src/exec/executor-outcome-checks.js";
import { editOutcomeFailure, planTextForTargets } from "../../../../src/exec/run/agent-pipeline.js";
import type { ProductWorktree } from "../../../../src/exec/worktree.js";

// PJR-A9S4: 共通の規約の節と [[id]] の展開で plan に入る `cli:docs/...` を、プロダクトリポジトリの
// 対象と数えない。2026-12-08 の PJR-JSEY の run と同じ形の plan で確かめる。

const CONVENTIONS_REF =
  "`共通規約 sha256:0000000000000000000000000000000000000000000000000000000000000000` " +
  "`docs/ja/projects/prj-0001/execution/conventions/0000.txt`";

function rawPlan(body: string): string {
  return [
    "---",
    "specdojo:",
    "  task_id: PJR-JSEY",
    "  mode: edit",
    "  origin: register",
    "---",
    "",
    "# Edit Plan: PJR-JSEY",
    "",
    body,
    "",
    CONVENTIONS_REF,
    "",
  ].join("\n");
}

// readPlanFile と expandPromptRefs の後の文面: 規約の節が展開され、[[specdojo:...]] が cli:docs/... になる。
function expandedPrompt(body: string): string {
  return [
    "---",
    "specdojo:",
    "  task_id: PJR-JSEY",
    "  mode: edit",
    "  origin: register",
    "---",
    "",
    "# Edit Plan: PJR-JSEY",
    "",
    body,
    "",
    "## 共通: 記法・成果物規約",
    "",
    "作業を始める前に、共通の規約の詳細 `cli:docs/ja/specdojo/exec-templates/xp-common-conventions-template.md`、" +
      "`cli:docs/ja/specdojo/exec-templates/xep-common-conventions-template.md` を読み、その内容に従う。",
    "",
  ].join("\n");
}

describe("editOutcomeFailure product targets (PJR-A9S4)", () => {
  let dir: string;
  // 存在しないパスのプロダクトは変更なしとして扱われる（productHasPendingWork が false）。
  let products: ProductWorktree[];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "edit-outcome-targets-"));
    products = [{ name: "cli", path: join(dir, "missing-cli") } as ProductWorktree];
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function writePlan(body: string): string {
    const planPath = join(dir, "plan.md");
    writeFileSync(planPath, rawPlan(body), "utf8");
    return planPath;
  }

  function failure(planPath: string, prompt: string, hints: string[] = []): string | undefined {
    return editOutcomeFailure({
      mode: "edit",
      output: "",
      planPath,
      planPrompt: prompt,
      productWorktrees: products,
      hints,
      resumeHint: "specdojo exec resume",
    });
  }

  it("does not target cli for references expanded from the conventions section", () => {
    const body =
      "個票 `docs/ja/projects/prj-0001/controls/project-register/pjr-jsey.md` を更新する。";
    const planPath = writePlan(body);
    const prompt = expandedPrompt(body);

    // 展開後の文面だけで判定すると cli が対象になる（不具合の再現）。
    expect(targetedProductRepos({ productNames: ["cli"], plan: prompt })).toEqual(["cli"]);
    expect(planTextForTargets(planPath, prompt)).not.toContain("cli:docs/");
    expect(failure(planPath, prompt)).toBeUndefined();
  });

  it("still targets cli when the plan body before expansion references cli:src/<path>", () => {
    const body = "`cli:src/exec/run/agent-pipeline.ts` を直す。";
    const planPath = writePlan(body);

    expect(failure(planPath, expandedPrompt(body))).toMatch(/no product changes in cli/u);
  });

  it("still targets cli when the register targets name cli:<path>", () => {
    const body = "個票を更新する。";
    const planPath = writePlan(body);

    expect(
      failure(planPath, expandedPrompt(body), ["cli:src/exec/executor-outcome-checks.ts"]),
    ).toMatch(/no product changes in cli/u);
  });

  // PJR-C9ST: `specdojo:<path>` は SpecDojo のパッケージの中のパスで、同名のリポジトリを指さない。
  it("does not count specdojo:<path> package references as a repository target", () => {
    const plan = rawPlan(
      "共通の規約の詳細 `specdojo:docs/ja/specdojo/exec-templates/xp-common-conventions-template.md` を読む。" +
        "`npm run validate:schema:file -- --schema specdojo:docs/specdojo/schemas/v1/x.yaml` で検査する。",
    );
    expect(
      targetedProductRepos({
        productNames: ["specdojo", "cli"],
        plan,
        hints: ["specdojo:docs/ja/specdojo/exec-templates/xep-template.md"],
      }),
    ).toEqual([]);
    expect(
      targetedProductRepos({
        productNames: ["specdojo"],
        plan: rawPlan("`specdojo:src/index.ts` を直す。"),
      }),
    ).toEqual(["specdojo"]);
  });

  it("falls back to the prompt when the plan file cannot be read", () => {
    const missing = join(dir, "missing-plan.md");
    expect(planTextForTargets(missing, "prompt text")).toBe("prompt text");
  });
});
