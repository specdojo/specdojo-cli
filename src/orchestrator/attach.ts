// `specdojo orchestrator attach`（PJR-481X）。`orchestrator launch` と同じ組み立てで TUI を起動し、起動
// だけを PTY（`node-pty`）へ替える。間隔ごとに監視の部品（`register/changes.ts`）を中継とは別のプロセス
// （`attach-watch.ts`）で動かして register の変化を数え、待ち受けのときだけ決まった 1 行の通知を
// bracketed paste で注入する。利用上限のリセットの後も止まったままのときは、再開の合図を注入する
// （`attach-limit.ts`）。統括との伝言を使う project では、受信箱の未読も別のプロセスで確かめて知らせる
// （`attach-messages.ts`）。`node-pty` が読めないときと、標準入出力が端末でないときは `launch` と同じ起動に
// 切り替える。設計は specdojo:coordinator-orchestrator-guide の「register の変化の通知」。
import { spawn } from "node:child_process";
import { checkRegisterChanges } from "../register/changes.js";
import {
  readRegisterChangesCursor,
  REGISTER_CHANGES_CURSOR_ENV,
  registerChangesCursorPath,
  writeRegisterChangesCursor,
  type RegisterChangesCursor,
  type RegisterChangesCursorProject,
} from "../register/changes-cursor.js";
import {
  missingUserEmailNotice,
  projectsWithoutUserEmail,
  selectRegisterRequests,
  type RegisterAuthorCache,
} from "../register/requests.js";
import type { OutputLocale } from "../shared/output-locale.js";
import {
  getOutputLocale,
  loadConfig,
  readConfigUnvalidated,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { createRegisterFetcher, type AttachFetcher } from "./attach-fetch.js";
import {
  DEFAULT_IDLE_TIMINGS,
  IdleDetector,
  idleScreenPattern,
  type IdleTimings,
} from "./attach-idle.js";
import {
  DEFAULT_LIMIT_RESUME,
  LIMIT_SCREEN_READERS,
  LimitResumer,
  type LimitResumeOptions,
} from "./attach-limit.js";
import {
  createMessageWatchProcess,
  MESSAGE_CHECK_INTERVAL_MS,
  MessageNoticeScheduler,
  type AttachMessageMonitor,
} from "./attach-messages.js";
import { NOTICE_MARKER, NoticeScheduler, noticePaste } from "./attach-notify.js";
import {
  AttachStatusRecorder,
  attachStatusPathFromCursor,
  type AttachWaitingKind,
} from "./attach-status.js";
import type { AttachVersionUpdate } from "./attach-version.js";
import { createWatchProcess, type AttachWatchResult } from "./attach-watch.js";
import { MessageAddressError, resolveMessageSelf } from "./message-address.js";
import { orchestratorTranslator } from "./messages/index.js";
import {
  parseOrchestratorProvider,
  resolveOrchestratorLaunch,
  resolveOrchestratorProjectId,
  runOrchestratorLaunch,
  type OrchestratorLaunch,
  type OrchestratorProvider,
} from "./launch.js";

const LABEL = "[orchestrator attach]";

/** `node-pty` の `IPty` のうち、attach が使うもの。テストで差し替える。 */
export interface AttachPty {
  onData(listener: (data: string) => void): unknown;
  onExit(listener: (event: { exitCode: number; signal?: number }) => void): unknown;
  write(data: string): void;
  resize(columns: number, rows: number): void;
  kill(signal?: string): void;
}

export type AttachPtySpawn = (
  file: string,
  args: string[],
  options: {
    name: string;
    cols: number;
    rows: number;
    cwd: string;
    env: Record<string, string>;
  },
) => AttachPty;

/** `node-pty` を読めないときの直し方。`attach` の切り替えと `doctor` が同じ文面を出す。 */
export const NODE_PTY_FIX_HINT =
  "no usable prebuilt binary in this environment (e.g. Alpine)? On Linux (including WSL and Dev Containers), " +
  "install the build tools (Debian-based: sudo apt install build-essential python3), then run npm rebuild node-pty " +
  "where specdojo is installed (reinstall specdojo if node-pty itself is absent)";

/** `node-pty` を動的に読む。入っていない・ネイティブのビルドが無いときは投げる。 */
export async function loadNodePty(): Promise<AttachPtySpawn> {
  // 型の解決に `node-pty` を要らなくするため、名前を変数で渡す（optionalDependencies）。
  const moduleName = "node-pty";
  const loaded = (await import(moduleName)) as {
    spawn?: unknown;
    default?: { spawn?: unknown };
  };
  const ptySpawn = loaded.spawn ?? loaded.default?.spawn;
  if (typeof ptySpawn !== "function") throw new Error("node-pty does not export spawn");
  return ptySpawn as AttachPtySpawn;
}

export interface AttachInput {
  isTTY?: boolean;
  setRawMode?(mode: boolean): unknown;
  setEncoding?(encoding: BufferEncoding): unknown;
  on(event: "data", listener: (data: string | Buffer) => void): unknown;
  off(event: "data", listener: (data: string | Buffer) => void): unknown;
  resume(): unknown;
  pause(): unknown;
}

export interface AttachOutput {
  isTTY?: boolean;
  columns?: number;
  rows?: number;
  write(data: string): unknown;
  /** Windows では `SIGWINCH` が限られた場面でしか届かないため、`resize` の知らせでも大きさを受ける。 */
  on?(event: "resize", listener: () => void): unknown;
  off?(event: "resize", listener: () => void): unknown;
}

export interface AttachTerminal {
  stdin: AttachInput;
  stdout: AttachOutput;
  stderr: { write(data: string): unknown };
}

interface AttachSignalProcess {
  on(signal: NodeJS.Signals, listener: () => void): unknown;
  off(signal: NodeJS.Signals, listener: () => void): unknown;
}

/** 監視の部品の呼び出し口。`check` は書き込みをしない（カーソルの無い初回の位置だけを覚える）。 */
export interface AttachMonitor {
  cursorPath?: string;
  /** 監視の状態と注入を待つ理由を書くファイル（`attach-status.ts`）。省けば書かない。 */
  statusPath?: string;
  /** TUI を起動する前に 1 回だけ出す案内の 1 行。 */
  startupNotice?: string;
  check(): AttachWatchResult | Promise<AttachWatchResult>;
  /** 確認の途中でもすぐに片付ける。TUI が終わったときと、通知を止めたときに呼ぶ。 */
  close?(): void;
}

export type AttachOptions = {
  provider: OrchestratorProvider;
  /** false なら、通知も再開の合図も注入しない。 */
  notify: boolean;
  restartOnUpdate?: boolean;
  /** 会話に入れる合図の言語。省略時は `ja`。 */
  locale?: OutputLocale;
  /** 利用上限のリセットの後の再開の合図。省略した値は既定値。 */
  limitResume?: Partial<LimitResumeOptions>;
  intervalMs: number;
  coalesceMs: number;
  /** 監視を作る。投げたら通知だけを止める。 */
  createMonitor?: () => AttachMonitor;
  /** 伝言の受信箱の確認を作る。伝言を使わない project では undefined を返す。 */
  createMessageMonitor?: () => AttachMessageMonitor | undefined;
  /** リモートから取る間隔（ミリ秒）。0 か省略なら取らない。 */
  fetchIntervalMs?: number;
  /** register の専用ブランチを取る部品を作る。取るものが無ければ undefined を返す。 */
  createFetcher?: () => AttachFetcher | undefined;
  loadPty?: () => Promise<AttachPtySpawn>;
  terminal?: AttachTerminal;
  signalProcess?: AttachSignalProcess;
  spawnProcess?: typeof spawn;
  idleTimings?: IdleTimings;
  /** 待ち受けを確かめる間隔（ミリ秒）。 */
  pollMs?: number;
  /** 文面を貼ってから Enter を送るまでの間（ミリ秒）。 */
  enterDelayMs?: number;
  now?: () => number;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function stringEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) if (value !== undefined) result[key] = value;
  return result;
}

