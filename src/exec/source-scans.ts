import path from "node:path";

// PJR-XBPW: src/ などをファイルとして走査して規則を確かめるテストを、コードから見分ける。
// 走査した先は import に現れないため、「ディレクトリを列挙すること」と「実リポジトリを起点にすること」の
// 両方が読み取れるテストを走査とみなす。印の付け忘れで見逃さないよう、テストの側の宣言には頼らない。
// 範囲を絞りきれないときは広い側に倒す（選びすぎは時間だけの損で、見逃しは違反が統合先に入る）。

/** Directories (repository-relative) a test enumerates. `""` is the whole repository. */
export type ScannedDirectories = readonly string[];

/** A module outside `tests/` that a test-side file imports or launches. */
export type ScanModule = { file: string; text: string };

export type SourceScanInput = {
  /** Repository-relative path and text of a test file or a helper it imports from `tests/`. */
  file: string;
  text: string;
  /** Modules outside `tests/` this file refers to directly. */
  modules: readonly ScanModule[];
  /** Whether the test, or a helper it imports, creates a temporary directory. */
  usesTemporaryDirectory: boolean;
  isDirectory: (directory: string) => boolean;
};

const ENUMERATION =
  /\b(?:readdir|readdirSync|opendir|opendirSync|glob|globSync|globFiles|globFilesSync|globby|fastGlob)\s*\(|["'`\s]ls-files\b/;
const ENUMERATION_CALL =
  /\b(?:readdir|readdirSync|opendir|opendirSync|glob|globSync|globFiles|globFilesSync|globby|fastGlob)\s*\(/g;
const TEMPORARY_DIRECTORY = /\b(?:mkdtemp|mkdtempSync|tmpdir)\s*\(/;

// 実リポジトリの場所を返す式。`repositoryRoot()` のような名前の関数も含める。
const ROOT_CALL =
  /\bprocess\.cwd\(\)|\b(?=\w*(?:repo|repository|package|project|source|specdojo)\w*root)\w+\(\)/i;
const ROOT_BINDING =
  /\b([A-Za-z_$][\w$]*)\s*(?::\s*[\w| ]+)?=(?![=>])\s*((?:(?:path\.)?(?:posix\.)?(?:join|resolve|dirname|normalize)\(|fileURLToPath\(|realpathSync\(|new URL\(|process\.cwd\(\)|import\.meta\.|[A-Za-z_$][\w$]*[;,.)\n]|\w*[rR]oot\w*\(\))[^;]*)/g;
const IMPORT_META = /\bimport\.meta\.(?:url|dirname|filename)\b/g;
const PATH_LITERAL = /["'`](\.?[\w@-][\w.@-]*(?:\/[\w.@-]+)*)(.)/g;

/** Whether the text calls an API that lists the files of a directory. */
export function enumeratesDirectories(text: string): boolean {
  return ENUMERATION.test(text);
}

/** Whether the text creates a temporary directory. */
export function usesTemporaryDirectory(text: string): boolean {
  return TEMPORARY_DIRECTORY.test(text);
}

function withoutLineComments(text: string): string {
  return text.replace(/(^|\s)\/\/[^\n]*/g, "$1");
}

// 識別子そのものに一致する。`fixture.root` のような別の値のプロパティは除き、`...root` は含める。
const IDENTIFIER_START = "(?<![\\w$]|(?<!\\.\\.)\\.)";

function word(name: string): RegExp {
  return new RegExp(`${IDENTIFIER_START}${name.replace(/\$/g, "\\$&")}(?![\\w$])`);
}

/** Text between the parenthesis at `open` and its match (or 600 characters when unbalanced). */
function argumentsAt(text: string, open: number): string {
  let depth = 0;
  const limit = Math.min(text.length, open + 600);
  for (let index = open; index < limit; index++) {
    if (text[index] === "(") depth++;
    else if (text[index] === ")" && --depth === 0) return text.slice(open + 1, index);
  }
  return text.slice(open + 1, limit);
}

/** Existing directories named by the path literals of the text (`docs/en/**` names `docs/en`). */
function literalDirectories(text: string, isDirectory: (directory: string) => boolean): string[] {
  const directories = new Set<string>();
  for (const match of text.matchAll(PATH_LITERAL)) {
    const [, literal, next] = match;
    const closed = /["'`/]/.test(next);
    const candidate = closed ? literal : literal.slice(0, Math.max(0, literal.lastIndexOf("/")));
    // `"src move"` のような文の先頭の語は、パスとして扱わない。
    if (candidate && !(next === " ") && isDirectory(candidate)) directories.add(candidate);
  }
  return [...directories];
}

/** Directories reached from `import.meta` (`join(import.meta.dirname, "../..")`). */
function importMetaDirectories(
  file: string,
  text: string,
  isDirectory: (directory: string) => boolean,
): string[] {
  const directories = new Set<string>();
  for (const match of text.matchAll(IMPORT_META)) {
    const before = /new URL\(\s*(["'`])((?:(?!\1)[^\n])*)\1\s*,\s*$/.exec(
      text.slice(Math.max(0, match.index - 200), match.index),
    );
    const after = /^[\s)]*((?:,\s*(["'`])(?:(?!\2)[^\n])*\2\s*)+)/.exec(
      text.slice(match.index + match[0].length),
    );
    const segments = before
      ? [before[2]]
      : after
        ? [...after[1].matchAll(/(["'`])((?:(?!\1)[^\n])*)\1/g)].map((segment) => segment[2])
        : [];
    if (segments.length === 0) continue;
    const joined = segments.join("/");
    const fixed = joined.includes("${")
      ? joined.slice(0, joined.lastIndexOf("/", joined.indexOf("${")) + 1)
      : joined;
    const resolved = path.posix.join(path.posix.dirname(file), fixed).replace(/\/$/, "");
    if (resolved.startsWith("..")) continue;
    const directory = resolved === "." ? "" : resolved;
    if (directory === "" || isDirectory(directory)) directories.add(directory);
  }
  return [...directories];
}

type RootAnchors = {
  /** Names bound to a path under the real repository. */
  names: string[];
  /** Names bound to the repository root itself. */
  rootNames: string[];
  /** Whether the root is used for anything but restoring the working directory. */
  used: boolean;
  directories: string[];
};

function rootAnchors(
  file: string,
  text: string,
  isDirectory: (directory: string) => boolean,
): RootAnchors {
  const names: string[] = [];
  const rootNames: string[] = [];
  let rest = text;
  for (const [binding, name, value] of text.matchAll(ROOT_BINDING)) {
    const parent = names.find((known) => word(known).test(value));
    const metaDirectories = importMetaDirectories(file, value, isDirectory);
    if (!ROOT_CALL.test(value) && metaDirectories.length === 0 && !parent) continue;
    if (!names.includes(name)) names.push(name);
    if (
      /^(?:(?:path\.)?resolve\(|realpathSync\()?process\.cwd\(\)\)?\s*$/.test(value) ||
      metaDirectories.includes("")
    ) {
      rootNames.push(name);
    }
    // 起点を変数へ置くだけでは使ったことにしない。`join(process.cwd(), "src")` は使ったとみなす。
    if (/^\s*process\.cwd\(\)\s*$/.test(value) || metaDirectories.length > 0) {
      rest = rest.replace(binding, "");
    }
  }
  rest = rest
    .replace(/\bprocess\.chdir\([^()]*\)/g, "")
    .replace(/\blet\s+[\w$]+\s*(?::[^;=]+)?;/g, "");
  const directories = importMetaDirectories(file, text, isDirectory);
  return {
    names,
    rootNames,
    used:
      ROOT_CALL.test(rest) ||
      importMetaDirectories(file, rest, isDirectory).length > 0 ||
      names.some((name) => word(name).test(rest)),
    directories: directories.filter((directory) => directory !== ""),
  };
}

/** Sorted directories without those inside another one. */
export function minimalDirectories(directories: readonly string[]): string[] {
  const unique = [...new Set(directories)].sort();
  if (unique.includes("")) return [""];
  return unique.filter((directory) => !unique.some((other) => directory.startsWith(`${other}/`)));
}

/** Directories scanned by exported functions of `modules` the file calls on the real repository. */
function moduleScans(input: SourceScanInput, text: string, anchors: RootAnchors): string[] {
  return input.modules.flatMap((module) => {
    if (!enumeratesDirectories(module.text)) return [];
    const moduleText = withoutLineComments(module.text);
    // 引数なしの呼び出しは、モジュールが自分の場所から決めた既定の起点を走査しうる。
    const ownRoot = moduleText.search(IMPORT_META) >= 0;
    const functions = [...moduleText.matchAll(/\bexport\s+(?:async\s+)?function\s+([\w$]+)/g)];
    const scans = functions.some(([, name]) =>
      [...text.matchAll(new RegExp(`${word(name).source}\\(`, "g"))].some((call) => {
        const args = argumentsAt(text, call.index + call[0].length - 1);
        if (args.trim() === "") return ownRoot;
        return ROOT_CALL.test(args) || anchors.names.some((name) => word(name).test(args));
      }),
    );
    if (!scans) return [];
    const directories = [moduleText, text].flatMap((source) =>
      literalDirectories(source, input.isDirectory),
    );
    return directories.length > 0 ? directories : [""];
  });
}

/**
 * Repository directories a test-side file enumerates, judged from its text. Empty when it only
 * enumerates temporary directories or enumerates nothing.
 */
export function scannedDirectories(input: SourceScanInput): ScannedDirectories {
  const text = withoutLineComments(input.text);
  const anchors = rootAnchors(input.file, text, input.isDirectory);
  const scans = moduleScans(input, text, anchors);
  if (!enumeratesDirectories(text)) return minimalDirectories(scans);

  const calls = [...text.matchAll(ENUMERATION_CALL)].map((call) =>
    argumentsAt(text, call.index + call[0].length - 1),
  );
  const isWholeRoot = (args: string): boolean => {
    const first = args.split(",")[0].trim();
    return first === "process.cwd()" || anchors.rootNames.includes(first);
  };
  if (calls.some(isWholeRoot)) return [""];

  // 列挙の引数に直接書いたパス。`cwd` を渡す呼び出しは、その場所からの相対なので数えない。
  const direct = calls
    .filter((args) => !/\bcwd\b/.test(args))
    .flatMap((args) => {
      const first = args.trimStart();
      return /^\[?\s*["'`]/.test(first) ? literalDirectories(first, input.isDirectory) : [];
    });
  scans.push(...direct);

  if (anchors.used || !input.usesTemporaryDirectory) {
    const named = [...anchors.directories, ...literalDirectories(text, input.isDirectory)];
    // 起点だけが分かり範囲が読み取れないテストは、リポジトリの全体を走査するものとして扱う。
    if (named.length > 0) scans.push(...named);
    else if (anchors.used) scans.push("");
  }
  return minimalDirectories(scans);
}

/** Whether a repository-relative file is inside one of the scanned directories. */
export function isScanned(file: string, directories: ScannedDirectories): boolean {
  return directories.some((directory) => directory === "" || file.startsWith(`${directory}/`));
}
