// East Asian Wide / Fullwidth code point ranges. Characters in these ranges occupy two terminal
// columns, so they must count as 2 when aligning columns (e.g. Japanese task names in `exec status`).
const WIDE_CODE_POINT_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x1100, 0x115f], // Hangul Jamo
  [0x2329, 0x232a], // angle brackets
  [0x2e80, 0x303e], // CJK radicals, Kangxi, CJK symbols and punctuation
  [0x3041, 0x33ff], // Hiragana, Katakana, CJK symbols, enclosed CJK
  [0x3400, 0x4dbf], // CJK Unified Ideographs Extension A
  [0x4e00, 0x9fff], // CJK Unified Ideographs
  [0xa000, 0xa4cf], // Yi
  [0xac00, 0xd7a3], // Hangul Syllables
  [0xf900, 0xfaff], // CJK Compatibility Ideographs
  [0xfe10, 0xfe19], // Vertical forms
  [0xfe30, 0xfe6f], // CJK Compatibility Forms, Small Form Variants
  [0xff00, 0xff60], // Fullwidth Forms
  [0xffe0, 0xffe6], // Fullwidth signs
  [0x1f300, 0x1faff], // Emoji and pictographs
  [0x20000, 0x3fffd], // CJK Unified Ideographs Extension B and beyond
];

function isWideCodePoint(cp: number): boolean {
  return WIDE_CODE_POINT_RANGES.some(([start, end]) => cp >= start && cp <= end);
}

// Returns the terminal display width of a string, counting East Asian Wide / Fullwidth characters
// as 2 columns and everything else as 1. Iterates by code point so surrogate pairs count once.
export function displayWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    width += isWideCodePoint(ch.codePointAt(0) ?? 0) ? 2 : 1;
  }
  return width;
}

// Pads a string on the right with spaces until it reaches the given display width. Uses
// displayWidth so full-width characters are accounted for; returns the string unchanged if it is
// already at least that wide.
export function padEndDisplay(text: string, width: number): string {
  const pad = width - displayWidth(text);
  return pad > 0 ? text + " ".repeat(pad) : text;
}

const FIXED_LOCALE_ORDER = new Intl.Collator("en");

/**
 * Sort order for generated files. `localeCompare` without a locale follows the language of the
 * environment, so the same input could give a different file in CI. Names of ASCII characters keep
 * the order they had with `localeCompare`; strings that collate as equal are ordered by code unit.
 */
export function compareInFixedLocale(left: string, right: string): number {
  if (left === right) return 0;
  return FIXED_LOCALE_ORDER.compare(left, right) || (left < right ? -1 : 1);
}

/** First line of an error message:a YAML error continues with a source excerpt over many lines. */
export function errorSummary(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.trim().split(/\r?\n/u)[0] ?? "";
}

export function expandTemplate(template: string, values: Record<string, string>): string {
  // 1 回の走査で置き換える。順に置き換えると、登録簿の自由記述などの値に含まれるプレースホルダと
  // 同じ文字列まで展開され、別の章の中身がそこへ入る（PJR-1085）。
  const placeholders = Object.keys(values).sort((a, b) => b.length - a.length);
  const result =
    placeholders.length === 0
      ? template
      : template.replace(
          new RegExp(placeholders.map(escapeRegExp).join("|"), "g"),
          (placeholder) => values[placeholder]!,
        );
  // 置換値が改行で始まる場合（depends_on の入れ子リストなど）、template 側の
  // `: _PLACEHOLDER_` の空白が行末に残る。生成 plan は prettier の整形対象外
  // （.prettierignore）で checkpoint commit 時に markdownlint の MD009 が直接効くため、
  // ここで行末の空白を取り除く。
  // 置換値が空のとき（夜間の承認の印がない register 個票の _AUTOPILOT_CONSTRAINTS_、
  // agent の Job の _JOB_EXECUTION_、保守系の _PROJECT_CONTEXT_ など）、前後の空行が重なって
  // MD012 で checkpoint commit が止まるため、2 行以上続く空行を 1 行にまとめる（PJR-283N）。
  return result.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n");
}