const FORWARDED_SIGNALS = ["SIGTERM", "SIGHUP"] as const;

/**
 * TUI を PTY で包んで起動し、終了コードを返す。シグナルで終わったら `128 + シグナル番号`。
 * `node-pty` が読めないときと、標準入出力が端末でないときは `launch` と同じ起動に切り替える。
 */
export async function runOrchestratorAttach(
  launch: OrchestratorLaunch,
  options: AttachOptions,
): Promise<number> {
  const terminal: AttachTerminal = options.terminal ?? {
    stdin: process.stdin,
    stdout: process.stdout,
    stderr: process.stderr,
  };
  const signalProcess = options.signalProcess ?? process;
  const fallback = async (reason: string, hint?: string): Promise<number> => {
    terminal.stderr.write(`${LABEL} ${reason}; launching without notifications\n`);
    if (hint) terminal.stderr.write(`${LABEL} -> ${hint}\n`);
    return await runOrchestratorLaunch(launch, options.spawnProcess ?? spawn, signalProcess);
  };

  if (!terminal.stdin.isTTY || !terminal.stdout.isTTY) {
    return await fallback("stdin or stdout is not a terminal");
  }
  let ptySpawn: AttachPtySpawn;
  try {
    ptySpawn = await (options.loadPty ?? loadNodePty)();
  } catch (error) {
    // 読み込みの誤りは require の積み上げを含むため、1 行目だけを示す。
    return await fallback(
      `node-pty is not available (${errorMessage(error).split(/\r?\n/u)[0]}), so register changes will not be notified`,
      NODE_PTY_FIX_HINT,
    );
  }

  const now = options.now ?? Date.now;
  const pattern = idleScreenPattern(options.provider);
  let monitor: AttachMonitor | undefined;
  if (options.notify && !pattern) {
    terminal.stderr.write(
      `${LABEL} notifications are not supported for provider ${options.provider}; register changes will not be injected\n`,
    );
  } else if (options.notify && options.createMonitor) {
    try {
      monitor = options.createMonitor();
      if (monitor.startupNotice) terminal.stderr.write(`${LABEL} ${monitor.startupNotice}\n`);
    } catch (error) {
      terminal.stderr.write(
        `${LABEL} register watch is disabled: ${errorMessage(error)}; notifications stopped\n`,
      );
    }
  }
  let messageMonitor: AttachMessageMonitor | undefined;
  if (options.notify && pattern) {
    try {
      messageMonitor = options.createMessageMonitor?.();
    } catch (error) {
      terminal.stderr.write(
        `${LABEL} message notices are disabled: ${errorMessage(error)}; run orchestrator message read instead\n`,
      );
    }
  }
  let fetcher: AttachFetcher | undefined;
  if (monitor && options.fetchIntervalMs && options.createFetcher) {
    try {
      fetcher = options.createFetcher();
    } catch (error) {
      terminal.stderr.write(
        `${LABEL} could not prepare the register fetch: ${errorMessage(error)}; ` +
          "notices continue with what is already fetched\n",
      );
    }
  }
  const env = { ...launch.env };
  if (monitor?.cursorPath) env[REGISTER_CHANGES_CURSOR_ENV] = monitor.cursorPath;

  const spawnAgent = (args: string[]): AttachPty =>
    ptySpawn(launch.command, args, {
      name: env.TERM?.trim() || "xterm-256color",
      cols: terminal.stdout.columns || 80,
      rows: terminal.stdout.rows || 24,
      cwd: launch.cwd,
      env: stringEnv(env),
    });
  let pty = spawnAgent(launch.args);

  return await new Promise<number>((resolveExit) => {
    let detector = pattern
      ? new IdleDetector(
          pattern,
          options.idleTimings ?? DEFAULT_IDLE_TIMINGS,
          terminal.stdout.rows || 24,
        )
      : undefined;
    const scheduler = new NoticeScheduler(options.coalesceMs, options.locale);
    const messages =
      messageMonitor && new MessageNoticeScheduler(messageMonitor.projectId, options.locale);
    const timers: Array<ReturnType<typeof setInterval>> = [];
    const signalHandlers: Array<[NodeJS.Signals, () => void]> = [];
    let exited = false;
    let confirmedOnce = false;
    let status: AttachStatusRecorder | undefined;
    let pendingUpdate: AttachVersionUpdate | undefined;
    let lastUpdateFingerprint: string | undefined;
    let restartPending = false;
    let restarting = false;

    const stopTimers = (): void => {
      for (const timer of timers.splice(0)) clearInterval(timer);
    };

    const onInput = (data: string | Buffer): void => {
      const text = typeof data === "string" ? data : data.toString("utf8");
      detector?.inputData(text, now());
      pty.write(text);
    };

    const bindData = (): void => {
      pty.onData((data) => {
        detector?.output(data, now());
        terminal.stdout.write(data);
      });
    };
    bindData();

    const addSignalHandler = (signal: NodeJS.Signals, handler: () => void): void => {
      signalHandlers.push([signal, handler]);
      signalProcess.on(signal, handler);
    };
    addSignalHandler("SIGINT", () => undefined);
    addSignalHandler("SIGQUIT", () => undefined);
    for (const signal of FORWARDED_SIGNALS)
      addSignalHandler(signal, () => {
        restarting = false;
        restartPending = false;
        pty.kill(signal);
      });
    // 同じ変更で `SIGWINCH` と `resize` の両方が来ても、同じ大きさへの更新は冪等。
    let appliedSize = `${terminal.stdout.columns || 80}x${terminal.stdout.rows || 24}`;
    const applyResize = (): void => {
      const columns = terminal.stdout.columns || 80;
      const rows = terminal.stdout.rows || 24;
      const size = `${columns}x${rows}`;
      if (size === appliedSize) return;
      appliedSize = size;
      pty.resize(columns, rows);
      detector?.resize(rows);
    };
    addSignalHandler("SIGWINCH", applyResize);
    terminal.stdout.on?.("resize", applyResize);

    terminal.stdin.setEncoding?.("utf8");
    terminal.stdin.setRawMode?.(true);
    terminal.stdin.on("data", onInput);
    terminal.stdin.resume();

    const bindExit = (): void => {
      pty.onExit(({ exitCode, signal }) => {
        if (exited) return;
        if (restarting) {
          restarting = false;
          detector = pattern
            ? new IdleDetector(
                pattern,
                options.idleTimings ?? DEFAULT_IDLE_TIMINGS,
                terminal.stdout.rows || 24,
              )
            : undefined;
          try {
            // 会話を続けるため、起動時の挨拶の指示は渡し直さない。
            const args = launch.argsWithoutGreeting ?? launch.args;
            pty = spawnAgent(args.includes("--continue") ? args : [...args, "--continue"]);
            bindData();
            bindExit();
            return;
          } catch (error) {
            terminal.stderr.write(`${LABEL} agent restart failed: ${errorMessage(error)}\n`);
            exitCode = 1;
          }
        }
        exited = true;
        stopTimers();
        fetcher?.close();
        monitor?.close?.();
        messageMonitor?.close?.();
        status?.close();
        for (const [name, handler] of signalHandlers) signalProcess.off(name, handler);
        terminal.stdout.off?.("resize", applyResize);
        terminal.stdin.off("data", onInput);
        terminal.stdin.setRawMode?.(false);
        terminal.stdin.pause();
        resolveExit(signal ? 128 + signal : exitCode);
      });
    };
    bindExit();

    if (!options.notify || !detector) return;
    const limitReader = LIMIT_SCREEN_READERS[options.provider];
    const limits = limitReader
      ? new LimitResumer(
          limitReader,
          { ...DEFAULT_LIMIT_RESUME, ...options.limitResume },
          options.locale,
        )
      : undefined;
    if (!monitor && !limits && !messages) return;
    const statusPath = monitor?.statusPath ?? messageMonitor?.statusPath;
    if (statusPath) {
      status = new AttachStatusRecorder(
        statusPath,
        {
          pid: process.pid,
          provider: options.provider,
          patternVerifiedVersion: pattern?.verifiedVersion,
        },
        now(),
        (message) =>
          terminal.stderr.write(`${LABEL} could not write the attach status: ${message}\n`),
      );
    }
    if (!monitor) status?.watchStopped(now(), "register watch is disabled");
    let activeMonitor = monitor;
    let checking = false;
    const watch = async (): Promise<void> => {
      if (!activeMonitor) return;
      // 前の確認が終わるまで、次の確認を始めない。
      if (checking) return;
      checking = true;
      try {
        const result = await activeMonitor.check();
        if (!exited) {
          const update = result.versionUpdate;
          if (update && update.fingerprint !== lastUpdateFingerprint) {
            // 待ち受けまでの更新は、最初の版から最新のビルドまでの 1 件にまとめる。
            pendingUpdate = { ...update, before: pendingUpdate?.before ?? update.before };
            lastUpdateFingerprint = update.fingerprint;
            restartPending ||= options.restartOnUpdate === true;
            messageMonitor?.reload?.();
          }
          scheduler.observe(result, now());
          status?.checked(now());
        }
      } catch (error) {
        if (exited) return;
        // 通知と取り込みだけを止める。再開の合図は register を読まないため続ける。
        fetcher?.close();
        activeMonitor.close?.();
        activeMonitor = undefined;
        status?.watchStopped(now(), errorMessage(error));
        terminal.stderr.write(
          `${LABEL} register watch failed: ${errorMessage(error)}; notifications stopped\n`,
        );
      } finally {
        checking = false;
      }
    };
    let checkingMessages = false;
    let messagesFailed = false;
    const watchMessages = async (): Promise<void> => {
      if (!messageMonitor || checkingMessages) return;
      checkingMessages = true;
      try {
        const snapshot = await messageMonitor.check();
        if (exited) return;
        messages?.observe(snapshot, now());
        messagesFailed = false;
        status?.messagesChecked(now());
      } catch (error) {
        if (exited) return;
        status?.messagesChecked(now(), errorMessage(error));
        // 次の間隔でも確かめ直す。案内は、続けて失敗する間に 1 回だけ出す。
        if (messagesFailed) return;
        messagesFailed = true;
        terminal.stderr.write(
          `${LABEL} could not check the message inbox: ${errorMessage(error)}; retrying\n`,
        );
      } finally {
        checkingMessages = false;
      }
    };
    let fetching = false;
    const fetchRemote = async (): Promise<void> => {
      if (!fetcher || !activeMonitor || fetching || exited) return;
      fetching = true;
      try {
        const notice = await fetcher.fetch();
        if (notice && !exited) terminal.stderr.write(`${LABEL} ${notice}\n`);
      } finally {
        fetching = false;
      }
    };
    const startWatch = (): void => {
      if (exited) return;
      void watch();
      timers.push(setInterval(() => void watch(), options.intervalMs));
    };
    // agent を終えると裏の shell や agent も止まるため、再起動を伴う更新だけは、裏の処理が終わるまで待つ。
    const restartHeld = (): boolean =>
      pendingUpdate !== undefined && restartPending && detector?.background() === true;
    type Injection = { text: string; kind: AttachWaitingKind; markSent?: (at: number) => void };
    /** 同時にたまっても 1 つずつ入れる。順番は、再開の合図、版の更新、伝言、register の通知。 */
    const nextInjection = (): Injection | undefined => {
      const resume = limits?.due(now());
      if (resume) return { text: resume, kind: "resume" };
      if (limits?.holding()) return undefined;
      if (pendingUpdate && !restartHeld()) {
        const safe = (value: string): string => value.replace(/[^\w.+-]/gu, "");
        return {
          text: `${NOTICE_MARKER} ${orchestratorTranslator(options.locale)("notify.update", {
            before: safe(pendingUpdate.before),
            after: safe(pendingUpdate.after),
          })}`,
          kind: "update",
        };
      }
      const message = messages?.due(now());
      if (message) return { ...message, kind: "message" };
      if (!activeMonitor) return undefined;
      const notice = scheduler.due(now());
      return notice ? { text: notice, kind: "notice" } : undefined;
    };
    /** 利用上限の間に止めている知らせ。 */
    const heldByLimit = (): AttachWaitingKind | undefined => {
      if (!limits?.holding()) return undefined;
      if (pendingUpdate) return "update";
      if (messages?.due(now())) return "message";
      return activeMonitor && scheduler.due(now()) !== undefined ? "notice" : undefined;
    };
    const poll = (): void => {
      const currentDetector = detector;
      if (exited || restarting || !currentDetector) return;
      limits?.observe(currentDetector.view(), now());
      const injection = nextInjection();
      if (limits) status?.setLimits(limits.record());
      if (!injection) {
        confirmedOnce = false;
        // 利用上限の間に止めている通知も、待っている理由として残す。
        const held = heldByLimit();
        status?.observe(
          now(),
          held
            ? { kind: held, reason: "limit" }
            : restartHeld()
              ? { kind: "update", reason: "background" }
              : undefined,
        );
        return;
      }
      const { kind } = injection;
      const verdict = currentDetector.check(now());
      if (!verdict.idle) {
        confirmedOnce = false;
        if (limits && kind === "resume") {
          limits.markBlocked(verdict.reason, now());
          status?.setLimits(limits.record());
        }
        status?.observe(now(), {
          kind,
          reason: verdict.reason,
          screen: currentDetector.view().screen,
        });
        return;
      }
      // 注入の直前にもう一度確かめる（続けて 2 回の確かめで待ち受けのときだけ注入する）。
      if (!confirmedOnce) {
        confirmedOnce = true;
        return;
      }
      confirmedOnce = false;
      if (restartPending && kind === "update") {
        restartPending = false;
        restarting = true;
        pty.kill("SIGTERM");
        return;
      }
      pty.write(noticePaste(injection.text));
      if (kind === "update") {
        pendingUpdate = undefined;
      } else if (kind === "resume") {
        limits?.markResumed(now());
      } else {
        if (kind === "message") injection.markSent?.(now());
        else scheduler.markNotified();
        limits?.markSent();
      }
      if (limits) status?.setLimits(limits.record());
      status?.injected(now());
      const injectedPty = pty;
      setTimeout(() => {
        if (!exited && pty === injectedPty) pty.write("\r");
      }, options.enterDelayMs ?? 100);
    };
    if (monitor && fetcher) {
      // カーソルの無い初回に、すでにリモートにある項目を新しい変化と数えないよう、1 回取ってから確かめる。
      void fetchRemote().then(startWatch);
      timers.push(setInterval(() => void fetchRemote(), options.fetchIntervalMs));
    } else if (monitor) {
      startWatch();
    }
    if (messageMonitor) {
      status?.messagesStarted(now());
      void watchMessages();
      timers.push(setInterval(() => void watchMessages(), MESSAGE_CHECK_INTERVAL_MS));
    }
    timers.push(setInterval(poll, options.pollMs ?? 500));
  });
}

