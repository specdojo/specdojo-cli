// `specdojo orchestrator attach`（PJR-481X）。`orchestrator launch` と同じ組み立てで TUI を起動し、起動
// だけを PTY（`node-pty`）へ替える。間隔ごとに監視の部品（`register/changes.ts`）を中継とは別のプロセス
// （`attach-watch.ts`）で動かして register の変化を数え、待ち受けのときだけ決まった 1 行の通知を
// bracketed paste で注入する。利用上限のリセットの後も止まったままのときは、再開の合図を注入する
// （`attach-limit.ts`）。`node-pty` が読めないときと、標準入出力が端末でないときは `launch` と同じ起動に
// 切り替える。設計は specdojo:coordinator-orchestrator-guide の「register の変化の通知」。
import { spawn } from "node:child_process";
import { checkRegisterChanges, type RegisterChangesResult } from "../register/changes.js";
import {
  readRegisterChangesCursor,
  REGISTER_CHANGES_CURSOR_ENV,
  registerChangesCursorPath,
  writeRegisterChangesCursor,
  type RegisterChangesCursor,
  type RegisterChangesCursorProject,
} from "../register/changes-cursor.js";
import { loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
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
import { NoticeScheduler, noticePaste } from "./attach-notify.js";
import { createWatchProcess } from "./attach-watch.js";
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
  check(): RegisterChangesResult | Promise<RegisterChangesResult>;
  /** 確認の途中でもすぐに片付ける。TUI が終わったときと、通知を止めたときに呼ぶ。 */
  close?(): void;
}

export type AttachOptions = {
  provider: OrchestratorProvider;
  /** false なら、通知も再開の合図も注入しない。 */
  notify: boolean;
  /** 利用上限のリセットの後の再開の合図。省略した値は既定値。 */
  limitResume?: Partial<LimitResumeOptions>;
  intervalMs: number;
  coalesceMs: number;
  /** 監視を作る。投げたら通知だけを止める。 */
  createMonitor?: () => AttachMonitor;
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
    } catch (error) {
      terminal.stderr.write(
        `${LABEL} register watch is disabled: ${errorMessage(error)}; notifications stopped\n`,
      );
    }
  }
  const env = { ...launch.env };
  if (monitor?.cursorPath) env[REGISTER_CHANGES_CURSOR_ENV] = monitor.cursorPath;

  const pty = ptySpawn(launch.command, launch.args, {
    name: env.TERM?.trim() || "xterm-256color",
    cols: terminal.stdout.columns || 80,
    rows: terminal.stdout.rows || 24,
    cwd: launch.cwd,
    env: stringEnv(env),
  });

  return await new Promise<number>((resolveExit) => {
    const detector = pattern
      ? new IdleDetector(
          pattern,
          options.idleTimings ?? DEFAULT_IDLE_TIMINGS,
          terminal.stdout.rows || 24,
        )
      : undefined;
    const scheduler = new NoticeScheduler(options.coalesceMs);
    const timers: Array<ReturnType<typeof setInterval>> = [];
    const signalHandlers: Array<[NodeJS.Signals, () => void]> = [];
    let exited = false;
    let confirmedOnce = false;

    const stopTimers = (): void => {
      for (const timer of timers.splice(0)) clearInterval(timer);
    };

    const onInput = (data: string | Buffer): void => {
      const text = typeof data === "string" ? data : data.toString("utf8");
      detector?.inputData(text, now());
      pty.write(text);
    };

    pty.onData((data) => {
      detector?.output(data, now());
      terminal.stdout.write(data);
    });

    const addSignalHandler = (signal: NodeJS.Signals, handler: () => void): void => {
      signalHandlers.push([signal, handler]);
      signalProcess.on(signal, handler);
    };
    addSignalHandler("SIGINT", () => undefined);
    addSignalHandler("SIGQUIT", () => undefined);
    for (const signal of FORWARDED_SIGNALS) addSignalHandler(signal, () => pty.kill(signal));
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

    pty.onExit(({ exitCode, signal }) => {
      if (exited) return;
      exited = true;
      stopTimers();
      monitor?.close?.();
      for (const [name, handler] of signalHandlers) signalProcess.off(name, handler);
      terminal.stdout.off?.("resize", applyResize);
      terminal.stdin.off("data", onInput);
      terminal.stdin.setRawMode?.(false);
      terminal.stdin.pause();
      resolveExit(signal ? 128 + signal : exitCode);
    });

    if (!options.notify || !detector) return;
    const limitReader = LIMIT_SCREEN_READERS[options.provider];
    const limits = limitReader
      ? new LimitResumer(limitReader, { ...DEFAULT_LIMIT_RESUME, ...options.limitResume })
      : undefined;
    if (!monitor && !limits) return;
    let activeMonitor = monitor;
    let checking = false;
    const watch = async (): Promise<void> => {
      if (!activeMonitor) return;
      // 前の確認が終わるまで、次の確認を始めない。
      if (checking) return;
      checking = true;
      try {
        const result = await activeMonitor.check();
        if (!exited) scheduler.observe(result, now());
      } catch (error) {
        if (exited) return;
        // 通知だけを止める。再開の合図は register を読まないため続ける。
        activeMonitor.close?.();
        activeMonitor = undefined;
        terminal.stderr.write(
          `${LABEL} register watch failed: ${errorMessage(error)}; notifications stopped\n`,
        );
      } finally {
        checking = false;
      }
    };
    const nextInjection = (): { text: string; resume: boolean } | undefined => {
      const resume = limits?.due(now());
      if (resume) return { text: resume, resume: true };
      if (!activeMonitor || limits?.holding()) return undefined;
      const notice = scheduler.due(now());
      return notice ? { text: notice, resume: false } : undefined;
    };
    const poll = (): void => {
      if (exited) return;
      limits?.observe(detector.view(), now());
      const injection = nextInjection();
      if (!injection) {
        confirmedOnce = false;
        return;
      }
      if (!detector.check(now()).idle) {
        confirmedOnce = false;
        return;
      }
      // 注入の直前にもう一度確かめる（続けて 2 回の確かめで待ち受けのときだけ注入する）。
      if (!confirmedOnce) {
        confirmedOnce = true;
        return;
      }
      confirmedOnce = false;
      pty.write(noticePaste(injection.text));
      if (injection.resume) {
        limits?.markResumed(now());
      } else {
        scheduler.markNotified();
        limits?.markSent();
      }
      setTimeout(() => {
        if (!exited) pty.write("\r");
      }, options.enterDelayMs ?? 100);
    };
    if (monitor) {
      void watch();
      timers.push(setInterval(() => void watch(), options.intervalMs));
    }
    timers.push(setInterval(poll, options.pollMs ?? 500));
  });
}

