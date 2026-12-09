import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  limitEventMeta,
  normalizeAgentLimit,
  selectDueDeferredLimitTasks,
} from "../../../src/exec/limit.js";
import type { StateSnapshot } from "../../../src/exec/types.js";
import { specdojoCliPackageRootDir } from "../../../src/shared/package-paths.js";
import {
  maskRecordPaths,
  maskRecordValue,
  recordJson,
  recordPathRules,
  redactRecordText,
  registerTaskRecordPaths,
  resetRecordPathRoots,
  resolveRecordPath,
  resolveRecordText,
  resolveRecordValue,
  type RecordPathRule,
} from "../../../src/shared/record-paths.js";

// PJR-J6YD: 実行記録へ書く前のパスの置き換えと、読み戻すときの解決。
const rules: RecordPathRule[] = [
  { path: "/work/worktrees/prj-0001-PJR-AAAA/project", marker: "<worktree>" },
  { path: "/work/specdojo", marker: "<repo>" },
  { path: "/work/worktrees/prj-0001-PJR-AAAA/cli", marker: "<repo:cli>" },
  { path: "/work/specdojo/cli", marker: "<repo:cli>" },
  { path: "/work/specdojo/node_modules/specdojo", marker: "<specdojo>" },
  { path: "/home/alice", marker: "~" },
];

afterEach(() => resetRecordPathRoots());

describe("maskRecordPaths", () => {
  it("replaces the worktree, main repository, repos, package and home roots", () => {
    const text = [
      "RUN v5.1.2 /work/worktrees/prj-0001-PJR-AAAA/project",
      "/work/worktrees/prj-0001-PJR-AAAA/cli/src/index.ts:10:1 error",
      "conventions in /work/specdojo/docs/ja/projects/prj-0001/execution",
      "product /work/specdojo/cli/src/a.ts",
      "node /work/specdojo/node_modules/specdojo/dist/specdojo.js",
      "cache /home/alice/.cache/specdojo-sync",
    ].join("\n");

    expect(maskRecordPaths(text, rules)).toBe(
      [
        "RUN v5.1.2 <worktree>",
        "<repo:cli>/src/index.ts:10:1 error",
        "conventions in <repo>/docs/ja/projects/prj-0001/execution",
        "product <repo:cli>/src/a.ts",
        "node <specdojo>/dist/specdojo.js",
        "cache ~/.cache/specdojo-sync",
      ].join("\n"),
    );
  });

  it("leaves a different path that only shares a prefix or a suffix", () => {
    const text =
      "/work/worktrees/prj-0001-PJR-AAAA/project-review/a /data/work/specdojo/a /work/specdojo2";

    expect(maskRecordPaths(text, rules)).toBe(text);
  });

  it("keeps the sentence period outside of the replaced root", () => {
    expect(maskRecordPaths("cwd is /work/specdojo.", rules)).toBe("cwd is <repo>.");
  });

  it("matches Windows roots with either separator and in any letter case", () => {
    const windows: RecordPathRule[] = [
      { path: "C:\\Users\\Alice\\worktrees\\task", marker: "<worktree>" },
      { path: "C:\\Users\\Alice", marker: "~" },
    ];
    const text = [
      "c:\\users\\alice\\worktrees\\task\\src\\a.ts",
      "C:/Users/Alice/worktrees/task/src/b.ts",
      "C:\\USERS\\ALICE\\AppData",
      // JSON の文字列に入った区切り（`\\`）も置き換える。
      JSON.stringify({ cwd: "C:\\Users\\Alice\\worktrees\\task" }),
    ].join("\n");

    expect(maskRecordPaths(text, windows)).toBe(
      [
        "<worktree>\\src\\a.ts",
        "<worktree>/src/b.ts",
        "~\\AppData",
        JSON.stringify({ cwd: "<worktree>" }),
      ].join("\n"),
    );
  });

  it("does not replace the file system root", () => {
    expect(maskRecordPaths("/usr/bin and C:\\x", [{ path: "/", marker: "<repo>" }])).toBe(
      "/usr/bin and C:\\x",
    );
  });
});