function cursorProjectKey(entry: RegisterChangesCursorProject): string {
  return `${entry.project_id}\n${entry.repository_key}`;
}

/** 通知する範囲。`requests` は依頼（受信箱の項目とほかの人の起票）だけ、`all` はすべての変化。 */
export type NotifyMode = "requests" | "all";

export function parseNotifyMode(value: string): NotifyMode {
  if (value === "requests" || value === "all") return value;
  throw new Error(`Invalid --notify: ${value}. Use requests or all`);
}

/** `--notify` を省いたときの範囲。統括の project（`coordinator.manages` を持つ）は `all`。 */
export function defaultNotifyMode(config: SpecDojoConfig, projectId: string): NotifyMode {
  return config.projects[projectId]?.coordinator?.manages?.length ? "all" : "requests";
}

type AttachProject = { rootDir: string; config: SpecDojoConfig; projectId: string };

function resolveAttachProject(
  projectOption: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): AttachProject {
  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  if (!config) throw new Error(`No config found: ${configPath}`);
  const projectId = resolveOrchestratorProjectId(config, projectOption, env, rootDir);
  // attach はこの誤りを 1 行で示し、通知だけを止めて TUI の起動を続ける。
  if (!projectId) {
    throw new Error(`no project in ${configPath} yet; restart attach after creating one`);
  }
  return { rootDir, config, projectId };
}

