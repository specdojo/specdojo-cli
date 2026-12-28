import { execFile, execFileSync } from "node:child_process";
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
/** 作業ツリーと、その外のファイルの組。中身を書き換えながら調べるため、並べて流す列ごとに分ける。 */
type Lane = { root: string; outside: string };
let lanes: Lane[] = [];
// 約 3,000 回の起動を順に待つと、CPU が混んだときに上限の 300 秒を超える（単独では約 6 秒）。
const LANE_COUNT = 4;
const env = { ...gitEnvironment(), LC_ALL: "C" };

function createLane(directory: string): Lane {
  const lane = { root: join(directory, "repo"), outside: join(directory, "outside") };
  mkdirSync(join(lane.root, "sub"), { recursive: true });
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: lane.root, env, stdio: "ignore" });
  git("init", "-q");
  for (const content of ["1", "2"]) {
    for (const name of ["a.txt", "b.txt"]) {
      writeFileSync(join(lane.root, name), `${name} ${content}\n`);
      writeFileSync(join(lane.root, "sub", name), `${name} ${content}\n`);
    }
    git("add", ".");
    git("commit", "-q", "-m", content);
  }
  for (const name of ["a.txt", "b.txt"]) {
    writeFileSync(join(lane.root, name), `${name} changed\n`);
    mkdirSync(join(lane.root, `new-${name}`));
    writeFileSync(join(lane.root, `new-${name}`, name), "new\n");
  }
  symlinkSync(lane.outside, join(lane.root, "link"));
  return lane;
}

beforeAll(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "specdojo-agent-file-")));
  lanes = Array.from({ length: LANE_COUNT }, (_, index) => createLane(join(base, `${index}`)));
  ({ root, outside } = lanes[0]);
});

afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

type Outcome = { status: number; output: string };
type RunGit = (args: readonly string[], cwd: string) => Promise<Outcome>;

const runGit: RunGit = (args, cwd) =>
  new Promise((resolve, reject) => {
    const child = execFile("git", args, { cwd, env, encoding: "utf8" }, (error, stdout, stderr) => {
      const status = error ? error.code : 0;
      // 起動できない・途中で止められた実行からは、読んだかどうかを言えない。どちらにも数えず、調べを止める。
      if (typeof status !== "number") {
        reject(new Error(`git ${args.join(" ")} did not finish`, { cause: error }));
        return;
      }
      // blame は未 commit の行に今の時刻を出す。2 回の実行が秒をまたいでも、中身の違いと取り違えない。
      const steady = stdout.replace(/\d{4}-\d\d-\d\d \d\d:\d\d:\d\d [+-]\d{4}/gu, "<time>");
      resolve({ status, output: `${steady}\n${stderr}` });
    });
    // rev の無い shortlog などは標準入力を読む。閉じないと待ち続ける。
    child.stdin?.end();
  });

/** Git が引数の誤りで使い方を出して終わるときの終了コード。ファイルを開く前に終わる。 */
const USAGE_ERROR = 129;

/**
 * 外のファイルの中身で出力が変わるか。違いが出たら同じ組をもう一度流し、2 回とも違ったときだけ
 * 「読んだ」とする。中身を読む指定は、何度流しても中身に従って変わる。
 */
async function readsOutside(
  args: readonly string[],
  run: RunGit = runGit,
  lane: Lane = lanes[0],
): Promise<boolean> {
  const differs = async () => {
    writeFileSync(lane.outside, "a.txt\n");
    const a = await run(args, lane.root);
    writeFileSync(lane.outside, "b.txt\n");
    const b = await run(args, lane.root);
    if (a.status === USAGE_ERROR && b.status === USAGE_ERROR) return false;
    return a.status !== b.status || a.output !== b.output;
  };
  return (await differs()) && (await differs());
}

function refusal(args: readonly string[]): string | undefined {
  return agentGitRefusal(args) ?? agentDiffPathRefusal(args, root);
}

it("refuses every form with which Git reads a file outside", { timeout: 300_000 }, async () => {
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
  const waiting = [...forms];
  await Promise.all(
    lanes.map(async (lane) => {
      for (let args = waiting.shift(); args; args = waiting.shift()) {
        if (!(await readsOutside(args, runGit, lane))) continue;
        const label = args.join(" ");
        effective.push(label);
        if (refusal(args) === undefined) passed.push(label);
      }
    }),
  );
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

it("counts only a read of the file outside", async () => {
  // 判定の抜け道になりうる読み方は、どの終わり方でも数える。最後の 2 つは、中身をエラーに出して 128 で終わる。
  for (const args of [
    ["blame", "--contents=../outside", "a.txt"],
    ["diff", "a.txt", "../outside"],
    ["blame", "--ignore-revs-file=../outside", "a.txt"],
    ["blame", "-S../outside", "a.txt"],
  ]) {
    expect(await readsOutside(args), args.join(" ")).toBe(true);
  }
  expect(await readsOutside(["blame", "--exclude=../outside", "a.txt"])).toBe(false);
  expect(await readsOutside(["blame", "--no-such-option=../outside", "a.txt"])).toBe(false);

  // 1 回だけの揺れと、毎回違う引数の誤りは、読んだと数えない。
  let calls = 0;
  const once: RunGit = async () => ({ status: 0, output: (calls += 1) === 1 ? "slow" : "same" });
  expect(await readsOutside(["blame", "a.txt"], once)).toBe(false);
  const usage: RunGit = async () => ({ status: USAGE_ERROR, output: `usage ${(calls += 1)}` });
  expect(await readsOutside(["blame", "a.txt"], usage)).toBe(false);
  // 起動できない Git は、読んでいないとも数えない。
  await expect(runGit(["version"], join(base, "missing"))).rejects.toThrow("did not finish");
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