describe("maskRecordValue / recordJson", () => {
  it("replaces paths in nested JSON values and keeps the record valid JSON", () => {
    // 登録するルートと入力は、同じ OS の絶対パスから作る。
    const worktree = resolve("/work/worktrees/prj-0001-PJR-AAAA/project");
    const repo = resolve("/work/specdojo");
    const osRules: RecordPathRule[] = [
      { path: worktree, marker: "<worktree>" },
      { path: repo, marker: "<repo>" },
      { path: resolve("/work/specdojo/node_modules/specdojo"), marker: "<specdojo>" },
    ];
    const record = {
      worktree,
      cwd: "C:\\Users\\Alice\\repo",
      command: `node "${resolve("/work/specdojo/node_modules/specdojo")}/dist/specdojo.js" exec run`,
      validations: [{ summary: `exit 1: "${repo}/a.md" has "quotes" and \\ backslash` }],
      count: 3,
      ok: true,
      none: null,
    };
    const masked = maskRecordValue(record, [...osRules, { path: "C:\\Users\\Alice", marker: "~" }]);

    expect(masked).toEqual({
      worktree: "<worktree>",
      cwd: "~\\repo",
      command: 'node "<specdojo>/dist/specdojo.js" exec run',
      validations: [{ summary: 'exit 1: "<repo>/a.md" has "quotes" and \\ backslash' }],
      count: 3,
      ok: true,
      none: null,
    });
    expect(record.worktree).toBe(worktree);

    registerTaskRecordPaths({ worktree });
    const written = recordJson(record);
    expect(written.endsWith("}\n")).toBe(true);
    expect(JSON.parse(written).worktree).toBe("<worktree>");
    expect(recordJson({ a: 1 }, null)).toBe('{"a":1}\n');
  });
});

describe("registered roots", () => {
  it("uses the home directory and the running package as defaults", () => {
    const home = homedir();
    const masked = maskRecordPaths(
      `${join(specdojoCliPackageRootDir(), "dist", "specdojo.js")} ${join(home, ".config", "x")}`,
    );

    expect(masked).not.toContain(specdojoCliPackageRootDir());
    expect(masked).toMatch(/(?:<specdojo>|<repo>)[\\/]dist[\\/]specdojo\.js/u);
  });

  it("keeps <repo> for an in-place run whose worktree is the main working tree", () => {
    const main = resolve("/work/main");
    registerTaskRecordPaths({ repoRoot: main, worktree: main });

    expect(maskRecordPaths(`${main}/a`)).toBe("<repo>/a");
  });

  it("marks the task worktree and the product repositories of a task", () => {
    const main = resolve("/work/main");
    const worktree = resolve("/work/wt/prj-0001-PJR-AAAA/project");
    const cliWorktree = resolve("/work/wt/prj-0001-PJR-AAAA/cli");
    const cliRepo = resolve("/work/cli");
    registerTaskRecordPaths({
      repoRoot: main,
      worktree,
      repos: [{ name: "cli", repoRoot: cliRepo, path: cliWorktree }],
    });

    expect(maskRecordPaths(`${worktree}/a ${cliWorktree}/b ${cliRepo}/c ${main}/d`)).toBe(
      "<worktree>/a <repo:cli>/b <repo:cli>/c <repo>/d",
    );
    expect(recordPathRules().some((rule) => rule.marker === "<repo:cli>")).toBe(true);
  });

  it("applies the replacement after credential redaction", () => {
    const worktree = resolve("/work/wt/task");
    registerTaskRecordPaths({ worktree });

    expect(redactRecordText(`token=ghp_abcdefghijkl at ${worktree}/x`)).toBe(
      "token=[REDACTED] at <worktree>/x",
    );
  });
});