/**
 * `createRegisterChangesMonitor` の確認を、中継とは別のプロセスで動かす。設定の誤りは、プロセスを
 * 起動する前にここで投げる。`mode` を省くと、project の種類で決まる範囲になる。
 */
export function createRegisterChangesWatch(
  projectOption: string | undefined,
  execArgv?: string[],
  mode?: NotifyMode,
): AttachMonitor {
  const { rootDir, config, projectId } = resolveAttachProject(projectOption);
  const notifyMode = mode ?? defaultNotifyMode(config, projectId);
  const unchecked =
    notifyMode === "requests" ? projectsWithoutUserEmail(rootDir, config, projectId) : [];
  const watch = createWatchProcess({ args: [notifyMode, projectId], execArgv });
  const cursorPath = registerChangesCursorPath(rootDir, projectId);
  return {
    cursorPath,
    statusPath: attachStatusPathFromCursor(cursorPath),
    ...(unchecked.length > 0 ? { startupNotice: missingUserEmailNotice(unchecked) } : {}),
    check: () => watch.check(),
    close: () => watch.close(),
  };
}

/**
 * 統括との伝言の受信箱の確認。伝言を使わない project（宣言が無い、設定が切れている、統括のリポジトリが
 * 見えないなど）では、`orchestrator brief` と同じく何も出さずに undefined を返す。宛先は起動のときに 1 回だけ
 * 決めるため、設定を変えたら `attach` を起動し直す。
 */