// 登録簿の自由記述（title / description 列など）を Markdown 本文へ埋め込む際の安全化。
// `register_date_timezone` のようなアンダースコア入り識別子や `_TODO_` / `_ASSUMPTION_` が、
// 強調記号（`_..._` / `*...*`）として誤解釈され、生成 plan が markdownlint の MD049
// （強調スタイル不統一）で失敗する事故を防ぐ。
//
// バックスラッシュエスケープ（`\_`）は使わない。生成パイプライン末尾の prettier が「不要」と
// 判定した抑制を正規化で除去してしまい、生のアンダースコアへ戻るためである。代わりに `_` や `*`
// を含む ASCII トークンをバッククォートの code span で包み、prettier を通しても安定させる。
// code span 内は強調解釈されないため MD049 を確実に回避できる。既存の code span は著者が意図した
// 記法として温存する。日本語などマルチバイト文字は ASCII トークン境界となり巻き込まない。
const MARKDOWN_CODE_SPAN = /(`+)[\s\S]*?\1/g;
// バックティック（0x60）を除く印字可能 ASCII の連続。空白とマルチバイト文字で区切られる。
const ASCII_RUN = /[\x21-\x5f\x61-\x7e]+/g;

function replaceOutsideMarkdownCodeSpans(
  text: string,
  replace: (segment: string) => string,
): string {
  let result = "";
  let lastIndex = 0;
  for (const match of text.matchAll(MARKDOWN_CODE_SPAN)) {
    const start = match.index ?? 0;
    result += replace(text.slice(lastIndex, start));
    result += match[0];
    lastIndex = start + match[0].length;
  }
  result += replace(text.slice(lastIndex));
  return result;
}

// Markdown コードスパン外にある山括弧トークンをインラインコード化する。
// 山括弧に連結する英数字・ハイフン・アンダースコア・ドットは、記述規約どおり同じ範囲で囲む。
// ドットを含めるのは `dct-<domain>.yaml` のような拡張子付きの参照を分断しないためだが、
// 文末の句点を巻き込まないよう、末尾のドットはコードスパンの外へ戻す。
export function inlineCodeAnglePlaceholders(text: string): string {
  // HTTP(S) autolink は Markdown として既に安全な山括弧記法なので、プレースホルダとして
  // code span 化しない。register の表セルで bare URL を囲んだ後も autolink を保持する。
  return wrapAngleTokens(text, /[A-Za-z0-9._-]*(?:<(?!https?:\/\/)[^<>\r\n]+>[A-Za-z0-9._-]*)+/g);
}

// frontmatter の文字列値へ書き写す executor 由来の文（condense の記録・block 理由など）向け。
// lint-fm は frontmatter のコードスパン外の山括弧を autolink や実在 HTML 名も含めて拒否する
// ため（PJR-V141）、本文用と異なり `<https://...>` も code span 化する。
export function inlineCodeFrontmatterAnglePlaceholders(text: string): string {
  return wrapAngleTokens(text, /[A-Za-z0-9._-]*(?:<[^<>\r\n]+>[A-Za-z0-9._-]*)+/g);
}

function wrapAngleTokens(text: string, placeholder: RegExp): string {
  const wrapToken = (token: string): string => {
    const trailing = token.match(/\.+$/)?.[0] ?? "";
    const body = trailing ? token.slice(0, -trailing.length) : token;
    return `\`${body}\`${trailing}`;
  };
  return replaceOutsideMarkdownCodeSpans(text, (segment) =>
    segment.replace(placeholder, wrapToken),
  );
}

// HTTP(S) の autolink。URL 内の `_` や `*` は URL の一部なので code span にしない。
const HTTP_AUTOLINK = /<https?:\/\/[^<>\s]+>/g;

export function escapeMarkdownInline(text: string): string {
  return replaceOutsideMarkdownCodeSpans(inlineCodeAnglePlaceholders(text), (segment) =>
    replaceOutside(segment, HTTP_AUTOLINK, codeSpanRiskyTokens),
  );
}

function replaceOutside(
  text: string,
  protectedSpan: RegExp,
  replace: (segment: string) => string,
): string {
  let result = "";
  let lastIndex = 0;
  for (const match of text.matchAll(protectedSpan)) {
    const start = match.index ?? 0;
    result += replace(text.slice(lastIndex, start));
    result += match[0];
    lastIndex = start + match[0].length;
  }
  return result + replace(text.slice(lastIndex));
}

// URL の囲みを適用しない Markdown の範囲。コードスパン、山括弧、リンク（shortcut / reference
// link を含む）は著者がすでに選んだ記法として保持する。
const MARKDOWN_URL_PROTECTED_SPAN =
  /(`+)[\s\S]*?\1|<[^<>\r\n]*>|!?\[[^\]\r\n]*\](?:\([^\r\n)]*\)|\[[^\]\r\n]*\])?/g;

// 全角の閉じ括弧・句読点と半角の閉じ括弧は URL の直後に続く本文として扱う。
// ASCII の句読点は query に使えるため一度 URL 候補へ含め、末尾にあるものだけ戻す。
// i18n-exempt: 文章の中の URL の終わりを見分ける記号。読み取りだけに使い、出力しない。
export const BARE_HTTP_URL = /https?:\/\/[^\s<>"'`）］｝〉》」』】〕〗〙〛。、，！？；：…)\]}]+/g;
const TRAILING_ASCII_URL_PUNCTUATION = /[.,;:!?]+$/;