describe("resolveRecordPath / resolveRecordText", () => {
  const roots = {
    worktree: "/pc2/wt/task",
    repo: "/pc2/main",
    repos: { cli: "/pc2/cli" },
    specdojo: "/pc2/pkg",
    home: "/home/bob",
  };

  it("resolves markers to the paths of the current PC", () => {
    expect(resolveRecordPath("<worktree>", roots)).toBe("/pc2/wt/task");
    expect(resolveRecordPath("<repo>/docs", roots)).toBe("/pc2/main/docs");
    expect(resolveRecordPath("<repo:cli>/src", roots)).toBe("/pc2/cli/src");
    expect(resolveRecordPath("<specdojo>/dist", roots)).toBe("/pc2/pkg/dist");
    expect(resolveRecordPath("~/.cache", roots)).toBe("/home/bob/.cache");
  });

  it("returns an absolute path written before the markers as it is", () => {
    expect(resolveRecordPath("/workspaces/old/worktree", roots)).toBe("/workspaces/old/worktree");
    expect(resolveRecordPath("C:\\old\\worktree", roots)).toBe("C:\\old\\worktree");
  });

  it("leaves a marker whose root is unknown", () => {
    expect(resolveRecordPath("<worktree>/a", {})).toBe("<worktree>/a");
    expect(resolveRecordPath("<repo:vscode>/a", roots)).toBe("<repo:vscode>/a");
  });

  it("resolves markers inside commands but not a tilde of a Git revision", () => {
    expect(
      resolveRecordText(
        "'/usr/bin/node' '<specdojo>/dist/specdojo.js' --root=~/x && git log HEAD~1 <repo:cli>",
        roots,
      ),
    ).toBe(
      "'/usr/bin/node' '/pc2/pkg/dist/specdojo.js' --root=/home/bob/x && git log HEAD~1 /pc2/cli",
    );
  });

  it("round-trips a record through masking and resolving", () => {
    const record = { command: "cd /pc2/wt/task && node /pc2/pkg/dist/specdojo.js", n: 1 };
    const pcRules: RecordPathRule[] = [
      { path: "/pc2/wt/task", marker: "<worktree>" },
      { path: "/pc2/pkg", marker: "<specdojo>" },
    ];
    const stored = JSON.parse(JSON.stringify(maskRecordValue(record, pcRules)));

    expect(stored.command).toBe("cd <worktree> && node <specdojo>/dist/specdojo.js");
    expect(resolveRecordValue(stored, roots)).toEqual(record);
  });
});

describe("limit_worktree", () => {
  const signal = normalizeAgentLimit({
    provider: "claude",
    output: "You've hit your session limit · resets 4:10am (UTC)",
    observedAt: new Date("2026-07-25T20:00:00.000Z"),
  });
  const now = new Date("2026-07-26T05:00:00.000Z");

  function snapshotWith(worktree: string): StateSnapshot {
    return {
      schedule_path: "schedule",
      tasks: {
        DUE: {
          state: "blocked",
          last_by: "claude-edit-agent",
          meta: limitEventMeta(signal!, { attempts: 1, worktree }),
        },
      },
    } as StateSnapshot;
  }

  it("is stored as a marker and resolved for the task when read back", () => {
    const stored = maskRecordValue(snapshotWith("/work/wt/prj-0001-DUE"), [
      { path: "/work/wt/prj-0001-DUE", marker: "<worktree>" },
    ]);
    expect(stored.tasks.DUE?.meta?.limit_worktree).toBe("<worktree>");

    const [task] = selectDueDeferredLimitTasks(stored, now, (taskId) => ({
      worktree: `/pc2/wt/prj-0001-${taskId}`,
    }));
    expect(task?.worktree).toBe("/pc2/wt/prj-0001-DUE");
  });

  it("still reads an absolute path recorded before the markers", () => {
    const [task] = selectDueDeferredLimitTasks(snapshotWith("/workspaces/old/wt"), now);

    expect(task?.worktree).toBe("/workspaces/old/wt");
  });
});
