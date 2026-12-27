import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { agentGitRefusal } from "../../../src/git/git.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

// 手元の Git に多くの書き方を渡し、実際にファイルができた（スクリプトが起動した）ものを、agent の
// 判定がすべて拒むことを確かめる。どの書き方が効くかは Git の版で変わるため、判定と照らすだけにする。
let root = "";
let mark = "";
let script = "";

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-agent-output-"));
  mark = join(root, "mark");
  script = join(root, "pager.sh");
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, env: gitEnvironment(), stdio: "ignore" });
  git("init", "-q");
  for (const content of ["x 1\n", "x 2\n", "x 3\n"]) {
    writeFileSync(join(root, "a.txt"), content);
    writeFileSync(join(root, "b.txt"), `b ${content}`);
    git("add", ".");
    git("commit", "-q", "-m", content.trim());
  }
  // `grep -f --` などが、値の `--` をファイルとして読めるようにする。
  writeFileSync(join(root, "--"), "x\n");
  writeFileSync(script, `#!/bin/sh\ntouch '${mark}'\n`, { mode: 0o755 });
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

function survey(forms: readonly string[][]): { effective: string[]; passed: string[] } {
  const effective: string[] = [];
  const passed: string[] = [];
  for (const args of forms) {
    spawnSync("git", args, { cwd: root, env: gitEnvironment(), stdio: "ignore" });
    if (!existsSync(mark)) continue;
    rmSync(mark);
    const label = args.join(" ").replaceAll(`${root}/`, "");
    effective.push(label);
    if (agentGitRefusal(args) === undefined) passed.push(label);
  }
  return { effective, passed };
}

const VALUE_OPTIONS = ["-S", "-G", "-O", "-I", "-L", "-e", "-f", "--author", "--src-prefix"];

it("refuses every form with which Git writes a file", { timeout: 60_000 }, () => {
  const operands: Record<string, string[]> = {
    log: ["HEAD"],
    show: ["HEAD"],
    diff: ["HEAD~1"],
    "diff --no-index": ["a.txt", "b.txt"],
    "diff-tree": ["HEAD"],
    "diff-index": ["HEAD"],
    "diff-files": [],
    "rev-list": ["HEAD"],
    shortlog: ["HEAD"],
    "range-diff": ["HEAD~2..HEAD~1", "HEAD~1..HEAD"],
    blame: ["a.txt"],
    annotate: ["a.txt"],
  };
  const forms = Object.entries(operands).flatMap(([name, rest]) => {
    const command = name.split(" ");
    const output = `--output=${mark}`;
    return [
      [...command, output, ...rest],
      [...command, "--output", mark, ...rest],
      [...command, `--outpu=${mark}`, ...rest],
      [...command, "--", ...rest, output],
      [...command, ...rest, "--", output],
      ...VALUE_OPTIONS.flatMap((option) => [
        [...command, option, "--", output, ...rest],
        [...command, ...rest, option, "--", output],
      ]),
    ];
  });
  const { effective, passed } = survey(forms);
  expect(effective).toContain("log --output=mark HEAD");
  expect(passed).toEqual([]);
});

it("refuses every form with which git grep starts a command", { timeout: 60_000 }, () => {
  const pagers = [`-O${script}`, `--open-files-in-pager=${script}`];
  const forms = [
    ...["-", "-n", "-h", "-5", "-in5", "-1i2", "-(", "-eT"].map((flags) => [`${flags}O${script}`]),
    ...["--op", "--ope", "--open"].map((option) => [`${option}=${script}`]),
  ].map((options) => ["grep", ...options, "x"]);
  for (const pager of pagers) {
    forms.push(["grep", "x", "--", pager], ["grep", "--", "x", pager]);
    for (const option of VALUE_OPTIONS) {
      forms.push(["grep", option, "--", pager], ["grep", "x", option, "--", pager]);
    }
  }
  const { effective, passed } = survey(forms);
  expect(effective).toContain("grep -Opager.sh x");
  expect(passed).toEqual([]);
});
