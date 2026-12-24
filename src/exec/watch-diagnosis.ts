// 判断が要る止まりの診断だけを依頼する。agent は読み取り専用で stdout に案を返し、
// 見張りが朝報告へ転記する。再開・記帳・commit の経路は呼ばない。
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { releaseLock, tryAcquireLock } from "../shared/cross-process-lock.js";
import { agentCommandSpawn } from "../shared/git-bash.js";
import { recordJson } from "../shared/record-paths.js";
import type { MemberRoster } from "../shared/specdojo-config.js";
import { resolveMemberCommand, type ExecDefaultsConfig } from "./agent-config.js";
import { usesAgentProcessGroup, waitForAgentExit } from "./run/agent-timeout.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { execTranslator, translateRecordedMessage, type ExecTranslator } from "./messages/index.js";
import {
  reportDate,
  splitWatchReport,
  watchDiagnosisHeading,
  type WatchScanOutcome,
  type WatchStalledLine,
} from "./watch-scan.js";

const OUTPUT_LIMIT = 32 * 1024;
// 案が得られなかった診断の記録（`proposal`）に、見張りが書く文。
const FIXED_PROPOSAL_KEYS = [
  "watch.diagnosis.running",
  "watch.diagnosis.interrupted",
  "watch.diagnosis.timeout",
  "watch.diagnosis.failed",
] as const;

type DiagnosisRecord = {
  key: string;
  target: WatchStalledLine["target"];
  night: string;
  by: string;
  started_at: string;
  status: "running" | "proposed" | "failed" | "timeout" | "interrupted";
  proposal: string;
};

function readRecord(path: string): DiagnosisRecord {
  const raw: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!raw || typeof raw !== "object") throw new Error(`Invalid diagnosis record: ${path}`);
  const record = raw as Partial<DiagnosisRecord>;
  if (
    typeof record.key !== "string" ||
    typeof record.night !== "string" ||
    typeof record.by !== "string" ||
    typeof record.started_at !== "string" ||
    !record.target ||
    typeof record.target.id !== "string" ||
    !["running", "proposed", "failed", "timeout", "interrupted"].includes(record.status ?? "") ||
    typeof record.proposal !== "string"
  )
    throw new Error(`Invalid diagnosis record: ${path}`);
  return record as DiagnosisRecord;
}

function saveRecord(path: string, record: DiagnosisRecord): void {
  const temporary = `${path}.${process.pid}.tmp`;
  // agent の案（`proposal`）の絶対パスは印へ置き換える（PJR-J6YD）。
  writeFileSync(temporary, recordJson(record, null));
  renameSync(temporary, path);
}

// agent の出力は引用として表示し、見出しや frontmatter を報告に注入させない。
// 引用どうしが空行だけで並ぶと MD028 に当たるため、注記にも項目の行を置いて引用を分ける。
export function renderWatchDiagnosisBody(
  records: Pick<DiagnosisRecord, "target" | "by" | "status" | "started_at" | "proposal">[],
  warnings: string[],
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): string {
  const t = execTranslator(locale);
  const quote = (lines: string[]) => lines.map((line) => `>     ${line}`).join("\n");
  const sections = records.map((record) => {
    // agent の案はそのまま載せ、見張りが記録に書いた文だけを報告の言語で書き直す。
    const proposal =
      record.status === "proposed"
        ? record.proposal
        : translateRecordedMessage(record.proposal, FIXED_PROPOSAL_KEYS, locale);
    return `- \`${record.target.id}\` / \`${record.by}\` / \`${record.status}\` / \`${record.started_at}\`\n\n${quote(
      proposal.replaceAll("\r", "").split("\n"),
    )}`;
  });
  sections.push(
    ...warnings.map(
      (warning) =>
        `- ${t("watch.diagnosis.warning")}\n\n${quote([warning.replaceAll("\r", "").replaceAll("\n", " ")])}`,
    ),
  );
  return `${t("watch.diagnosis.intro")}\n\n${sections.join("\n\n") || `- ${t("common.none")}`}\n`;
}

