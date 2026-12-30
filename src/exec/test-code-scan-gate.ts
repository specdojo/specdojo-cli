import { existsSync } from "node:fs";
import { refusedGitReason } from "../shared/git-pointer.js";
import { gitProbe, gitResult } from "../shared/git.js";
import { redactRecordText } from "../shared/record-paths.js";
import {
  changedPathsForRepo,
  PARENT_VALIDATION_PROJECT_REPO,
  type ParentValidationBatchResult,
  type ParentValidationRoots,
  type ParentValidationSelection,
} from "./parent-validation.js";
import {
  scanChangedTestCode,
  TEST_CODE_SCAN_VALIDATION_ID,
  type ScannedTestFile,
} from "./test-code-scan.js";
import { failedOutputTail, startValidationTiming } from "./validation-evidence.js";

// 検査を親の検証の前に置き、見つけたら検証を 1 本も流さずに止める。通す許可は exec-defaults の
// `pipeline.test_code_scan.approvals` に人が書く。`.specdojo/` は agent が書けない保護の対象で、
// runner は agent を起動する前に読み込んだ設定を使うため、agent は自分で許可を与えられない。

/** One human approval: the file at exactly this content may run despite its findings. */
export type TestCodeScanApproval = {
  /** Repository-relative path; `<repo>:<path>` for a product repository. */
  path: string;
  /** SHA-256 of the reviewed content. A later change to the file needs a new approval. */
  sha256: string;
  reason: string;
  approved_by: string;
  approved_at?: string;
};

export type TestCodeScanConfig = {
  /** Default true. */
  enabled?: boolean;
  approvals?: TestCodeScanApproval[];
};

const DISPLAY_COMMAND = "test code scan (before parent validations)";
const MAX_SUMMARY_LENGTH = 1_000;
const SHA256 = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Validate `pipeline.test_code_scan` of exec-defaults. */
export function resolveTestCodeScanConfig(value: unknown): Required<TestCodeScanConfig> {
  const where = "pipeline.test_code_scan in exec-defaults";
  if (value === undefined) return { enabled: true, approvals: [] };
  if (!isRecord(value)) throw new Error(`${where} must be an object`);
  const unknownKeys = Object.keys(value).filter((key) => !["enabled", "approvals"].includes(key));
  if (unknownKeys.length > 0) {
    throw new Error(`${where}: unknown key(s) ${unknownKeys.map((key) => `"${key}"`).join(", ")}`);
  }
  if (value.enabled !== undefined && typeof value.enabled !== "boolean") {
    throw new Error(`${where}.enabled must be a boolean`);
  }
  if (value.approvals !== undefined && !Array.isArray(value.approvals)) {
    throw new Error(`${where}.approvals must be an array`);
  }
  const approvals = ((value.approvals as unknown[] | undefined) ?? []).map((entry, index) => {
    const at = `${where}.approvals[${index}]`;
    if (!isRecord(entry)) throw new Error(`${at} must be an object`);
    for (const key of ["path", "sha256", "reason", "approved_by"] as const) {
      const field = entry[key];
      if (typeof field !== "string" || field.trim() === "") {
        throw new Error(`${at}.${key} must be a non-empty string`);
      }
    }
    if (!SHA256.test(entry.sha256 as string)) {
      throw new Error(`${at}.sha256 must be 64 lowercase hexadecimal characters`);
    }
    if (entry.approved_at !== undefined && typeof entry.approved_at !== "string") {
      throw new Error(`${at}.approved_at must be a string`);
    }
    return {
      path: (entry.path as string).trim(),
      sha256: entry.sha256 as string,
      reason: (entry.reason as string).trim(),
      approved_by: (entry.approved_by as string).trim(),
      ...(typeof entry.approved_at === "string" ? { approved_at: entry.approved_at } : {}),
    };
  });
  return { enabled: value.enabled !== false, approvals };
}

/**
 * Changed and untracked paths of a working tree, for runs without a recorded change list.
 * Throws when Git cannot tell, so the caller stops instead of running unchecked tests.
 */
export function worktreeChangedPaths(root: string): string[] {
  // 作業ツリーが無ければ、実行されるテストも無い。
  if (!existsSync(root)) return [];
  const refused = refusedGitReason(root);
  if (refused) throw new Error(refused);
  // gitResult は「リポジトリでない」を一時的な失敗として待つため、先に 1 回だけ確かめる。
  if (gitProbe(root, ["rev-parse", "--is-inside-work-tree"]).status !== 0) {
    throw new Error(`cannot list the changed files: ${root} is not a Git working tree`);
  }
  const result = gitResult(root, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]);
  if (result.status !== 0 || typeof result.stdout !== "string") {
    const stderr = typeof result.stderr === "string" ? result.stderr.trim() : "";
    throw new Error(`git status failed: ${stderr || `exit ${result.status ?? "unknown"}`}`);
  }
  const records = result.stdout.split("\0").filter(Boolean);
  const paths: string[] = [];
  for (let index = 0; index < records.length; index++) {
    const record = records[index];
    if (record.length < 4) continue;
    paths.push(record.slice(3));
    const status = record.slice(0, 2);
    // 名前の変更と複写は、元の名前が次の要素に続く。元のファイルは変わっていない。
    if (status.includes("R") || status.includes("C")) index++;
  }
  return paths;
}

function bounded(text: string): string {
  return text.length > MAX_SUMMARY_LENGTH ? `${text.slice(0, MAX_SUMMARY_LENGTH - 1)}…` : text;
}

function qualified(repo: string, file: string): string {
  return repo === PARENT_VALIDATION_PROJECT_REPO ? file : `${repo}:${file}`;
}