function cursorProjectKey(entry: RegisterChangesCursorProject): string {
  return `${entry.project_id}\n${entry.repository_key}`;
}

/**
 * `createRegisterChangesMonitor` の確認を、中継とは別のプロセスで動かす。設定の誤りは、プロセスを
 * 起動する前にここで投げる。
 */
export function createRegisterChangesWatch(
  projectOption: string | undefined,
  execArgv?: string[],
): AttachMonitor {
  const { cursorPath } = createRegisterChangesMonitor(projectOption);
  const watch = createWatchProcess({
    args: projectOption === undefined ? [] : [projectOption],
    execArgv,
  });
  return { cursorPath, check: () => watch.check(), close: () => watch.close() };
}

/**
 * 監視の部品を呼ぶ（監視のプロセスの中で動く）。カーソルを進めるのは `register changes` だけで、ここでは
 * カーソルに位置の無い project の今の位置だけを書き足す（初回は覚えるだけで数えない）。
 */
export function createRegisterChangesMonitor(
  projectOption: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): AttachMonitor {
  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  if (!config) throw new Error(`No config found: ${configPath}`);
  const projectId = resolveOrchestratorProjectId(config, projectOption, env);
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
      return computation.result;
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

export type OrchestratorAttachCommandOptions = {
  provider: string;
  project?: string;
  interval: string;
  coalesce: string;
  /** commander の `--no-notify` は `notify: false` になる。 */
  notify?: boolean;
  /** commander の `--no-resume-after-limit` は `resumeAfterLimit: false` になる。 */
  resumeAfterLimit?: boolean;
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
    options = {
      provider,
      notify: opts.notify !== false,
      intervalMs: parseAttachDuration("--interval", opts.interval),
      coalesceMs: parseAttachDuration("--coalesce", opts.coalesce),
      limitResume: { resume: opts.resumeAfterLimit !== false },
      createMonitor: () => createRegisterChangesWatch(opts.project),
    };
    launch = resolveOrchestratorLaunch({ provider, providerArgs, project: opts.project });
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