function writeDiagnosisReport(
  input: Parameters<typeof runWatchDiagnosis>[0],
  records: DiagnosisRecord[],
  warnings: string[],
): void {
  const currentKeys = new Set(input.outcome.current.map((stall) => stall.key));
  const night = diagnosisNight(input.now, input.timeZone);
  const body = renderWatchDiagnosisBody(
    records.filter((record) => currentKeys.has(record.key) || record.night === night),
    warnings,
    input.locale,
  );
  const report = splitWatchReport(readFileSync(input.outcome.reportPath, "utf8")).body;
  const temporary = `${input.outcome.reportPath}.${process.pid}.tmp`;
  writeFileSync(temporary, `${report}${watchDiagnosisHeading(input.locale)}\n${body}`);
  renameSync(temporary, input.outcome.reportPath);
}

export function resolveWatchDiagnosis(config: ExecDefaultsConfig): {
  by?: string;
  maxPerNight: number;
  timeoutSeconds: number;
} {
  const raw = config.watch?.diagnosis;
  const by = raw?.by;
  if (by !== undefined && (typeof by !== "string" || !/^[a-z0-9][a-z0-9_-]{0,62}$/u.test(by)))
    throw new Error("watch.diagnosis.by must be an agent nickname");
  const maxPerNight = raw?.max_per_night ?? 3;
  const timeoutSeconds = raw?.timeout_seconds ?? 300;
  for (const [key, value, max] of [
    ["max_per_night", maxPerNight, 100],
    ["timeout_seconds", timeoutSeconds, 3600],
  ] as const) {
    if (!Number.isInteger(value) || value < 1 || value > max)
      throw new Error(`watch.diagnosis.${key} must be an integer from 1 to ${max}`);
  }
  return { by, maxPerNight, timeoutSeconds };
}

/** 正午から翌正午を 1 晩と数え、日付が替わっても夜の上限を引き継ぐ。 */
export function diagnosisNight(now: Date, timeZone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  return reportDate(new Date(now.getTime() - (hour < 12 ? 12 * 3_600_000 : 0)), timeZone);
}

function promptFor(
  stall: WatchStalledLine,
  playbook: string,
  reportPath: string,
  t: ExecTranslator,
): string {
  return [
    t("watch.diagnosis.prompt.role"),
    t("watch.diagnosis.prompt.readOnly"),
    t("watch.diagnosis.prompt.forbidden"),
    t("watch.diagnosis.prompt.secrets"),
    t("watch.diagnosis.prompt.material"),
    t("watch.diagnosis.prompt.report", { path: reportPath }),
    "<stall-record>",
    JSON.stringify(stall),
    "</stall-record>",
    "<playbook>",
    playbook,
    "</playbook>",
  ].join("\n");
}

async function diagnose(
  command: string,
  prompt: string,
  cwd: string,
  seconds: number,
  t: ExecTranslator,
): Promise<Pick<DiagnosisRecord, "status" | "proposal">> {
  const timeout = { seconds, key: "watch.diagnosis.timeout_seconds" };
  const launch = agentCommandSpawn(command);
  const child = spawn(launch.command, launch.args, {
    cwd,
    env: launch.env,
    shell: launch.shell,
    stdio: ["pipe", "pipe", "pipe"],
    detached: usesAgentProcessGroup(timeout),
  });
  child.stdin.on("error", () => undefined);
  let output = "";
  let errorOutput = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    output = (output + chunk).slice(0, OUTPUT_LIMIT);
  });
  child.stderr.on("data", (chunk: string) => {
    errorOutput = (errorOutput + chunk).slice(0, OUTPUT_LIMIT);
  });
  const exitPromise = waitForAgentExit(child, timeout);
  child.stdin.end(prompt);
  const exit = await exitPromise;
  if (exit.timedOut)
    return {
      status: "timeout",
      proposal: t("watch.diagnosis.timeout", { seconds }),
    };
  if (exit.exitCode !== 0 || !output.trim())
    return {
      status: "failed",
      proposal: t("watch.diagnosis.failed", {
        exit: String(exit.exitCode),
        detail: String(exit.spawnError ?? errorOutput.trim().slice(0, 1000)),
      }),
    };
  return { status: "proposed", proposal: output.trim() };
}