function findingLines(repo: string, file: ScannedTestFile): string[] {
  return file.findings.map(
    (finding) =>
      `${qualified(repo, finding.file)}:${finding.line} [${finding.kind}/${finding.rule}] ${finding.reason}` +
      (finding.text ? `: ${finding.text}` : ""),
  );
}

function approvalSnippet(repo: string, file: ScannedTestFile): string {
  return [
    `      - path: ${JSON.stringify(qualified(repo, file.file))}`,
    `        sha256: ${file.sha256}`,
    `        reason: <why this code is safe to run>`,
    `        approved_by: <your name>`,
  ].join("\n");
}

export type TestCodeScanOutcome = ParentValidationBatchResult & {
  /** True when unapproved findings remain: the caller must not run any parent validation. */
  blocked: boolean;
};

export type TestCodeScanOptions = {
  config?: TestCodeScanConfig;
  selection?: ParentValidationSelection;
  /** Lists the changed paths of a working tree when the run has no recorded change list. */
  changedPaths?: (root: string) => string[];
};

/**
 * Scan the test-side code the run added or changed in every repository of the task. Runs without
 * such changes, and scans without findings, record nothing. Approved findings record a passed
 * validation that names who approved them. Unapproved findings record a failed validation and
 * block the batch.
 */
export function scanTestCodeBeforeParentValidations(
  roots: ParentValidationRoots,
  options: TestCodeScanOptions = {},
): TestCodeScanOutcome {
  const outcome: TestCodeScanOutcome = { validations: [], failureOutputs: [], blocked: false };
  const config = resolveTestCodeScanConfig(options.config);
  if (!config.enabled) return outcome;
  const targets = [
    { repo: PARENT_VALIDATION_PROJECT_REPO, root: roots.project },
    ...Object.entries(roots.repos ?? {}).map(([repo, root]) => ({ repo, root })),
  ];
  const recordsRepo = targets.length > 1;
  const productRepos = Object.keys(roots.repos ?? {});
  const recorded = options.selection?.changedPaths;
  for (const { repo, root } of targets) {
    const repoField = recordsRepo ? { repo } : {};
    const label = qualified(repo, TEST_CODE_SCAN_VALIDATION_ID);
    const timing = startValidationTiming();
    const fail = (summary: string, output: string): void => {
      outcome.blocked = true;
      outcome.validations.push({
        id: TEST_CODE_SCAN_VALIDATION_ID,
        source: "runner",
        ...repoField,
        command: DISPLAY_COMMAND,
        status: "failed",
        // 検出した行の文字列を含むため、ほかの検証の出力と同じく記録の前に伏せる。
        summary: bounded(redactRecordText(summary)),
        ...timing.fields(),
        ...failedOutputTail({ stdout: output, stderr: "" }),
      });
      outcome.failureOutputs.push({
        id: TEST_CODE_SCAN_VALIDATION_ID,
        ...repoField,
        label,
        exitCode: null,
        stdout: output,
        stderr: "",
      });
    };
    let scanned: ScannedTestFile[];
    try {
      const changed =
        recorded !== undefined
          ? changedPathsForRepo(recorded, repo, productRepos)
          : (options.changedPaths ?? worktreeChangedPaths)(root);
      scanned = scanChangedTestCode(root, changed);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      fail(
        `could not check the changed test code, so parent validations were not run: ${message}`,
        message,
      );
      continue;
    }
    const flagged = scanned.filter((file) => file.findings.length > 0);
    if (scanned.length > 0) {
      process.stdout.write(
        `  Test code scan (${repo}): ${scanned.length} changed test file(s), ${flagged.length} with findings\n`,
      );
    }
    if (flagged.length === 0) continue;
    const approvalFor = (file: ScannedTestFile): TestCodeScanApproval | undefined =>
      file.sha256 === ""
        ? undefined
        : config.approvals.find(
            (approval) =>
              approval.path === qualified(repo, file.file) && approval.sha256 === file.sha256,
          );
    const unapproved = flagged.filter((file) => !approvalFor(file));
    if (unapproved.length > 0) {
      const lines = unapproved.flatMap((file) => findingLines(repo, file));
      fail(
        `${lines.length} finding(s) in ${unapproved.length} changed test file(s); parent validations were not run. ` +
          `${lines.join("; ")}. After a human reviews the code, add an approval to ` +
          "pipeline.test_code_scan.approvals in exec-defaults and resume",
        [
          "Changed test code does something the parent runner must not run unchecked.",
          "No parent validation was run.",
          "",
          ...lines,
          "",
          "After a human reviews the code, add this to .specdojo/exec-defaults.yaml and resume.",
          "An approval covers the file at exactly this content.",
          "",
          "pipeline:",
          "  test_code_scan:",
          "    approvals:",
          ...unapproved
            .filter((file) => file.sha256 !== "")
            .map((file) => approvalSnippet(repo, file)),
        ].join("\n"),
      );
      continue;
    }
    const approvedSummary =
      `${flagged.length} changed test file(s) with findings ran with a human approval: ` +
      flagged
        .map((file) => {
          const approval = approvalFor(file) as TestCodeScanApproval;
          return (
            `${qualified(repo, file.file)} (sha256 ${file.sha256.slice(0, 12)}, ` +
            `${file.findings.length} finding(s), approved by ${approval.approved_by}` +
            `${approval.approved_at ? ` at ${approval.approved_at}` : ""}: ${approval.reason})`
          );
        })
        .join("; ");
    outcome.validations.push({
      id: TEST_CODE_SCAN_VALIDATION_ID,
      source: "runner",
      ...repoField,
      command: DISPLAY_COMMAND,
      status: "passed",
      summary: bounded(approvedSummary),
      ...timing.fields(),
    });
  }
  return outcome;
}
