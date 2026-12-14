// `orchestrator attach` の待ち受けの見分け（PJR-481X）。注入は「入力中でない」「出力が静か」「画面が
// 待ち受け」の 3 つがそろったときだけ行う。プロバイダーごとの差は画面の型の表（IDLE_SCREEN_PATTERNS）
// だけに集める。設計は specdojo:coordinator-orchestrator-guide の「register の変化の通知」の
// 「待ち受けの見分け方」。
import type { OrchestratorProvider } from "./launch.js";

/** 画面の型。`busy`・`confirm` のどれかに当たれば待ち受けでない。`idle` に当たれば待ち受け。 */
export type IdleScreenPattern = {
  /** 処理中の表示（考えている途中・コマンドの実行中）。 */
  busy: readonly RegExp[];
  /** 承認の確認（権限・実行の可否を尋ねている途中）。 */
  confirm: readonly RegExp[];
  /** 入力欄が空の待ち受けの案内。 */
  idle: readonly RegExp[];
  /** 型を確かめた版。実機で確かめるまでは undefined。 */
  verifiedVersion: string | undefined;
  /** 型の出どころ。 */
  source: string;
};

/**
 * プロバイダーごとの画面の型。型の無いプロバイダーでは注入しない。
 *
 * claude: _ASSUMPTION_ executor の環境では claude を PTY で起動して画面を写せなかったため、Claude
 * Code の公開の表示から置いた仮の型。処理中は「esc to interrupt」（中断のキーの案内）、権限の確認は
 * 「Do you want to ...?」と番号つきの選択肢（`❯ 1. Yes`）、入力欄が空の待ち受けは「? for shortcuts」の
 * 案内。実機で確かめる段（PJR-S7N9 の子の「通知を通して確かめる」）で版を書き、型を直す。
 */
export const IDLE_SCREEN_PATTERNS: Readonly<
  Partial<Record<OrchestratorProvider, IdleScreenPattern>>
> = {
  claude: {
    busy: [/esc to interrupt/i],
    confirm: [/Do you want to\b/i, /^\s*[❯>]?\s*1\.\s+Yes\b/m],
    idle: [/\?\s+for shortcuts/i],
    verifiedVersion: undefined,
    source: "Claude Code public UI (assumption; confirm on a real screen)",
  },
};

export function idleScreenPattern(provider: OrchestratorProvider): IdleScreenPattern | undefined {
  return IDLE_SCREEN_PATTERNS[provider];
}

export type ScreenState = "idle" | "busy" | "confirm" | "unknown";

/** 画面の末尾を型に当てる。処理中・承認の確認を先に見て、どちらかに当たれば待ち受けにしない。 */
export function classifyScreen(pattern: IdleScreenPattern, screen: string): ScreenState {
  if (pattern.busy.some((re) => re.test(screen))) return "busy";
  if (pattern.confirm.some((re) => re.test(screen))) return "confirm";
  if (pattern.idle.some((re) => re.test(screen))) return "idle";
  return "unknown";
}

// CSI（ESC [ ... 終端）、OSC（ESC ] ... BEL か ESC \）、そのほかの 2 バイトの ESC の列。

const ANSI_SEQUENCE = /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-Z\\-_])/g;

const OTHER_CONTROL = /[\x00-\x08\x0b-\x1f\x7f]/g;

/** 端末の制御の列と、改行以外の制御文字を除く。`\r` は行の頭に戻るため改行として扱う。 */
export function stripTerminalControls(text: string): string {
  return text.replace(ANSI_SEQUENCE, "").replace(/\r\n?/g, "\n").replace(OTHER_CONTROL, "");
}

// 1 つの塊を、端末の制御の列（CSI・OSC・2 バイトの ESC）・制御文字・ふつうの文字に分ける。

const TOKEN =
  /\x1b\[([0-?]*)[ -/]*([@-~])|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]|[\x00-\x1f\x7f]|[^\x00-\x1f\x7f\x1b]+/gu;