// 素の HTTP(S) URL を autolink（`<https://...>`）にする。markdownlint の MD034（no-bare-urls）に
// 合わせるため。コードスパン・山括弧・Markdown link の中は変えず、複数回呼んでも結果は変わらない。
export function encloseBareHttpUrls(text: string): string {
  return replaceOutside(text, MARKDOWN_URL_PROTECTED_SPAN, (segment) =>
    segment.replace(BARE_HTTP_URL, (candidate) => {
      const trailing = candidate.match(TRAILING_ASCII_URL_PUNCTUATION)?.[0] ?? "";
      const url = trailing ? candidate.slice(0, -trailing.length) : candidate;
      return url ? `<${url}>${trailing}` : candidate;
    }),
  );
}

// コードスパンの内側の前後の空白を除く（markdownlint の MD038 no-space-in-code）。
// 空白だけのコードスパンは中身が無くなるため変えない。
export function trimCodeSpanPadding(text: string): string {
  return text.replace(
    /(`+)([^`\n]+)\1(?!`)/g,
    (_match, fence: string, body: string) => `${fence}${body.trim() || body}${fence}`,
  );
}

// 登録簿の表セルへ書くために toCell がエスケープした `\*` `\_` `\|` を元の文字へ戻す。
// ログなど Markdown ではない出力に項目のタイトルを出すときに使う。
export function unescapeMarkdownCell(text: string): string {
  return text.replace(/\\([*_|])/g, "$1");
}

function codeSpanRiskyTokens(segment: string): string {
  return segment.replace(ASCII_RUN, (run) => (/[_*]/.test(run) ? `\`${run}\`` : run));
}

// 端末の制御コードの連なり。ECMA-48 の形に沿って、文字列を伴うもの（OSC・DCS など。終端まで）、
// CSI（パラメーター・中間・終端の文字）、2〜3 文字の ESC の順に読む。形を途中までしか読まないと、
// 残った文字が後ろの語に付き、伏せ字の規則の語の境目が崩れる。
// 最後の文字クラスは、タブ(0x09)・改行(0x0A)・復帰(0x0D) を除く C0/C1 制御文字。改行類は
// 呼び出し側で 1 行化などの整形を行うため、ここでは残す。
const TERMINAL_CONTROL_RUN =
  /(?:(?:\u001b[\]PX^_]|[\u0090\u0098\u009d-\u009f])[^\u0007\u001b\u009c\r\n]*(?:\u0007|\u001b\\|\u009c)|(?:\u001b\[|\u009b)[0-?]*[ -/]*[@-~]?|\u001b(?:[ -/]+[0-~]|[6-9=>DEHMNOPVWXZ\\\]^_clmno|}~])|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f])+/gu;

// subprocess の生出力をユーザー向け文字列（Markdown の表セル・result の理由欄など）へ
// 埋め込む前に、ANSI エスケープシーケンスとその他のターミナル制御文字を除去する。
// これを怠ると色付き出力を返すコマンド（lefthook 等）の失敗理由が制御コードごと
// 書き込まれ、表示や Markdown 構造が壊れる。
export function stripTerminalControlSequences(text: string): string {
  return text.replace(TERMINAL_CONTROL_RUN, "");
}

/**
 * Kept in sync with tools/check-evidence-secrets.mjs and the distributed
 * templates/lefthook/tools/specdojo-evidence-scan.mjs by parity tests.
 */