/** cron/routine の CLI から呼ぶ。失敗しても見張り本体の記録と報告は残す。 */
export async function runWatchDiagnosis(input: {
  outcome: WatchScanOutcome;
  config: ExecDefaultsConfig;
  roster: MemberRoster | null;
  executionPath: string;
  root: string;
  playbookPath: string;
  now: Date;
  timeZone: string;
  dryRun: boolean;
  enabled: boolean;
  /** 記録に残す文と報告の言語（`output_locale`）。省略時は `ja`。 */
  locale?: OutputLocale;
}): Promise<void> {
  if (input.dryRun || input.outcome.skipped) return;
  const t = execTranslator(input.locale);
  const directory = join(input.executionPath, "watch", "diagnoses");
  const records: DiagnosisRecord[] = [];
  const warnings: string[] = [];
  let lock: ReturnType<typeof tryAcquireLock> = null;
  try {
    // 走っている診断と同じ記録を同時に書かない。実行ロックとは別で、待たない。
    mkdirSync(directory, { recursive: true });
    lock = tryAcquireLock(join(directory, ".launch-lock"), { actor: "watch-diagnosis" });
    for (const file of readdirSync(directory).filter((file) => file.endsWith(".json"))) {
      const path = join(directory, file);
      const record = readRecord(path);
      // 専用ロックを取得できたなら、前の持ち主の診断は終了済みか心拍が途絶えている。
      // PID は再利用されるため判定に使わず、既存のロックの寿命を正本にする。
      if (lock && record.status === "running") {
        record.status = "interrupted";
        record.proposal = t("watch.diagnosis.interrupted");
        saveRecord(path, record);
      }
      records.push(record);
    }
    const config = resolveWatchDiagnosis(input.config);
    if (input.enabled && config.by && lock) {
      const night = diagnosisNight(input.now, input.timeZone);
      const candidates = input.outcome.current
        .filter((stall) => {
          const previous = records.filter((record) => record.key === stall.key);
          return (
            stall.category === "needs_decision" &&
            (previous.length === 0 ||
              (previous.length === 1 && previous[0]!.status === "interrupted"))
          );
        })
        .sort((a, b) => a.since.localeCompare(b.since) || a.key.localeCompare(b.key));
      if (
        candidates.length &&
        records.filter((record) => record.night === night).length >= config.maxPerNight
      ) {
        warnings.push(t("watch.diagnosis.nightLimit", { count: config.maxPerNight }));
      } else if (candidates.length) {
        const member = input.roster?.members.find((member) => member.nickname === config.by);
        if (!member || member.type !== "agent" || member.mode !== "review")
          throw new Error(
            `watch.diagnosis.by: ${config.by} must be a read-only review agent in the roster`,
          );
        const command = resolveMemberCommand(input.config, member);
        if (!command) throw new Error(`No command_template or command for ${config.by}`);
        const playbook = readFileSync(input.playbookPath, "utf8");
        const stall = candidates[0]!;
        const retry = records.some((record) => record.key === stall.key);
        const path = join(
          directory,
          `${createHash("sha256").update(stall.key).digest("hex")}${retry ? ".retry" : ""}.json`,
        );
        const record: DiagnosisRecord = {
          key: stall.key,
          target: stall.target,
          night,
          by: config.by,
          started_at: input.now.toISOString(),
          status: "running",
          proposal: t("watch.diagnosis.running"),
        };
        // 初回と再診断を別々に予約し、中断も晩ごとの回数へ数える。
        writeFileSync(path, recordJson(record, null), { flag: "wx" });
        records.push(record);
        // 長い agent の実行へ進む前に、保存済みの案と今回の予約を報告へ出す。
        writeDiagnosisReport(input, records, warnings);
        Object.assign(
          record,
          await diagnose(
            command,
            promptFor(stall, playbook, relative(input.root, input.outcome.reportPath), t),
            input.root,
            config.timeoutSeconds,
            t,
          ),
        );
        saveRecord(path, record);
      }
    }
  } catch (error) {
    warnings.push(
      t("watch.diagnosis.error", {
        detail: error instanceof Error ? error.message : String(error),
      }),
    );
  }
  try {
    writeDiagnosisReport(input, records, warnings);
    for (const warning of warnings) process.stderr.write(`[watch-diagnosis] ${warning}\n`);
  } finally {
    if (lock) releaseLock(lock);
  }
}