export function createMessageWatch(
  projectOption: string | undefined,
  execArgv?: string[],
): AttachMessageMonitor | undefined {
  let project: AttachProject;
  try {
    project = resolveAttachProject(projectOption);
  } catch {
    // 設定の誤りは、register の監視の側が示す。
    return undefined;
  }
  const { rootDir, config, projectId } = project;
  try {
    const { inbox, label } = resolveMessageSelf(rootDir, config, projectId);
    return {
      projectId,
      statusPath: attachStatusPathFromCursor(registerChangesCursorPath(rootDir, projectId)),
      ...createMessageWatchProcess(inbox, label, execArgv),
    };
  } catch (error) {
    if (error instanceof MessageAddressError) return undefined;
    throw error;
  }
}

/** `attach` が監視する project の register の専用ブランチを取る部品。`sync` が無効なら undefined。 */
export function createAttachFetcher(projectOption: string | undefined): AttachFetcher | undefined {
  const { rootDir, config, projectId } = resolveAttachProject(projectOption);
  return createRegisterFetcher(rootDir, config, projectId);
}

/**
 * 監視の部品を呼ぶ（監視のプロセスの中で動く）。カーソルを進めるのは `register changes` だけで、ここでは
 * カーソルに位置の無い project の今の位置だけを書き足す（初回は覚えるだけで数えない）。
 */