/**
 * 出力から画面の行を組み立て直す、最小の端末の模型。TUI はカーソルを上へ戻して行を消し、描き直すため
 * （Ink の eraseLines など）、行の消去・カーソルの移動・画面の消去だけを扱う。文字の幅・折り返し・
 * スクロール領域は扱わない。画面の見分けは、空でない最後の数行で行う。
 * _ASSUMPTION_: 足りなければ `@xterm/headless` などの部品を足す案を、依存の追加として利用者に諮る。
 */
export class ScreenTail {
  private grid: string[][] = [[]];
  private row = 0;
  private col = 0;
  private pending = "";

  constructor(
    private readonly lines = 12,
    private readonly rows = 50,
    private readonly maxLines = 500,
  ) {}

  push(chunk: string): void {
    // 列の途中で切れた ESC は次の塊とつなげてから読む。
    let data = this.pending + chunk;
    this.pending = "";
    const lastEsc = data.lastIndexOf("\x1b");
    if (lastEsc >= 0 && data.length - lastEsc < 64 && !this.isComplete(data.slice(lastEsc))) {
      this.pending = data.slice(lastEsc);
      data = data.slice(0, lastEsc);
    }
    for (const match of data.matchAll(TOKEN)) {
      const token = match[0];
      if (match[2] !== undefined) this.csi(match[1] ?? "", match[2]);
      else if (token.startsWith("\x1b")) continue;
      else if (token === "\r") this.col = 0;
      else if (token === "\n") this.moveRow(1, true);
      else if (token === "\b") this.col = Math.max(0, this.col - 1);
      else if (token === "\t") this.col = (Math.floor(this.col / 8) + 1) * 8;
      else if (token.length === 1 && token.charCodeAt(0) < 0x20) continue;
      else if (token === "\x7f") continue;
      else this.print(token);
    }
    if (this.grid.length > this.maxLines) {
      const drop = this.grid.length - this.maxLines;
      this.grid.splice(0, drop);
      this.row = Math.max(0, this.row - drop);
    }
  }

  private isComplete(sequence: string): boolean {
    ANSI_SEQUENCE.lastIndex = 0;
    const match = ANSI_SEQUENCE.exec(sequence);
    ANSI_SEQUENCE.lastIndex = 0;
    return match !== null && match.index === 0;
  }

  private line(): string[] {
    while (this.grid.length <= this.row) this.grid.push([]);
    return this.grid[this.row]!;
  }

  private moveRow(delta: number, resetCol = false): void {
    this.row = Math.max(0, this.row + delta);
    this.line();
    if (resetCol) this.col = 0;
  }

  private print(text: string): void {
    const line = this.line();
    for (const char of text) {
      while (line.length < this.col) line.push(" ");
      line[this.col] = char;
      this.col += 1;
    }
  }

  private csi(params: string, final: string): void {
    const values = params.replace(/^[?>=<]/, "").split(";");
    const n = Math.max(1, Number(values[0]) || 1);
    const mode = Number(values[0]) || 0;
    switch (final) {
      case "A":
        this.moveRow(-n);
        break;
      case "B":
        this.moveRow(n);
        break;
      case "E":
        this.moveRow(n, true);
        break;
      case "F":
        this.moveRow(-n, true);
        break;
      case "C":
        this.col += n;
        break;
      case "D":
        this.col = Math.max(0, this.col - n);
        break;
      case "G":
        this.col = n - 1;
        break;
      case "H":
      case "f": {
        const top = Math.max(0, this.grid.length - this.rows);
        this.row = top + Math.max(1, Number(values[0]) || 1) - 1;
        this.col = Math.max(1, Number(values[1]) || 1) - 1;
        this.line();
        break;
      }
      case "K": {
        const line = this.line();
        if (mode === 0) line.splice(this.col);
        else if (mode === 1) line.fill(" ", 0, Math.min(line.length, this.col + 1));
        else line.splice(0);
        break;
      }
      case "J":
        if (mode === 0) {
          this.line().splice(this.col);
          this.grid.splice(this.row + 1);
        } else if (mode === 2 || mode === 3) {
          this.grid = [[]];
          this.row = 0;
          this.col = 0;
        }
        break;
      default:
        break;
    }
  }

