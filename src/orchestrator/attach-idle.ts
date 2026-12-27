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
  /** 入力を待っている画面（入力欄）。 */
  idle: readonly RegExp[];
  /** 裏で shell や agent が動いている表示。待ち受けかどうかは変えない（agent の再起動だけを待たせる）。 */
  background?: readonly RegExp[];
  /** 型を確かめた版。実機で確かめるまでは undefined。 */
  verifiedVersion: string | undefined;
  /** 型の出どころ。 */
  source: string;
};

/**
 * claude の入力欄: 罫線（`─` の行）に挟まれた `❯` の行があり、その下の行（1 行あいてもよい）に
 * モードの切り替えの案内（`shift+tab to cycle`）がある。`❯` だけでは待ち受けにしない（信頼の確認の
 * 画面にも `❯ No, exit` がある）。agent や会話に名前があると、上の罫線の右端に名前が付く
 * （`──── specdojo-orchestrator ─`。日本語や空白を含むことがある）。入力欄に打った文字は画面だけでは
 * 例文と見分けられないため、入力の追跡（InputTracker）で見る。
 */
const CLAUDE_PROMPT_BOX =
  /^[ \t]*─{8,}(?:[ \t]+[^\s─][^\n]*─)?[ \t]*\n[ \t]*❯[^\n]*\n[ \t]*─{8,}[ \t]*\n(?:[^\n]*\n)?[^\n]*shift\+tab to cycle/m;

/**
 * 裏で shell や agent が動いている間の claude の最下行。`shift+tab to cycle` が `↓ to manage` に替わる
 * （PJR-A7JR で報告された `⏵⏵ auto mode on · 4 shells · ← 1 agent · ↓ to manage`）。会話の本文に同じ
 * 文字列が出ても当たらないよう、画面の最後の行だけを見る。
 */
const CLAUDE_MANAGE_FOOTER = /^[^\n]*\S[ \t]+·[ \t]+↓ to manage\b[^\n]*$(?![\s\S])/m;

/** 最下行が CLAUDE_MANAGE_FOOTER のときの入力欄。罫線の形は CLAUDE_PROMPT_BOX と同じ。 */
const CLAUDE_PROMPT_BOX_BACKGROUND = new RegExp(
  /^[ \t]*─{8,}(?:[ \t]+[^\s─][^\n]*─)?[ \t]*\n[ \t]*❯[^\n]*\n[ \t]*─{8,}[ \t]*\n(?:[^\n]*\n)?/
    .source + CLAUDE_MANAGE_FOOTER.source,
  "m",
);

/**
 * 最下行が CLAUDE_MANAGE_FOOTER のときの処理中の行（`✻ Pontificating… (3s · thinking)`）。
 * _ASSUMPTION_: 裏の処理があるときの処理中の画面は録れておらず、最下行に `esc to interrupt` が残るかを
 * 確かめていないため、この行でも処理中とみなす。終わった後の `✻ Worked for 3s` には `…` が無い。
 */