export function createRegisterChangesMonitor(
  projectOption: string | undefined,
  mode: NotifyMode,
  env: NodeJS.ProcessEnv = process.env,
): AttachMonitor {
  const { rootDir, config, projectId } = resolveAttachProject(projectOption, env);
  const authors: RegisterAuthorCache = new Map();
  const cursorPath = registerChangesCursorPath(rootDir, projectId);
  const readCursor = (): RegisterChangesCursor | null => {
    try {
      return readRegisterChangesCursor(cursorPath);
    } catch {
      return null;
    }
  };
  return {
    cursorPath,
    check: () => {
      const cursor = readCursor();
      const computation = checkRegisterChanges({ rootDir, config, projectId, cursor });
      const known = new Set((cursor?.projects ?? []).map(cursorProjectKey));
      const added = computation.cursor.projects.filter(
        (entry) => !known.has(cursorProjectKey(entry)),
      );
      if (cursor === null || added.length > 0) {
        // 読んでいる間に `register` のコマンドが足した既読の記録を落とさないよう、書く直前に読み直す。
        const fresh = readCursor();
        writeRegisterChangesCursor(cursorPath, {
          ...computation.cursor,
          projects: [...(fresh?.projects ?? cursor?.projects ?? []), ...added],
          acked_event_ids: fresh?.acked_event_ids ?? cursor?.acked_event_ids ?? [],
        });
      }
      return mode === "requests"
        ? selectRegisterRequests({ rootDir, config, cursor, computation, authors })
        : computation.result;
    },
  };
}

