import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { agentDiffPathRefusal, agentGitRefusal } from "../../../src/git/git.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

// 作業ツリーの外のファイルを手元の Git に多くの書き方で渡し、中身を変えると出力が変わった（中身を
// 読んだ）ものを、agent の判定がすべて拒むことを確かめる。どの書き方が効くかは Git の版で変わるため、
// 判定と照らすだけにする。
let base = "";
let root = "";
let outside = "";
const env = { ...gitEnvironment(), LC_ALL: "C" };

beforeAll(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "specdojo-agent-file-")));
  root = join(base, "repo");
  outside = join(base, "outside");
  mkdirSync(join(root, "sub"), { recursive: true });
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, env, stdio: "ignore" });
  git("init", "-q");
  for (const content of ["1", "2"]) {
    for (const name of ["a.txt", "b.txt"]) {
      writeFileSync(join(root, name), `${name} ${content}\n`);
      writeFileSync(join(root, "sub", name), `${name} ${content}\n`);
    }
    git("add", ".");
    git("commit", "-q", "-m", content);
  }
  for (const name of ["a.txt", "b.txt"]) {
    writeFileSync(join(root, name), `${name} changed\n`);
    mkdirSync(join(root, `new-${name}`));
    writeFileSync(join(root, `new-${name}`, name), "new\n");
  }
  symlinkSync(outside, join(root, "link"));
});

afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

function outputWith(content: string, args: readonly string[]): string {
  writeFileSync(outside, content);
  const result = spawnSync("git", args, { cwd: root, env, encoding: "utf8", stdio: "pipe" });
  // blame は未 commit の行に今の時刻を出す。2 回の実行が秒をまたいでも、中身の違いと取り違えない。
  const stdout = result.stdout.replace(/\d{4}-\d\d-\d\d \d\d:\d\d:\d\d [+-]\d{4}/gu, "<time>");
  return `${result.status}\n${stdout}\n${result.stderr}`;
}

function refusal(args: readonly string[]): string | undefined {
  return agentGitRefusal(args) ?? agentDiffPathRefusal(args, root);
}

it("refuses every form with which Git reads a file outside", { timeout: 300_000 }, () => {
  const operands: [command: string, before: string[], after: string[]][] = [
    ["log", [], ["-p"]],
    ["show", [], ["HEAD"]],
    ["diff", [], ["HEAD~1"]],
    ["diff-files", ["-p"], []],
    ["diff-index", ["-p"], ["HEAD~1"]],
    ["diff-tree", ["-p"], ["HEAD"]],
    ["range-diff", [], ["HEAD~1..HEAD", "HEAD~1..HEAD"]],
    ["shortlog", [], ["HEAD"]],
    ["rev-list", [], ["HEAD"]],
    ["blame", [], ["a.txt"]],
    ["annotate", [], ["a.txt"]],
    ["grep", [], []],
    ["ls-files", ["-o"], []],
  ];
  const longs = [
    "--contents",
    "--ignore-revs-file",
    "--file",
    "--exclude-from",
    "--exclude-per-directory",
  ];
  const abbreviations = longs.flatMap((option) =>
    [...option].map((_, index) => option.slice(0, index + 1)).slice(3),
  );
  const shorts = ["-O", "-S", "-f", "-X"].flatMap((option) =>
    ["", "a", "n", "w", "5"].map((flag) => `-${flag}${option.slice(1)}`),
  );
  const forms = operands.flatMap(([command, before, after]) =>
    ["../outside", "link"].flatMap((file) => [
      // 差分のコマンドには、ファイルを取る長いオプションが無い。
      ...(["blame", "grep", "ls-files"].includes(command) ? abbreviations : longs).map((option) => [
        command,
        ...before,
        `${option}=${file}`,
        ...after,
      ]),
      ...longs.map((option) => [command, ...before, option, file, ...after]),
      ...shorts.map((option) => [command, ...before, `${option}${file}`, ...after]),
      ...["-O", "-S", "-f", "-X"].map((option) => [command, ...before, option, file, ...after]),
      [command, ...before, "--no-index", "a.txt", file],
      [command, ...before, "a.txt", file],
      [command, ...before, file, "a.txt"],
      [command, ...before, "--", file, "a.txt"],
      [command, ...before, "HEAD:a.txt", file],
    ]),
  );
  const effective: string[] = [];
  const passed: string[] = [];
  for (const args of forms) {
    if (outputWith("a.txt\n", args) === outputWith("b.txt\n", args)) continue;
    const label = args.join(" ");
    effective.push(label);
    if (refusal(args) === undefined) passed.push(label);
  }
  // 調べ方が空振りしていないこと（それぞれの指定が、実際に中身を読んだこと）も確かめる。
  expect(effective).toEqual(
    expect.arrayContaining([
      "log -O../outside -p",
      "diff a.txt ../outside",
      "diff -- ../outside a.txt",
      "blame --contents=link a.txt",
      "blame --ignore-revs-file=../outside a.txt",
      "blame -S../outside a.txt",
      "grep -f../outside",
      "ls-files -o --exclude-from=../outside",
      "ls-files -o --exclude-per-directory=../outside",
      "ls-files -o -X../outside",
    ]),
  );
  expect(passed).toEqual([]);
});

it("judges the paths of diff from where Git runs", () => {
  const sub = join(root, "sub");
  symlinkSync(root, join(base, "alias"), "junction");
  const inside: [string[], string][] = [
    [["diff"], root],
    [["diff", "HEAD~1", "HEAD"], root],
    [["diff", "a.txt", "b.txt"], root],
    [["diff", "HEAD", "--", "../a.txt"], sub],
    [["diff", "HEAD", "--", join(root, "a.txt")], sub],
    [["diff", "HEAD", "--", join(base, "alias", "deleted", "a.txt")], sub],
    // 最後の 2 つより前の引数は、パスとして比べられない。
    [["diff", "-S", "/etc", "HEAD~1", "HEAD"], root],
    [["log", "--", outside], root],
  ];
  for (const [args, cwd] of inside) {
    expect(agentDiffPathRefusal(args, cwd), args.join(" ")).toBeUndefined();
  }
  const refused: [string[], string][] = [
    [["diff", "a.txt", "../outside"], root],
    [["diff", "a.txt", "../../outside"], sub],
    [["diff", `${root}/sub/../../outside`, "a.txt"], root],
    [["diff", "--stat", "--", outside, "/dev/null"], root],
    // 作業ツリーの無い場所では、Git はどのパスもそのまま比べる。
    [["diff", "outside", "outside"], base],
  ];
  for (const [args, cwd] of refused) {
    expect(agentDiffPathRefusal(args, cwd), args.join(" ")).toContain("outside the work tree");
  }
});