const CLAUDE_SPINNER_BACKGROUND = new RegExp(
  /^[ \t]*[·✢✳✶✻✽*][ \t]+[^\n]*…[ \t]*(?:\([^\n]*)?\n(?:[^\n]*\n)*/.source +
    CLAUDE_MANAGE_FOOTER.source,
  "m",
);

/**
 * codex の入力欄: 罫線に挟まれた `›` の行があり、下の行（モデル名などの状態の行は 2 行まで）に
 * `? for shortcuts` がある。この案内は処理中も残ることがあるため、`busy` を先に見る。
 */
const CODEX_PROMPT_BOX =
  /^[ \t]*─{8,}[ \t]*\n[ \t]*›[^\n]*\n[ \t]*─{8,}[ \t]*\n(?:[^\n]*\n){0,2}[^\n]*\? for shortcuts/m;

/**
 * opencode の入力欄: `┃` の枠の行と枠の下辺（`╹▀▀…`）の次に `tab agents` の行がある。会話の引用にも
 * `┃` が使われるため、下辺まで見る。
 */
const OPENCODE_PROMPT_BOX = /^[ \t]*┃[^\n]*\n[ \t]*╹▀{8,}[^\n]*\n[^\n]*\btab agents\b/m;

/**
 * プロバイダーごとの画面の型。型の無いプロバイダーでは注入しない。
 *
 * claude: Claude Code 2.1.341 と 2.1.348（`--agent` つきの待ち受けだけ）の実機の画面を `node-pty` で
 * 録ったもの（`claude-2.1.341/`・`claude-2.1.348/`）に合わせた型。処理中は `esc to interrupt`
 * （中断のキーの案内）、承認の確認は信頼の確認などの `enter to confirm`・`esc to cancel` と、権限の
 * 確認の「Do you want to ...?」・番号つきの選択肢（`❯ 1. Yes`）。待ち受けは CLAUDE_PROMPT_BOX。
 * _ASSUMPTION_: 最下行が `↓ to manage` の型（CLAUDE_PROMPT_BOX_BACKGROUND）は、利用者の報告の最下行に
 * 合わせたもので、画面の録りは無く、報告の画面の版も分からない。`verifiedVersion` は録りのある版のまま。
 *
 * codex: Codex CLI 0.177.4 の録り（`codex-0.177.4/`）に合わせた型。処理中は `esc to interrupt`。
 * _ASSUMPTION_: 承認の確認の録りは無く、公開のソース（`approval_overlay.rs`）の見出しと選択肢、
 * 確定と中止の案内から仮に置いた。実機で確かめる。
 *
 * opencode: opencode 1.19.6 の録り（`opencode-1.19.6/`）に合わせた型。処理中は `esc interrupt`
 * （`to` が無い。1 回目の Esc の後は `esc again to interrupt`）。
 * _ASSUMPTION_: 権限の確認の録りは無く、公開のソース（`permission.tsx`）と公式の文書の
 * once・always・reject から仮に置いた。応答が終わった後の画面も録れていないため、実機で確かめる。
 */
export const IDLE_SCREEN_PATTERNS: Readonly<
  Partial<Record<OrchestratorProvider, IdleScreenPattern>>
> = {
  claude: {
    busy: [/esc to interrupt/i, CLAUDE_SPINNER_BACKGROUND],
    confirm: [
      /enter to confirm/i,
      /esc to cancel/i,
      /Do you want to\b/i,
      /^\s*[❯>]?\s*1\.\s+Yes\b/m,
    ],
    idle: [CLAUDE_PROMPT_BOX, CLAUDE_PROMPT_BOX_BACKGROUND],
    background: [CLAUDE_MANAGE_FOOTER],
    verifiedVersion: "2.1.348",
    source:
      "tests/fixtures/orchestrator-attach/claude-2.1.341/ and claude-2.1.348/ (recorded with node-pty)",
  },
  codex: {
    busy: [/esc to interrupt/i],
    confirm: [
      /Would you like to (run|send|grant|make)\b/i,
      /Do you want to approve\b/i,
      /enter to (confirm|continue)/i,
      /esc to cancel/i,
      /Yes, proceed/i,
      /^\s*[›>]?\s*1\.\s+Yes\b/m,
    ],
    idle: [CODEX_PROMPT_BOX],
    verifiedVersion: "0.177.4",
    source: "tests/fixtures/orchestrator-attach/codex-0.177.4/ (recorded with node-pty)",
  },
  opencode: {
    busy: [/esc (again to )?interrupt/i],
    confirm: [
      /Permission required/i,
      /Reject permission/i,
      /Allow once\b/i,
      /Allow always\b/i,
      /enter\s+confirm\b/i,
      /esc\s+dismiss\b/i,
    ],
    idle: [OPENCODE_PROMPT_BOX],
    verifiedVersion: "1.19.6",
    source: "tests/fixtures/orchestrator-attach/opencode-1.19.6/ (recorded with node-pty)",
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

const ESC = "\x1b";

/** 終わりの来ない文字列の列（DCS など）をこの長さまで次の塊を待つ。超えたら ESC だけを捨てる。 */
const MAX_PENDING_SEQUENCE = 16_384;

/**
 * 出力を読む単位。`csi` はカーソルや消去の列、`esc` は 2 バイト（と nF）の ESC の列、`skip` は
 * 画面に何も残さない列（OSC・DCS・SOS・PM・APC）、`control` は制御文字、`text` はふつうの文字。
 */
export type TerminalToken =
  | { kind: "csi"; params: string; final: string }
  | { kind: "esc"; final: string }
  | { kind: "skip" }
  | { kind: "control"; char: string }
  | { kind: "text"; text: string };

type ScanStep = { token: TerminalToken; length: number } | "incomplete";

function isFinal(code: number): boolean {
  return code >= 0x40 && code <= 0x7e;
}

/** `data[start]` の ESC から始まる列を読む。塊の終わりで切れていれば `"incomplete"`。 */
function scanEscape(data: string, start: number): ScanStep {
  const next = data[start + 1];
  if (next === undefined) return "incomplete";
  const code = next.charCodeAt(0);
  if (next === "[") {
    let j = start + 2;
    while (j < data.length && /[0-?]/.test(data[j]!)) j += 1;
    const params = data.slice(start + 2, j);
    while (j < data.length && /[ -/]/.test(data[j]!)) j += 1;
    if (j >= data.length) return "incomplete";
    // 終端でない文字が来たら、列はそこで捨てる（その文字はふつうに読む）。
    if (!isFinal(data.charCodeAt(j))) return { token: { kind: "skip" }, length: j - start };
    return { token: { kind: "csi", params, final: data[j]! }, length: j - start + 1 };
  }
  if (next === "]") {
    // OSC: BEL か ST（ESC \）で終わる。
    for (let j = start + 2; j < data.length; j += 1) {
      if (data[j] === "\x07") return { token: { kind: "skip" }, length: j - start + 1 };
      if (data[j] === ESC) {
        if (j + 1 >= data.length) return "incomplete";
        const length = data[j + 1] === "\\" ? j - start + 2 : j - start;
        return { token: { kind: "skip" }, length };
      }
    }
    return "incomplete";
  }
  if (next === "P" || next === "X" || next === "^" || next === "_") {
    // DCS・SOS・PM・APC: ST（ESC \）で終わる。tmux のパススルー（`ESC P tmux; … ESC \`）は中の ESC を
    // 2 つ重ねるため、`ESC ESC` は中身として読み飛ばす。
    for (let j = start + 2; j < data.length; j += 1) {
      if (data[j] !== ESC) continue;
      const after = data[j + 1];
      if (after === undefined) return "incomplete";
      if (after === "\\") return { token: { kind: "skip" }, length: j - start + 2 };
      if (after === ESC) {
        j += 1;
        continue;
      }
      // 終わりの無いまま次の ESC が来たら、文字列はそこで捨てる。
      return { token: { kind: "skip" }, length: j - start };
    }
    return "incomplete";
  }
  if (code >= 0x20 && code <= 0x2f) {
    // nF（`ESC ( B` など）: 中間の文字のあとに終端が 1 つ。
    let j = start + 1;
    while (j < data.length && /[ -/]/.test(data[j]!)) j += 1;
    if (j >= data.length) return "incomplete";
    return { token: { kind: "esc", final: data[j]! }, length: j - start + 1 };
  }
  if (code >= 0x30 && code <= 0x7e) {
    return { token: { kind: "esc", final: next }, length: 2 };
  }
  // ESC のあとに制御文字が来たら、ESC だけを捨てる。
  return { token: { kind: "skip" }, length: 1 };
}

function isControl(code: number): boolean {
  return code < 0x20 || code === 0x7f;
}

/**
 * 出力を読む単位に分ける。塊の終わりで切れた列と、対になる前の上位サロゲートは `rest` に返し、次の
 * 塊とつなげて読む（`�` を出さないため）。
 */
export function tokenizeTerminal(data: string): { tokens: TerminalToken[]; rest: string } {
  const tokens: TerminalToken[] = [];
  let i = 0;
  while (i < data.length) {
    const code = data.charCodeAt(i);
    if (data[i] === ESC) {
      const step = scanEscape(data, i);
      if (step === "incomplete") {
        if (data.length - i <= MAX_PENDING_SEQUENCE) return { tokens, rest: data.slice(i) };
        tokens.push({ kind: "skip" });
        i += 1;
        continue;
      }
      tokens.push(step.token);
      i += step.length;
      continue;
    }
    if (isControl(code)) {
      tokens.push({ kind: "control", char: data[i]! });
      i += 1;
      continue;
    }
    let j = i;
    while (j < data.length && data[j] !== ESC && !isControl(data.charCodeAt(j))) j += 1;
    let end = j;
    const last = data.charCodeAt(end - 1);
    if (end === data.length && last >= 0xd800 && last <= 0xdbff) end -= 1;
    if (end > i) tokens.push({ kind: "text", text: data.slice(i, end) });
    if (end < j) return { tokens, rest: data.slice(end) };
    i = j;
  }
  return { tokens, rest: "" };
}

/** 端末の制御の列と、改行・タブ以外の制御文字を除く。`\r` は行の頭に戻るため改行として扱う。 */
export function stripTerminalControls(text: string): string {
  const { tokens, rest } = tokenizeTerminal(text);
  let out = "";
  for (const token of tokens) {
    if (token.kind === "text") out += token.text;
    else if (token.kind === "control" && /[\t\n\r]/.test(token.char)) out += token.char;
  }
  if (!rest.startsWith(ESC)) out += rest;
  return out.replace(/\r\n?/g, "\n");
}

/**
 * 出力から画面の行を組み立て直す、最小の端末の模型。TUI はカーソルを上へ戻して行を消し、描き直すため
 * （Ink の eraseLines など）、行の消去・カーソルの移動・画面の消去だけを扱う。OSC・DCS（tmux の
 * パススルーを含む）などの文字列の列は画面に残さない。文字の幅・折り返し・スクロール領域は扱わない。
 * 画面の見分けは、空でない最後の数行で行う。
 * _ASSUMPTION_: 足りなければ `@xterm/headless` などの部品を足す案を、依存の追加として利用者に諮る。
 */
export class ScreenTail {
  private grid: string[][] = [[]];
  private row = 0;
  private col = 0;
  private saved: { row: number; col: number } = { row: 0, col: 0 };
  private pending = "";

  constructor(
    private readonly lines = 12,
    private rows = 50,
    private readonly maxLines = 500,
  ) {}

  /** 端末の行数を替える（`SIGWINCH`）。カーソルの絶対位置（`ESC [ 行 ; 桁 H`）の基準になる。 */
  resize(rows: number): void {
    if (rows > 0) this.rows = rows;
  }

  push(chunk: string): void {
    const { tokens, rest } = tokenizeTerminal(this.pending + chunk);
    this.pending = rest;
    for (const token of tokens) {
      switch (token.kind) {
        case "csi":
          this.csi(token.params, token.final);
          break;
        case "esc":
          this.esc(token.final);
          break;
        case "control":
          this.control(token.char);
          break;
        case "text":
          this.print(token.text);
          break;
        default:
          break;
      }
    }
    if (this.grid.length > this.maxLines) {
      const drop = this.grid.length - this.maxLines;
      this.grid.splice(0, drop);
      this.row = Math.max(0, this.row - drop);
      this.saved.row = Math.max(0, this.saved.row - drop);
    }
  }

  private control(char: string): void {
    if (char === "\r") this.col = 0;
    else if (char === "\n") this.moveRow(1, true);
    else if (char === "\b") this.col = Math.max(0, this.col - 1);
    else if (char === "\t") this.col = (Math.floor(this.col / 8) + 1) * 8;
  }

  private esc(final: string): void {
    switch (final) {
      case "7":
        this.saved = { row: this.row, col: this.col };
        break;
      case "8":
        this.row = this.saved.row;
        this.col = this.saved.col;
        this.line();
        break;
      case "D":
        this.moveRow(1);
        break;
      case "E":
        this.moveRow(1, true);
        break;
      case "M":
        this.moveRow(-1);
        break;
      default:
        break;
    }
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

/** 前の塊から続く列の残りが、この時間（ミリ秒）より後に届いたら、人のキー入力を疑う。 */
const SPLIT_SEQUENCE_MS = 50;

/** 修飾なしの Enter の、kitty のキーの報告（`ESC [ 13 u`）。キーを離した報告（`:3`）は含めない。 */
const KITTY_PLAIN_ENTER = /^13(?:;1(?::[12])?)?$/;

/** 間をおいて届いた CSI の列のうち、端末の応答・キーの報告・貼り付けの印とみなす形。 */
const LATE_CSI = /^[?<>=]|^\d[\d:]*;|^\d+[u~]$/;

/** 間をおいて届いた文字列の列のうち、端末の応答とみなす中身の 1 文字目。 */
const LATE_STRING_HEAD: Readonly<Record<string, RegExp>> = {
  "]": /\d/,
  P: /[\d>!]/,
  _: /G/,
};

/**
 * 利用者の入力を数える。入力欄に打った文字の数を Enter で 0 に戻す。Backspace で 1 つ減らし、Ctrl+C・
 * Ctrl+U で 0 に戻す。bracketed paste で貼った文字は数える。矢印などのキーの列と、端末が自動で返す
 * 応答（OSC・DCS・APC などの文字列の列と CSI の列）は数えない。
 *
 * Esc キーや Alt+P の後に打った文字は、応答の始まりと同じ並びになることがある。読み違えて下書きの
 * ある入力欄に注入しないよう、列の途中の文字は仮に数えておき、列として終わったときだけ捨てる。終わら
 * ないまま制御文字や次の ESC が来たら、打った文字として確定する。
 */
export class InputTracker {
  private typed = 0;
  private lastInputAt: number | undefined;
  private state: "none" | "esc" | "csi" | "ss3" | "string" | "string-esc" = "none";
  /** 列の途中の文字のうち、人が打ったのなら数えるべき数。 */
  private held = 0;
  /** CSI の引数。 */
  private csi = "";
  /** 文字列の列の始まりの文字（`]`・`P`・`X`・`^`・`_`）と、中身の 1 文字目。 */
  private stringKind = "";
  private stringHead = "";
  /** 列の途中で間があいた（人のキー入力の疑いがある）。 */
  private late = false;
  private inPaste = false;
  private keys = 0;
  private submits = 0;

  push(data: string, now: number): void {
    if (
      this.state !== "none" &&
      this.lastInputAt !== undefined &&
      now - this.lastInputAt > SPLIT_SEQUENCE_MS
    ) {
      this.late = true;
    }
    this.lastInputAt = now;
    let chunkStart = true;
    for (const char of data) {
      if (!this.sequence(char, chunkStart)) this.key(char);
      chunkStart = false;
    }
  }

  /** ESC の列の文字として読めたら true。false の文字はふつうのキーとして読む。 */
  private sequence(char: string, chunkStart: boolean): boolean {
    const code = char.codePointAt(0)!;
    if (this.state === "string-esc") {
      if (char === "\\" && this.isReplyString()) {
        this.end(false);
        return true;
      }
      // 終わりの印でなければ、中身は打った文字。前の ESC は新しい列の始まりとして読み直す。
      const late = this.late && chunkStart;
      this.end(true);
      this.state = "esc";
      this.late = late;
    }
    if (char === ESC) {
      if (this.state === "string") {
        this.state = "string-esc";
        return true;
      }
      this.end(true);
      this.state = "esc";
      return true;
    }
    switch (this.state) {
      case "esc":
        return this.afterEscape(char, chunkStart);
      case "ss3": {
        const late = this.late;
        this.end(late);
        return !late;
      }
      case "csi": {
        if (code >= 0x20 && code <= 0x3f) {
          this.csi += char;
          this.held += 1;
          return true;
        }
        if (!isFinal(code)) {
          this.end(true);
          return false;
        }
        this.held += 1;
        const accepted = !this.late || LATE_CSI.test(this.csi + char);
        this.end(!accepted);
        if (accepted) this.csiKey(this.csi, char);
        return true;
      }
      case "string":
        if (char === "\x07" && this.stringKind === "]" && this.isReplyString()) {
          this.end(false);
          return true;
        }
        if (isControl(code)) {
          this.end(true);
          return false;
        }
        if (this.stringHead === "") this.stringHead = char;
        this.held += 1;
        return true;
      default:
        return false;
    }
  }

  private afterEscape(char: string, chunkStart: boolean): boolean {
    // ESC で塊が終わっていれば、Esc キーだけを押したか、列が ESC の直後で切れたかのどちらか。
    this.held = chunkStart ? 1 : 0;
    if (char === "[") {
      this.state = "csi";
      this.csi = "";
      return true;
    }
    if (/^[\]PX^_]$/.test(char)) {
      this.state = "string";
      this.stringKind = char;
      this.stringHead = "";
      return true;
    }
    if (char === "O" && !this.late) {
      this.state = "ss3";
      return true;
    }
    this.end(false);
    // 同じ塊で ESC に続く 1 文字は Alt つきのキー。塊が分かれていれば、ふつうのキーとして読む。
    return !chunkStart;
  }

  private isReplyString(): boolean {
    return !this.late || (LATE_STRING_HEAD[this.stringKind]?.test(this.stringHead) ?? false);
  }

  /** 列を終える。`typed` なら、仮に数えた文字を打った文字として確定する。 */
  private end(typed: boolean): void {
    if (typed) {
      this.typed += this.held;
      this.keys += this.held;
    }
    this.held = 0;
    this.late = false;
    this.state = "none";
  }

  private csiKey(params: string, final: string): void {
    if (final === "~" && params === "200") this.inPaste = true;
    else if (final === "~" && params === "201") this.inPaste = false;
    else if (final === "u" && !this.inPaste && KITTY_PLAIN_ENTER.test(params)) {
      this.keys += 1;
      this.enter();
    }
  }

  private enter(): void {
    if (this.typed > 0) this.submits += 1;
    this.typed = 0;
  }

  private key(char: string): void {
    this.keys += 1;
    if (this.inPaste) {
      if (char !== "\r" && char !== "\n") this.typed += 1;
      return;
    }
    if (char === "\r" || char === "\n") this.enter();
    else if (char === "\x7f" || char === "\b") this.typed = Math.max(0, this.typed - 1);
    else if (char === "\x03" || char === "\x15") this.typed = 0;
    else if (char.charCodeAt(0) >= 0x20) this.typed += 1;
  }

  /** 入力欄に残っている文字の数。列の途中の、まだ応答と決まらない文字も含める。 */
  typedCount(): number {
    return this.typed + this.held;
  }

  lastInput(): number | undefined {
    return this.lastInputAt;
  }

  /** 利用者が打ったキーの数。端末の自動の応答と、矢印などのキーの列は含めない。 */
  keyCount(): number {
    return this.keys;
  }

  /** 打った文字を Enter で送った回数。 */
  submitCount(): number {
    return this.submits;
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

/** 今の画面と、利用者の入力の数。 */
export type DetectorView = {
  screen: string;
  state: ScreenState;
  keys: number;
  submits: number;
  /** 入力欄に、打って送っていない文字がある。 */
  drafting?: boolean;
};

/** 3 つの条件をまとめて見分ける。出力と入力を流し込み、`check` で今が待ち受けかを返す。 */
export class IdleDetector {
  private readonly screen: ScreenTail;
  private readonly input = new InputTracker();
  private lastOutputAt: number | undefined;

  constructor(
    private readonly pattern: IdleScreenPattern,
    private readonly timings: IdleTimings = DEFAULT_IDLE_TIMINGS,
    rows?: number,
  ) {
    this.screen = new ScreenTail();
    if (rows !== undefined) this.screen.resize(rows);
  }

  resize(rows: number): void {
    this.screen.resize(rows);
  }

  output(data: string, now: number): void {
    this.lastOutputAt = now;
    this.screen.push(data);
  }

  inputData(data: string, now: number): void {
    this.input.push(data, now);
  }

  view(): DetectorView {
    const screen = this.screen.screen();
    return {
      screen,
      state: classifyScreen(this.pattern, screen),
      keys: this.input.keyCount(),
      submits: this.input.submitCount(),
      drafting: this.input.typedCount() > 0,
    };
  }

  /** 裏で shell や agent が動いている表示が画面にある。 */
  background(): boolean {
    const screen = this.screen.screen();
    return this.pattern.background?.some((re) => re.test(screen)) ?? false;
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