const DURATION_UNITS: Record<string, number> = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 };

/** `30s`・`2m` などの時間をミリ秒にする。 */
export function parseAttachDuration(option: string, value: string): number {
  const match = /^([1-9]\d*)(ms|s|m|h)$/u.exec(value.trim());
  if (!match)
    throw new Error(`${option} must be <positive integer><ms|s|m|h> (e.g. 30s): ${value}`);
  return Number(match[1]) * DURATION_UNITS[match[2]!]!;
}

/** `--fetch-interval` の値をミリ秒にする。`0` は取らないことを表す。 */
export function parseFetchInterval(value: string): number {
  if (/^0(?:ms|s|m|h)?$/u.test(value.trim())) return 0;
  return parseAttachDuration("--fetch-interval", value);
}

export type OrchestratorAttachCommandOptions = {
  provider: string;
  project?: string;
  interval: string;
  coalesce: string;
  fetchInterval: string;
  /** commander の `--no-notify` は false、`--notify <値>` はその値になる。 */
  notify?: string | false;
  /** `--no-notify` と `--notify <値>` の両方を渡した。 */
  notifyConflict?: boolean;
  /** commander の `--no-resume-after-limit` は `resumeAfterLimit: false` になる。 */
  resumeAfterLimit?: boolean;
  restartOnUpdate?: boolean;
  /** commander の `--no-greeting` は `greeting: false` になる。 */
  greeting?: boolean;
};