export const SENSITIVE_TEXT_RULES: ReadonlyArray<{
  kind: string;
  pattern: RegExp;
  replacement: string;
}> = [
  {
    kind: "private-key",
    pattern: /-----BEGIN ((?:[A-Z0-9]+ )*PRIVATE KEY)-----[\s\S]*?-----END \1-----/gu,
    replacement: "[REDACTED]",
  },
  {
    kind: "url-credentials",
    pattern: /(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@<>"'`?#]+@/giu,
    replacement: "$1[REDACTED]@",
  },
  {
    kind: "bearer-token",
    pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]+/giu,
    replacement: "Bearer [REDACTED]",
  },
  {
    kind: "aws-access-key",
    pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/gu,
    replacement: "[REDACTED]",
  },
  {
    kind: "google-api-key",
    pattern: /\bAIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/gu,
    replacement: "[REDACTED]",
  },
  {
    kind: "slack-token",
    pattern: /\bxox[a-z]-[A-Za-z0-9-]{8,}(?![A-Za-z0-9-])/gu,
    replacement: "[REDACTED]",
  },
  {
    kind: "github-fine-grained-token",
    pattern: /\bgithub_pat_[A-Za-z0-9_]{8,}\b/gu,
    replacement: "[REDACTED]",
  },
  {
    kind: "anthropic-api-key",
    pattern: /\bsk-ant-[A-Za-z0-9_-]{8,}(?![A-Za-z0-9_-])/gu,
    replacement: "[REDACTED]",
  },
  {
    kind: "api-token",
    pattern: /\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{8,}|gh[oprsu]_[A-Za-z0-9_]{8,})(?![A-Za-z0-9_-])/gu,
    replacement: "[REDACTED]",
  },
  {
    kind: "jwt",
    pattern: /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?![A-Za-z0-9_-])/gu,
    replacement: "[REDACTED]",
  },
  {
    kind: "quoted-credential",
    // Prefixed names (DB_PASSWORD, client_secret) count; `_auth` does not, as in `require_auth: true`.
    // References and placeholders such as ${NAME}, <value>, ... and *** are not credentials.
    pattern:
      /((?:\bauth(?:orization)?|(?<![A-Za-z0-9])(?:api[_-]?key|access[_-]?token|password|passwd|secret(?:[_-]?(?:access[_-]?)?key)?))\b["']?\s*[:=]\s*)(["'])(?!(?:\$\{\{[^{}"'\r\n]*\}\}|\$\{\w+\}|<[^<>\r\n]*>|\.{3}|\*+)\2)(?:\\[\s\S]|(?!\2)[^\\\r\n])+\2/giu,
    replacement: "$1$2[REDACTED]$2",
  },
  {
    kind: "credential-assignment",
    pattern:
      /((?:\bauth(?:orization)?|(?<![A-Za-z0-9])(?:api[_-]?key|access[_-]?token|password|passwd|secret(?:[_-]?(?:access[_-]?)?key)?))\b["']?\s*[:=]\s*)(?!(?:\$\{\{[^{}"'\r\n]*\}\}|\$\{\w+\}|<[^<>\r\n]*>|\.{3}|\*+)(?:[\s,;}"'`\\]|$))(?:Bearer\s+)?[^\s,;}"'`\\]+/giu,
    replacement: "$1[REDACTED]",
  },
  {
    kind: "token-assignment",
    // `token` is also an ordinary word, so the value needs 8 characters and must not be a call, an
    // environment reference or a URL. Lock tokens in SpecDojo's own records are not credentials:
    // `lock_token` (exec events) and a 12-digit hex "token" (routine leases). `access_token` belongs
    // to the rules above.
    pattern:
      /((?<![A-Za-z0-9])(?<!(?<![A-Za-z0-9])lock[_-])(?<!access[_-])(?:auth[_-]?)?token\b["']?[ \t]*[:=][ \t]*["']?)(?!(?<="token": ")[0-9a-f]{12}"|undefined\b|process\.env\b|https?:)[A-Za-z0-9_+/][^\s,;}"'`\\(]{7,}(?![^\s,;}"'`\\])/giu,
    replacement: "$1[REDACTED]",
  },
];

const REDACTED = "[REDACTED]";

