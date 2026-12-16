import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { dump, load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGradeWorktreeRuntime } from "../../../src/exec/grade-worktree.js";
import { runGrade, type GradeRunOptions } from "../../../src/grade/run.js";
import type { GradeAgentRuntime } from "../../../src/shared/agent-plan.js";
import { gitOutput } from "../../../src/shared/git.js";
import { GRADE_RUN_MARKERS, writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

// PJR-QQRN: worktree は元の作業ツリーと深さが違うため、executor が開く path と記録に残す path が
// 分かれる。plan の path は worktree から開け、記録は --in-place と同じになる。
const KATA = "docs/ja/specdojo";
const PRODUCT = "../specdojo-cli";
const PRODUCT_RULEBOOK = `${PRODUCT}/${KATA}/rulebooks/widget-rulebook.md`;
const PRODUCT_SAMPLE = `${PRODUCT}/${KATA}/samples/widget-sample.md`;
const PRODUCT_GUIDE = `${PRODUCT}/docs/guide.md`;
const PROJECT_RULEBOOK = `${KATA}/rulebooks/local-rulebook.md`;
const PROJECT_SAMPLE = `${KATA}/samples/local-sample.md`;
const DONE_CRITERIA_MARKERS =
  "[DONE_CRITERIA]\nDC-001: satisfied: 手順がある。\n[END DONE_CRITERIA]\n";
// widget の文書だけに付く観点。反映のときに文書のメタ情報を読めないと、観点の組が plan とずれる。
const RULEBOOK_MARKERS = "[VIEWPOINT vp-rulebook]\nLEVEL: 4\nRulebook verified.\n[END VIEWPOINT]\n";

const originalCwd = process.cwd();
let workspace: string;
let root: string;
const git = (cwd: string, ...args: string[]) => gitOutput(cwd, args).trim();

type SeenPlan = { cwd: string; content: string; documents: string[] };
let plans: SeenPlan[] = [];

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function markdown(id: string, type: string, extra: Record<string, string> = {}): string {
  return `---\n${dump({ specdojo: { id, type, status: "draft", ...extra } })}---\n\n# ${id}\n\nContent to grade.\n`;
}

/** executor と同じく、plan に並んだ文書を作業ディレクトリから数えて集める。 */
function planDocuments(content: string): string[] {
  const items = content.slice(content.indexOf("## 2. 対象項目"), content.indexOf("## 3. 進め方"));
  return [...items.matchAll(/`([^`\s]+\.md)`/g)].map((match) => match[1]!);
}

const runtime: GradeAgentRuntime = {
  executePlan: async ({ planPath }) => {
    const content = readFileSync(planPath, "utf8");
    plans.push({ cwd: process.cwd(), content, documents: planDocuments(content) });
    return {
      actor: "grader",
      command: "test",
      execution: {
        result: "success",
        exitCode: 0,
        stdout: [
          GRADE_RUN_MARKERS,
          content.includes("[VIEWPOINT vp-rulebook]") ? RULEBOOK_MARKERS : "",
          content.includes("[DONE_CRITERIA]") ? DONE_CRITERIA_MARKERS : "",
        ].join(""),
        stderr: "",
      },
    };
  },
  resolveActor: () => "grader",
  worktree: createGradeWorktreeRuntime({
    installDependencies: () => undefined,
    generateArtifacts: () => undefined,
  }),
};

beforeEach(() => {
  plans = [];
  workspace = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-grade-plan-paths-")));
  root = join(workspace, "project");
  writeGradeRunFixture(root);

  const configPath = join(root, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  config.projects.test.repos = [{ name: "cli", path: PRODUCT }];
  writeFileSync(configPath, JSON.stringify(config));

  const viewpointsPath = join(root, "viewpoints.yaml");
  const viewpoints = load(readFileSync(viewpointsPath, "utf8")) as {
    viewpoints: Record<string, unknown>[];
  };
  viewpoints.viewpoints.push({
    ...viewpoints.viewpoints[0],
    id: "vp-rulebook",
    document_kinds: { include: ["specdojo:widget-rulebook"], unclassified: "exclude" },
  });
  writeFileSync(viewpointsPath, dump(viewpoints));

  for (const [base, name] of [
    [join(root, PRODUCT), "widget"],
    [root, "local"],
  ] as const) {
    write(
      join(base, KATA, `rulebooks/${name}-rulebook.md`),
      markdown(`specdojo:${name}-rulebook`, "rulebook", { sample: `specdojo:${name}-sample` }),
    );
    write(
      join(base, KATA, `samples/${name}-sample.md`),
      markdown(`specdojo:${name}-sample`, "project", { rulebook: `specdojo:${name}-rulebook` }),
    );
  }
  write(
    join(root, PRODUCT_GUIDE),
    markdown("cli-guide", "project", { rulebook: "specdojo:widget-rulebook" }),
  );
  write(
    join(root, "catalog/dct-guide.yaml"),
    dump({
      id: "test:dct-guide",
      type: "project",
      status: "draft",
      rulebook: "none",
      base_path: "cli:docs",
      groups: [
        {
          title: "Guide",
          deliverables: [
            {
              local_id: "cli-guide",
              name: "Guide",
              kind: "work",
              path: "guide.md",
              rulebook: "specdojo:widget-rulebook",
              done_criteria: [{ text: "手順がある", roles: ["QE"], viewpoint: "vp-content" }],
            },
          ],
        },
      ],
    }),
  );
  write(join(root, ".gitignore"), "execution/grade/generated/\nexecution/exec/.locks/\n");
  git(root, "init");
  git(root, "add", ".");
  git(root, "commit", "-m", "initial");
  process.chdir(root);
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  rmSync(workspace, { recursive: true, force: true });
});

const KATA_REQUEST: GradeRunOptions = {
  target: "kata",
  project: "test",
  paths: [PRODUCT_RULEBOOK, PROJECT_RULEBOOK],
  reference: PRODUCT_SAMPLE,
  runId: "kata",
};
const DELIVERABLE_REQUEST: GradeRunOptions = {
  target: "deliverable",
  project: "test",
  paths: [PRODUCT_GUIDE],
  runId: "deliverable",
};

/** 採点の記録をファイル名と中身で返す。採点の時刻だけは実行ごとに変わるため除く。 */
function records(): Record<string, string> {
  const files = git(
    root,
    "ls-files",
    "--",
    "execution/grade/results",
    "execution/grade/criteria",
  ).split("\n");
  return Object.fromEntries(
    files
      .filter(Boolean)
      .map((file) => [
        file,
        readFileSync(join(root, file), "utf8").replace(/^graded_at:.*$/m, "graded_at: -"),
      ]),
  );
}

async function recordsOf(execution: "worktree" | "in-place", parallel: number) {
  const head = git(root, "rev-parse", "HEAD");
  for (const request of [KATA_REQUEST, DELIVERABLE_REQUEST])
    await runGrade(
      { ...request, execution, parallel, commit: true, runId: `${request.runId}-${execution}` },
      runtime,
    );
  const result = records();
  git(root, "reset", "--hard", head);
  return result;
}

describe("grade run --worktree の path", () => {
  it.each([1, 2])("plan の文書を worktree から開ける（並列 %s）", async (parallel) => {
    await runGrade({ ...KATA_REQUEST, execution: "worktree", parallel }, runtime);
    await runGrade({ ...DELIVERABLE_REQUEST, execution: "worktree", parallel }, runtime);

    expect(plans).toHaveLength(3);
    const worktreeOf = (runId: string) => join(workspace, "worktrees", `test-grade-${runId}`);
    for (const plan of plans) {
      expect(plan.cwd.startsWith(join(workspace, "worktrees"))).toBe(true);
      expect(plan.documents.length).toBeGreaterThan(1);
    }
    const opened = (title: string) => {
      const plan = plans.find((item) => item.content.includes(`document_id\`: ${title}`))!;
      return new Set(plan.documents.map((path) => resolve(plan.cwd, path)));
    };
    const product = (path: string) => resolve(root, path);
    expect(opened("specdojo:widget-rulebook")).toEqual(
      new Set([product(PRODUCT_RULEBOOK), product(PRODUCT_SAMPLE)]),
    );
    expect(opened("specdojo:local-rulebook")).toEqual(
      new Set([
        join(worktreeOf("kata"), PROJECT_RULEBOOK),
        join(worktreeOf("kata"), PROJECT_SAMPLE),
        product(PRODUCT_SAMPLE),
      ]),
    );
    expect(opened("cli-guide")).toEqual(
      new Set([product(PRODUCT_GUIDE), product(PRODUCT_RULEBOOK), product(PRODUCT_SAMPLE)]),
    );
  });

  it("plan に文書を埋め込んでも worktree から開ける path を書く", async () => {
    await runGrade(
      { ...KATA_REQUEST, paths: [PRODUCT_RULEBOOK], execution: "worktree", embedDocuments: true },
      runtime,
    );

    expect(plans[0]!.content).toContain("1 | # specdojo:widget-rulebook");
    expect(plans[0]!.content).toContain(`#### 評価対象: \`../${PRODUCT_RULEBOOK}\``);
  });

  it.each([1, 2])("記録が --in-place と一致する（並列 %s）", async (parallel) => {
    const inPlace = await recordsOf("in-place", parallel);
    const worktree = await recordsOf("worktree", parallel);

    expect(Object.keys(inPlace)).toHaveLength(4);
    expect(worktree).toEqual(inPlace);
    const all = Object.values(worktree).join("\n");
    expect(all).toContain(`path: ${PRODUCT_RULEBOOK}`);
    expect(all).toContain(`path: ${PRODUCT_GUIDE}`);
    expect(all).toContain(`path: ${PROJECT_RULEBOOK}`);
  });

  it("失敗した文書の状態を記録の path で残し、worktree の --incomplete で拾い直す", async () => {
    const failing: GradeAgentRuntime = {
      ...runtime,
      executePlan: async () => ({
        actor: "grader",
        command: "test",
        execution: { result: "failure", exitCode: 1, stdout: "", stderr: "boom" },
      }),
    };
    const request = { ...KATA_REQUEST, paths: [PRODUCT_RULEBOOK], execution: "worktree" as const };
    await expect(runGrade({ ...request, runId: "first" }, failing)).rejects.toThrow(/incomplete/);
    const [state] = git(root, "ls-files", "--", "execution/grade/pipeline").split("\n");
    expect(JSON.parse(readFileSync(join(root, state!), "utf8")).document).toBe(PRODUCT_RULEBOOK);

    const retried = await runGrade({ ...request, runId: "second", incomplete: true }, runtime);

    expect(retried.documents.map(({ path, status }) => ({ path, status }))).toEqual([
      { path: PRODUCT_RULEBOOK, status: "complete" },
    ]);
    expect(existsSync(join(root, state!))).toBe(false);
  });
});
