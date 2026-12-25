export const DEFAULT_BASE_BRANCH: string;
export const DEVELOP_BRANCH: string;
export const DEFAULT_REMOTE: string;
export const PAGES_WORKFLOW_FILE: string;
export const PAGES_WORKFLOW_NAME: string;

export interface ReleasePackageDefinition {
  name: string;
  packageJsonPath: string;
  tagPrefix: string;
  workflowFile: string;
  workflowName: string;
  required: boolean;
  /** 承認の順番。小さい組が npm の latest に反映されてから次の組を承認する。 */
  approvalGroup: number;
}

export const NPM_CLI_ARGS: readonly string[];
export const MAX_TAGS_PER_PUSH: number;
export const APPROVAL_RETRY_INTERVAL_MS: number;
export const MAX_APPROVAL_RETRIES: number;
export const RELEASE_PACKAGES: readonly ReleasePackageDefinition[];

/** merge は main への取り込みと検査の確認まで、publish はタグの push から先。 */
export type ReleasePhase = "merge" | "publish";
export const RELEASE_PHASES: readonly ReleasePhase[];

export interface ParsedArgs {
  version: string | null;
  /** 省略・null は、続けて最後まで進む。 */
  phase?: ReleasePhase | null;
  body: string | null;
  developBranch?: string | null;
  yes: boolean;
  dryRun: boolean;
  help: boolean;
}

export interface ResolvedReleasePackage extends ReleasePackageDefinition {
  version: string;
  tag: string;
  include: boolean;
  tagState: "missing" | "at-merge-commit" | "at-other-commit";
  existingSha: string | null;
  reason: string;
}

export interface PrCheck {
  name: string;
  state?: string;
  bucket?: string;
  workflow?: string;
  link?: string;
}

export interface EvaluatedPrCheck extends PrCheck {
  outcome: "passed" | "failed" | "pending";
}

export interface PrChecksEvaluation {
  status: "passed" | "failed" | "pending";
  blockingPending: EvaluatedPrCheck[];
  blockingFailed: EvaluatedPrCheck[];
  blockingPassed: EvaluatedPrCheck[];
  nonBlocking: EvaluatedPrCheck[];
}

export interface WorkflowRun {
  databaseId: number;
  status: string;
  conclusion: string | null;
  headBranch: string;
  headSha: string;
  url: string;
  event?: string;
  createdAt?: string;
}

export interface ExecCommandOptions {
  cwd?: string;
  allowFailure?: boolean;
}

export interface ExecCommandResult {
  status: number;
  stdout: string;
  stderr: string;
}

export interface RunInteractiveOptions {
  cwd?: string;
  /** 標準エラーを端末へ流しながら、結果の stderr にも入れる。 */
  captureStderr?: boolean;
}

export interface RunInteractiveResult {
  status: number;
  stderr?: string;
}

export interface PublishDeps {
  cwd?: string;
  execCommand?: (
    command: string,
    args: string[],
    options?: ExecCommandOptions,
  ) => ExecCommandResult;
  readFile?: (filePath: string) => string;
  fileExists?: (filePath: string) => boolean;
  confirm?: (message: string) => Promise<boolean>;
  /** 端末の入出力をつないで起動する（npm の login と承認）。 */
  runInteractive?: (
    command: string,
    args: string[],
    options?: RunInteractiveOptions,
  ) => RunInteractiveResult | Promise<RunInteractiveResult>;
  /** 標準入出力が端末か。端末でなければ承認を起動せず、コマンドを表示して待つ。 */
  isInteractive?: () => boolean;
  sleep?: (ms: number) => Promise<void>;
  log?: (message: string) => void;
  warn?: (message: string) => void;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
  checksGraceAttempts?: number;
  /** npm の自動の確認待ちの承認をやり直すまでに、latest を確かめる回数。 */
  approvalRetryPolls?: number;
  maxApprovalRetries?: number;
  baseBranch?: string;
  developBranch?: string;
  remote?: string;
}

export interface PublishResult {
  version: string;
  dryRun: boolean;
  prNumber: number | null;
  prUrl: string | null;
  mergeCommit: string | null;
  targetPackages: ResolvedReleasePackage[];
  skippedPackages: ResolvedReleasePackage[];
  stageIds: Record<string, string | null>;
  provenance: Record<string, string>;
  pagesRun: WorkflowRun | null;
}

export function classifyWorktreeChanges(
  output: string,
  config: { projects: Record<string, { base_path: string; execution_path?: string }> },
): { ignored: string[]; blocking: string[] };
export function formatUsage(phase?: ReleasePhase | null): string;
export function normalizeVersion(raw: string): string;
export function parseArgs(argv: string[]): ParsedArgs;
/** 現在のブランチを統合ブランチとして受け付けるか確かめ、PR の head にするブランチ名を返す。 */
export function resolveDevelopBranch(input: {
  currentBranch: string;
  requested?: string | null;
  projectIds?: readonly string[];
}): string;
export function formatCommand(command: string, args?: string[]): string;
export function parseRemoteTags(lsRemoteOutput: string): Map<string, string>;
export function resolveReleasePackages(input: {
  packageVersions: Record<string, string>;
  remoteTags: Map<string, string>;
  mergeCommit?: string | null;
  targetVersion: string;
}): ResolvedReleasePackage[];
export function groupByApprovalOrder<T extends { approvalGroup: number }>(
  packages: readonly T[],
): T[][];
export function chunkTags(tags: readonly string[]): string[][];
export function isNonBlockingCheck(check: PrCheck): boolean;
export function evaluatePrChecks(checks: PrCheck[]): PrChecksEvaluation;
/** gh pr view --json statusCheckRollup の要素を PrCheck の形にする（gh 2.46 でも使える）。 */
export function checksFromStatusRollup(rollup: unknown[] | null | undefined): PrCheck[];
export interface WorkflowJob {
  name: string;
  status: string;
  conclusion?: string | null;
  url?: string;
}
/** workflow の実行と job を PrCheck の形にする。job に出ない待ち・失敗は実行そのものを 1 件に数える。 */
export function checksFromWorkflowRuns(
  runs:
    | {
        workflowName: string;
        status: string;
        conclusion?: string | null;
        url?: string;
        jobs?: WorkflowJob[] | null;
      }[]
    | null
    | undefined,
): PrCheck[];
export function extractStageId(logText: string): string | null;
/** 承認の失敗が、npm の自動の確認が終わっていないこと（E409）によるものか。 */
export function isAutomatedReviewPending(stderr: string | null | undefined): boolean;
export function defaultRunInteractive(
  command: string,
  args: string[],
  options?: RunInteractiveOptions,
): Promise<RunInteractiveResult>;
export function selectWorkflowRun(
  runs: WorkflowRun[],
  criteria: { tag: string; mergeCommit?: string | null },
): WorkflowRun | null;
export function runPublish(options: ParsedArgs, deps?: PublishDeps): Promise<PublishResult>;
export function main(argv?: string[], deps?: PublishDeps): Promise<{ help: true } | PublishResult>;