// 制御コードを文字で書いた表記（JSON の文字列に入った出力など）。
const WRITTEN_CSI_RUN = /(?:\\+(?:(?:u001b|x1b|e|033)\[|u009b|x9b)[0-?]*[ -/]*[@-~])+/giu;
const TOKEN_START =
  /(?:gh[oprsu]_|github_pat_|sk-[A-Za-z0-9]|xox[a-z]-|AKIA|ASIA|AIza|eyJ|Bearer\s)/uy;

// 制御コードを除くと前の語と値がつながる場合だけ、語の境目が残るように空白を置く。
function removeControlsForRedaction(text: string, controls: RegExp): string {
  return text.replace(controls, (run: string, offset: number) => {
    if (offset === 0 || !/\w/u.test(text[offset - 1]!)) return "";
    TOKEN_START.lastIndex = offset + run.length;
    return TOKEN_START.test(text) ? " " : "";
  });
}

// 途中で切れて END の行が無い秘密鍵。どこまでが鍵か決められないため、出力の終わりか、runner が
// 中ほどを省いた印までを伏せる。目印の文字列に触れただけの文（直後が引用符など）は変えない。
const UNTERMINATED_PRIVATE_KEY =
  /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----(?=[ \t|│┃║]*(?:$|[\r\n]|\\+[rn]|[A-Za-z0-9+/]{16}))[\s\S]*?(?=\n… \d+ bytes omitted …\n|$)/gu;
const PRIVATE_KEY_END = /-----END (?:[A-Z0-9]+ )*PRIVATE KEY-----/gu;

// 先頭側が切れて BEGIN の行が無い秘密鍵。END の行から、base64 だけの行が続く間をさかのぼって伏せる。
function redactHeadlessPrivateKeys(text: string): string {
  let result = "";
  let last = 0;
  for (const end of text.matchAll(PRIVATE_KEY_END)) {
    // 偶数番目が行、奇数番目が改行（文字で書かれた \n を含む）。
    const parts = text.slice(last, end.index).split(/(\r?\n|(?:\\+r)?\\+n)/u);
    let index = parts.length - 1;
    let found = false;
    let keptParts = 0;
    while (index >= 0 && /^[ \t]*[A-Za-z0-9+/=]*[ \t]*$/u.test(parts[index]!)) {
      found ||= /[A-Za-z0-9+/]{16}/u.test(parts[index]!);
      index -= 2;
    }
    if (index >= 0) {
      keptParts = index + 2;
      const partial = parts[index]!.search(/(?<![A-Za-z0-9+/=])[A-Za-z0-9+/=]{16,}$/u);
      if (partial >= 0) {
        found = true;
        parts[index] = parts[index]!.slice(0, partial);
        keptParts = index + 1;
      }
    }
    const next = end.index + end[0].length;
    result += found ? parts.slice(0, keptParts).join("") + REDACTED : text.slice(last, next);
    last = next;
  }
  return result + text.slice(last);
}

function redactVisibleText(value: string): string {
  const redacted = SENSITIVE_TEXT_RULES.reduce(
    (text, { pattern, replacement }) => text.replace(pattern, replacement),
    value,
  );
  return redactHeadlessPrivateKeys(redacted.replace(UNTERMINATED_PRIVATE_KEY, REDACTED));
}

/**
 * Redacts known credential forms before subprocess output is persisted. This is the only entry to
 * the rules: it removes terminal control sequences first, because they can keep a value from
 * matching, so callers do not have to remember the order. The returned text has no control
 * sequences. Redact before truncating or selecting lines.
 */
export function redactSensitiveText(value: string): string {
  const visible = removeControlsForRedaction(value, TERMINAL_CONTROL_RUN);
  // 文字で書かれた制御コードは、ソースの引用などでもありうるため、伏せる値があるときだけ除く。
  const unescaped = removeControlsForRedaction(visible, WRITTEN_CSI_RUN);
  if (unescaped !== visible) {
    const redacted = redactVisibleText(unescaped);
    if (redacted !== unescaped) return redacted;
  }
  return redactVisibleText(visible);
}

// 正規表現のメタ文字をエスケープし、外から入る値をリテラルとして埋め込めるようにする。
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Markdown 表のセルへ入れる文字列をエスケープする。先に `\` を `\\` にしてから `|` を `\|` にする。
export function escapeMarkdownTableCell(cell: string): string {
  return cell.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
}

// reporter などの agent は JSON 文字列の中でバッククォートを `\`` と二重にエスケープして返すことがある。
// Markdown では `\`` は code span にならず、対になるバッククォートとの間が MD038 に当たって統合の前の
// 検査が止まる。バッククォートがすべてバックスラッシュ付きのときだけ、全体が一律にエスケープされた
// ものとして戻す。エスケープなしのバッククォートが混ざる文は、code span 内の意図した `\` を
// 壊さないよう変えない。
export function unescapeBackticksWhenUniform(text: string): string {
  if (!text.includes("\\`")) return text;
  const hasBareBacktick = /(?<!\\)`/.test(text);
  return hasBareBacktick ? text : text.replace(/\\`/g, "`");
}