/** `specdojo orchestrator attach` の本体。TUI を起動する前の誤り（設定・引数）は 1。 */
export async function runOrchestratorAttachCommand(
  providerArgs: string[],
  opts: OrchestratorAttachCommandOptions,
): Promise<void> {
  let launch: OrchestratorLaunch;
  let options: AttachOptions;
  try {
    const provider = parseOrchestratorProvider(opts.provider);
    if (opts.notifyConflict) {
      throw new Error("--notify and --no-notify cannot be used together; give only one of them");
    }
    if (opts.restartOnUpdate && provider !== "claude" && provider !== "opencode") {
      throw new Error("--restart-on-update requires claude or opencode (--continue support)");
    }
    const mode = typeof opts.notify === "string" ? parseNotifyMode(opts.notify) : undefined;
    options = {
      provider,
      restartOnUpdate: opts.restartOnUpdate,
      locale: getOutputLocale(readConfigUnvalidated()),
      notify: opts.notify !== false,
      intervalMs: parseAttachDuration("--interval", opts.interval),
      coalesceMs: parseAttachDuration("--coalesce", opts.coalesce),
      limitResume: { resume: opts.resumeAfterLimit !== false },
      createMonitor: () => createRegisterChangesWatch(opts.project, undefined, mode),
      createMessageMonitor: () => createMessageWatch(opts.project),
      fetchIntervalMs: parseFetchInterval(opts.fetchInterval),
      createFetcher: () => createAttachFetcher(opts.project),
    };
    launch = resolveOrchestratorLaunch({
      provider,
      providerArgs,
      project: opts.project,
      greeting: opts.greeting,
    });
  } catch (error) {
    process.stderr.write(`${errorMessage(error)}\n`);
    process.exitCode = 1;
    return;
  }
  try {
    const exitCode = await runOrchestratorAttach(launch, options);
    if (exitCode !== 0) process.exitCode = exitCode;
  } catch (error) {
    process.stderr.write(`${errorMessage(error)}\n`);
    process.exitCode = 1;
  }
}
