// 変えた Markdown だけに lint を流す（PJR-50RQ）。範囲は統合の commit の hook（staged の *.md）と同じ
// 考え方で、作業ツリーの HEAD からの追加・変更・名前の変更と、未追跡の *.md を対象にする。
// `md` は markdownlint と、警告だけの active-content を、`fm` は frontmatter の検査を、このパッケージの
// bin 経由で流す。
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LINT_BIN = fileURLToPath(new URL("../bin/specdojo-docs-lint.js", import.meta.url));
const COMMANDS = {
  md: (files) => [LINT_BIN, "markdownlint", ...files],
  fm: (files) => [LINT_BIN, "remark", ...files, "--quiet", "--frail"],
};

function runGit(args) {
  return spawnSync("git", args, { encoding: "utf8" });
}

// パスは NUL 区切り（`-z`）で受け取る。改行区切りでは core.quotePath が既定の true のとき、
// ASCII でない名前が "\346..." の形に引用され、拡張子の判定から外れる（PJR-ZSH6）。
function gitPaths(args, git = runGit) {
  const result = git(args);
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${(result.stderr ?? "").trim()}`);
  }
  return result.stdout.split("\0").filter((path) => path.length > 0);
}

// PJR-TF6F: YAML の表示のページ（同じ階層の generated/<名前>.md）は .gitignore にあり差分に出ない。
// 変えた YAML のページが作業ツリーにあれば検査の対象に足す。ページは commit の対象にしない。
const YAML_SOURCE_RE = /^docs\/(?:ja|en)\/(?:.+\/)?[^/]+\.ya?ml$/;

export function yamlPagePath(yamlPath) {
  const slash = yamlPath.lastIndexOf("/");
  const name = yamlPath.slice(slash + 1).replace(/\.ya?ml$/, ".md");
  return `${yamlPath.slice(0, slash)}/generated/${name}`;
}

export function withYamlPages(files, pageExists = existsSync) {
  const pages = files
    .filter((file) => YAML_SOURCE_RE.test(file) && !file.includes("/generated/"))
    .map(yamlPagePath)
    .filter((page) => pageExists(page));
  return [...files, ...pages];
}

export function selectFiles(kind, files) {
  const unique = [...new Set(files)].sort();
  if (kind === "fm") return unique.filter((file) => /^docs\/.*\.(md|mdx)$/.test(file));
  return unique.filter((file) => file.endsWith(".md"));
}

export function runChangedCommand(args, { listChanged = listChangedFiles, run = runLint } = {}) {
  const kind = args[0];
  if (!Object.hasOwn(COMMANDS, kind ?? "")) {
    process.stderr.write("usage: specdojo-docs-lint changed <md|fm>\n");
    return 2;
  }
  const files = selectFiles(kind, withYamlPages(listChanged()));
  if (files.length === 0) {
    process.stdout.write(`lint:${kind}:changed: no changed files\n`);
    return 0;
  }
  const status = run(COMMANDS[kind](files));
  // 文書サイトが描画する docs/ だけを見る。警告なので、終了コードは markdownlint のものを保つ。
  const pages = kind === "md" ? files.filter((file) => file.startsWith("docs/")) : [];
  if (pages.length > 0) run([LINT_BIN, "active-content", ...pages]);
  return status;
}

// commit の無いリポジトリ（git init の直後）では HEAD を引けない。index にある全ファイルが
// HEAD からの追加にあたるため、`git ls-files` で代える（PJR-4FZY SPL-01）。
export function listChangedFiles(git = runGit) {
  const hasHead = git(["rev-parse", "--verify", "--quiet", "HEAD"]).status === 0;
  return [
    ...(hasHead
      ? gitPaths(["diff", "--name-only", "-z", "--diff-filter=ACMR", "HEAD"], git)
      : gitPaths(["ls-files", "-z", "--cached"], git)),
    ...gitPaths(["ls-files", "-z", "--others", "--exclude-standard"], git),
  ];
}

function runLint(argv) {
  return spawnSync(process.execPath, argv, { stdio: "inherit" }).status ?? 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runChangedCommand(process.argv.slice(2));
}