  /** 空でない最後の数行。 */
  screen(): string {
    return this.grid
      .map((line) => line.join("").trimEnd())
      .filter((line) => line.trim() !== "")
      .slice(-this.lines)
      .join("\n");
  }
}

/**
 * 利用者の入力を数える。入力欄に打った文字の数を Enter で 0 に戻す。Backspace で 1 つ減らし、Ctrl+C・
 * Ctrl+U で 0 に戻す。矢印などの ESC の列は数えず、bracketed paste で貼った文字は数える。
 */
export class InputTracker {
  private typed = 0;
  private lastInputAt: number | undefined;
  private escape: "none" | "esc" | "csi" | "ss3" = "none";
  private csi = "";
  private inPaste = false;

  push(data: string, now: number): void {
    this.lastInputAt = now;
    for (const char of data) {
      if (this.escape === "esc") {
        if (char === "[") {
          this.escape = "csi";
          this.csi = "";
        } else if (char === "O") {
          this.escape = "ss3";
        } else {
          this.escape = "none";
        }
        continue;
      }
      if (this.escape === "ss3") {
        this.escape = "none";
        continue;
      }
      if (this.escape === "csi") {
        const code = char.charCodeAt(0);
        if (code >= 0x40 && code <= 0x7e) {
          this.escape = "none";
          if (char === "~" && this.csi === "200") this.inPaste = true;
          if (char === "~" && this.csi === "201") this.inPaste = false;
        } else {
          this.csi += char;
        }
        continue;
      }
      if (char === "\x1b") {
        this.escape = "esc";
        continue;
      }
      if (this.inPaste) {
        if (char !== "\r" && char !== "\n") this.typed += 1;
        continue;
      }
      if (char === "\r" || char === "\n") this.typed = 0;
      else if (char === "\x7f" || char === "\b") this.typed = Math.max(0, this.typed - 1);
      else if (char === "\x03" || char === "\x15") this.typed = 0;
      else if (char.charCodeAt(0) >= 0x20) this.typed += 1;
    }
  }

  typedCount(): number {
    return this.typed;
  }

  lastInput(): number | undefined {
    return this.lastInputAt;
  }
}

export type IdleTimings = {
  /** 最後のキー入力から待つ時間（ミリ秒）。 */
  inputQuietMs: number;
  /** 出力が止まってから待つ時間（ミリ秒）。 */
  outputQuietMs: number;
};

export const DEFAULT_IDLE_TIMINGS: IdleTimings = { inputQuietMs: 5000, outputQuietMs: 2000 };

export type IdleVerdict =
  { idle: true } | { idle: false; reason: "typing" | "input-pending" | "output" | ScreenState };

/** 3 つの条件をまとめて見分ける。出力と入力を流し込み、`check` で今が待ち受けかを返す。 */
export class IdleDetector {
  private readonly screen = new ScreenTail();
  private readonly input = new InputTracker();
  private lastOutputAt: number | undefined;

  constructor(
    private readonly pattern: IdleScreenPattern,
    private readonly timings: IdleTimings = DEFAULT_IDLE_TIMINGS,
  ) {}

  output(data: string, now: number): void {
    this.lastOutputAt = now;
    this.screen.push(data);
  }

  inputData(data: string, now: number): void {
    this.input.push(data, now);
  }

  check(now: number): IdleVerdict {
    const lastInput = this.input.lastInput();
    if (lastInput !== undefined && now - lastInput < this.timings.inputQuietMs) {
      return { idle: false, reason: "typing" };
    }
    if (this.input.typedCount() > 0) return { idle: false, reason: "input-pending" };
    if (this.lastOutputAt === undefined || now - this.lastOutputAt < this.timings.outputQuietMs) {
      return { idle: false, reason: "output" };
    }
    const state = classifyScreen(this.pattern, this.screen.screen());
    return state === "idle" ? { idle: true } : { idle: false, reason: state };
  }
}
