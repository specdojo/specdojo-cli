import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runInPlaceMode } from "../../../../src/exec/run/in-place.js";
import { spawnBlock, spawnClaim, spawnComplete } from "../../../../src/exec/run/mode-shared.js";
import { gradeBeforeReviewPlan } from "../../../../src/exec/run/schedule-prepare.js";
import { listRunRecords } from "../../../../src/exec/run-records.js";
import { REVIEW_STOP_REASON_CASES, type ReviewStopReasonCase } from "./review-stop-reason-cases.js";

vi.mock(import("../../../../src/exec/run/mode-shared.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  spawnBlock: vi.fn(),
  spawnClaim: vi.fn(),
  spawnComplete: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/schedule-prepare.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  gradeBeforeReviewPlan: vi.fn(),
}));

const TASK_ID = "T-TEST-doc-010";
const REVIEWER = "test-reviewer";
const SUBJECT = "docs/test/doc.md";
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const originalCwd = process.cwd();

const RESULT_TEMPLATE =
  "_FRONTMATTER_\n\n# Review Result\n\n## 1. 評価結果の確認\n\nOK\n\n## 2. 判定理由\n\n- OK\n\n" +
  "## 3. 改善\n\n- なし\n\n- verdict: _TODO_\n\n## 4. approach の確認\n\nOK\n";

// The agent is a real child process, so it gets its edits from a file that the test writes.
const REVIEW_AGENT = `
const fs = require("node:fs");
const path = require("node:path");
fs.readFileSync(0, "utf8");
const edit = JSON.parse(fs.readFileSync("agent-edit.json", "utf8"));
const result = fs.readdirSync("execution", { recursive: true })
  .map((file) => path.join("execution", file))
  .find((file) => path.basename(file) === "result.md");
let content = fs.readFileSync(result, "utf8").replace(/^- verdict:.*$/mu, edit.verdictLine);
if (edit.breaksFrontmatter) content = content.replace(/^ {2}agent:.*$/mu, "  agent: other");
fs.writeFileSync(result, content);
if (edit.changesSubject) fs.writeFileSync("${SUBJECT}", "# Changed\\n");
`;

let repo: string;

function write(path: string, content: string): void {
  const file = join(repo, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, "utf8");
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "specdojo-inplace-stop-reason-"));
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: {
        test: {
          schedule_path: "schedule",
          execution_path: "execution",
          catalog_path: "catalog",
          members_path: "pm-members.yaml",
        },
      },
    }),
  );
  write(
    "pm-members.yaml",
    "id: test:pm-members\ntype: project\nstatus: draft\ntitle: Members\n" +
      "rulebook: specdojo:pm-members-rulebook\nversion: 1\nproject_id: test\nmembers: []\n",
  );
  write(
    ".specdojo/agent-members.yaml",
    `version: 1
members:
  - nickname: ${REVIEWER}
    display_name: Test Reviewer
    email: null
    roles: [QE]
    type: agent
    provider: custom
    capabilities: []
    proficiency: normal
    priority: 1
    command: node review-agent.cjs
    mode: review
`,
  );
  write(
    "schedule/sch-track-test.yaml",
    `kind: track
id: test:sch-track-test
type: project
status: draft
version: 1
project_id: test
track: test
tasks:
  - local_id: doc
    phase_suffix: "010"
    name: Test document
    duration_days: 1
    depends_on: []
    owner: QE
`,
  );
  write(
    "schedule/sch-strategy-test.yaml",
    `kind: strategy
track: test
phase_sets:
  first:
    - id: review
      name: Review
      task_suffix: "010"
      mode: review
owner_rules:
  - local_ids: [doc]
    owner: QE
    phase_set: first
`,
  );
  write(
    "catalog/dct-test.yaml",
    `id: test:dct
type: project
status: draft
project_id: test
domain: test
base_path: /docs/test
groups:
  - deliverables:
      - local_id: doc
        name: Test document
        kind: work
        overview: Overview text
        path: doc.md
        done_criteria:
          - text: Content is complete
            roles: [QE]
            viewpoint: vp-dev-quality
`,
  );
  const templates = "docs/ja/specdojo/exec-templates";
  write(`${templates}/xrp-template.md`, "_FRONTMATTER_\n\n# Review Plan: _TASK_ID_\n");
  write(`${templates}/xrr-template.md`, RESULT_TEMPLATE);
  write(`${templates}/xp-common-conventions-template.md`, "## Common conventions\n");
  write(`${templates}/xrp-common-conventions-template.md`, "");
  write(SUBJECT, "# Document\n");
  write("review-agent.cjs", REVIEW_AGENT);

  for (const key of ENV_KEYS) delete process.env[key];
  process.exitCode = undefined;
  process.chdir(repo);
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
  vi.mocked(spawnClaim).mockReturnValue(true);
});

afterEach(() => {
  process.chdir(originalCwd);
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  process.exitCode = undefined;
  vi.restoreAllMocks();
  vi.mocked(spawnBlock).mockReset();
  vi.mocked(spawnClaim).mockReset();
  vi.mocked(spawnComplete).mockReset();
  vi.mocked(gradeBeforeReviewPlan).mockReset();
  rmSync(repo, { recursive: true, force: true });
});

/** Run the review task in place and return the result that it leaves. */
async function review(stop: Omit<ReviewStopReasonCase, "name" | "expected">): Promise<string> {
  vi.mocked(gradeBeforeReviewPlan).mockResolvedValue(
    stop.gradeOutcome ?? { action: "not-run", detail: "not graded in this test" },
  );
  write("agent-edit.json", JSON.stringify(stop));
  await runInPlaceMode({ project: "test", task: TASK_ID, by: REVIEWER, trackState: true });
  const results = listRunRecords(join(repo, "execution"), "result");
  expect(results).toHaveLength(1);
  return readFileSync(results[0]!, "utf8");
}

describe("runInPlaceMode overlapping stop reasons", () => {
  it("completes a review without a stop reason", async () => {
    const recorded = await review({
      verdictLine: "- verdict: complete",
      changesSubject: false,
      breaksFrontmatter: false,
    });

    expect(spawnBlock).not.toHaveBeenCalled();
    expect(spawnComplete).toHaveBeenCalledOnce();
    expect(recorded).toContain("status: complete");
  });

  // The worktree run is checked with the same cases in review-subject-recheck.test.ts.
  it.each(REVIEW_STOP_REASON_CASES)("keeps the first reason: $name", async (stop) => {
    const recorded = await review(stop);

    expect(process.exitCode).toBe(1);
    expect(spawnComplete).not.toHaveBeenCalled();
    expect(spawnBlock).toHaveBeenCalledOnce();
    const [, taskId, by, reason] = vi.mocked(spawnBlock).mock.calls[0]!;
    expect([taskId, by]).toEqual([TASK_ID, REVIEWER]);
    for (const text of stop.expected) expect(reason).toContain(text);
    expect(recorded).toContain("status: blocked");
    // The result keeps the same reason as the block event.
    expect(recorded.match(/^ {2}block_reason:/gmu)).toHaveLength(1);
    for (const text of stop.expected) expect(recorded.replace(/\n\s+/gu, " ")).toContain(text);
  });
});
