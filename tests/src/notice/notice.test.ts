import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import * as fs from "node:fs";
import type * as FsModule from "node:fs";
import { evaluateCondition as evaluateUpdaterCondition } from "../../../packages/update/src/notices.js";
import { rewriteSchemaModeline } from "../../../src/shared/schema-modeline.js";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatNoticeList } from "../../../src/notice/command.js";
import { noticeDoctorChecks } from "../../../src/doctor/doctor.js";
import {
  beforeUpdateNotices,
  evaluateNoticeCondition,
  formatBeforeUpdateNotices,
  evaluateNotices,
  expandNoticeText,
  formatPendingNotices,
  loadNotices,
  noticeBatchItem,
  noticeStepText,
  noticeVersionApplies,
  type Notice,
  type NoticeProject,
} from "../../../src/notice/notice.js";

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof FsModule>();
  return { ...actual, readFileSync: vi.fn(actual.readFileSync) };
});

const repositoryRoot = path.resolve(import.meta.dirname, "../../..");

const notice: Notice = {
  id: "sample-move",
  title: "古い置き場を移す",
  versions: { min: "0.14.0", below: "1.0.0" },
  applies_when: { any: [{ dir_has_files: "{execution_path}/exec/plans" }] },
  summary: "`{execution_path}/exec/plans` に記録が残っている。",
  steps: ["`--project {project_id} --dry-run` を流す。", "a | b を確かめる。"],
  verification: ["`exec validate --project {project_id} --records-only` が通る。"],
  todo: { title: "古い置き場を移す", done_criteria: ["移した結果を commit する。"] },
};

let dir: string;

function write(relPath: string, content: string): void {
  const filePath = path.join(dir, ...relPath.split("/"));
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function project(overrides: Partial<NoticeProject["project"]> = {}): NoticeProject {
  return {
    repoRoot: dir,
    projectId: "prj-0001",
    project: {
      base_path: "docs/prj-0001",
      execution_path: "execution",
      project_register_path: "controls/project-register",
      ...overrides,
    },
  };
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "specdojo-notice-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("loadNotices", () => {
  it("loads the bundled notices and validates them against the notice schema", () => {
    const notices = loadNotices(repositoryRoot);

    expect(notices.map((item) => item.id)).toContain("records-migration-0-15");
    expect(notices.map((item) => item.id)).not.toContain("run-records-relocation");
    const migration = notices.find((item) => item.id === "records-migration-0-15");
    expect(migration?.versions).toEqual({ min: "0.15.0" });
    expect(migration?.applies_when.any).toEqual(
      expect.arrayContaining([
        { dir_has_files: "{execution_path}/exec/plans" },
        { dir_has_direct_files: "{execution_path}/exec/events" },
        { files_match: "{execution_path}/runs/job/JBR-*/**/*" },
      ]),
    );
    expect(migration?.steps.join("\n")).toContain(
      "node node_modules/specdojo/dist/migrations/migrate-records.js --project {project_id} --dry-run",
    );
  });

  it.each([
    {},
    { glob: "**/*" },
    { glob: "**/*", pattern: "" },
    { glob: "../outside", pattern: "x" },
    { glob: "/outside", pattern: "x" },
    { glob: "**/*", pattern: "[" },
    { glob: "**/*", pattern: "x", command: "x" },
  ])("rejects an invalid files_contain definition: %j", (files_contain) => {
    write("docs/specdojo/schemas/v1/notice.schema.yaml", readSchema());
    write(
      "templates/notices/sample-move.yaml",
      JSON.stringify({
        ...notice,
        applies_when: { any: [{ files_contain }] },
      }),
    );
    expect(() => loadNotices(dir)).toThrow(/applies_when/u);
  });

  it("returns no notices when the package has no notices directory", () => {
    expect(loadNotices(dir)).toEqual([]);
  });

  it("rejects a notice that runs a command or escapes the repository", () => {
    mkdirSync(path.join(dir, "docs/specdojo/schemas/v1"), { recursive: true });
    writeFileSync(
      path.join(dir, "docs/specdojo/schemas/v1/notice.schema.yaml"),
      readSchema(),
      "utf8",
    );
    write(
      "templates/notices/bad.yaml",
      [
        "id: bad",
        "title: bad",
        "versions: { min: '0.1.0' }",
        "applies_when:",
        "  any:",
        "    - command: 'rm -rf /'",
        "    - path_exists: '../outside'",
        "summary: s",
        "steps: [s]",
        "verification: [v]",
        "todo: { title: t, done_criteria: [d] }",
        "",
      ].join("\n"),
    );

    expect(() => loadNotices(dir)).toThrow(/templates[\\/]notices[\\/]bad\.yaml: \/applies_when/u);
  });

  it("rejects a notice whose id differs from the file name", () => {
    mkdirSync(path.join(dir, "docs/specdojo/schemas/v1"), { recursive: true });
    writeFileSync(
      path.join(dir, "docs/specdojo/schemas/v1/notice.schema.yaml"),
      readSchema(),
      "utf8",
    );
    write(
      "templates/notices/other.yaml",
      [
        "id: sample",
        "title: t",
        "versions: { min: '0.1.0' }",
        "applies_when: { any: [{ path_exists: 'a' }] }",
        "summary: s",
        "steps: [s]",
        "verification: [v]",
        "todo: { title: t, done_criteria: [d] }",
        "",
      ].join("\n"),
    );

    expect(() => loadNotices(dir)).toThrow(/id "sample" must match the file name/u);
  });
});

describe("noticeStepText", () => {
  it("shows string steps as they are and step objects with their phase", () => {
    expect(noticeStepText("手で移す。")).toBe("手で移す。");
    expect(
      noticeStepText({
        when: "before_install",
        version: "installed",
        description: "取り込む。",
        run: ["register", "branch-merge", "--project", "{project_id}"],
      }),
    ).toBe(
      "[入れる前・今の版] 取り込む。 `npx specdojo register branch-merge --project {project_id}` を流す。",
    );
    expect(
      noticeStepText({
        when: "before_install",
        edit_config: [{ move: { from: "a", to: "b" } }, { delete: "c" }],
      }),
    ).toBe(
      "[設定の書き換え] （`.specdojo/specdojo.config.json` の project の設定: `a` → `b`、`c` を消す）",
    );
    expect(noticeStepText({ when: "after_install", manual: "commit する。" })).toBe(
      "[入れた後・人が行う] commit する。",
    );
  });

  it("keeps mixed step forms readable in list, apply, and doctor", () => {
    const mixed: Notice = {
      ...notice,
      steps: [
        "手で確かめる。",
        {
          when: "before_install",
          version: "installed",
          run: ["register", "build", "--project", "{project_id}"],
        },
        { when: "before_install", edit_config: [{ move: { from: "old.key", to: "new.key" } }] },
        { when: "after_install", manual: "commit を確かめる。" },
      ],
    };
    write("docs/prj-0001/execution/exec/plans/a.md", "plan\n");
    const evaluations = evaluateNotices([mixed], [project()], "0.14.0");
    expect(formatNoticeList(evaluations, false)).toContain("sample-move");
    expect(noticeDoctorChecks(evaluations)).toEqual([
      expect.objectContaining({ detail: "sample-move: 古い置き場を移す", status: "warn" }),
    ]);
    const sections = noticeBatchItem(mixed, project(), "0.14.0").sections as Record<string, string>;
    const rendered = formatBeforeUpdateNotices(
      [{ project: project(), notice: mixed }],
      "0.13.0",
      "0.14.0",
    );
    for (const text of [
      "手で確かめる。",
      "npx specdojo register build --project prj-0001",
      "`old.key` → `new.key`",
      "commit を確かめる。",
    ]) {
      expect(sections["作業内容"]).toContain(text);
      expect(rendered).toContain(text);
    }
    expect(sections["作業内容"]).not.toContain("[object Object]");
  });

  it("reads the bundled register_sync notice in the step form", () => {
    const registerSync = loadNotices(repositoryRoot).find(
      (item) => item.id === "register-sync-removal-0-19",
    );

    expect(
      registerSync?.steps.map((step) => (typeof step === "string" ? "text" : step.when)),
    ).toEqual([
      "before_install",
      "before_install",
      "before_install",
      "before_install",
      "after_install",
      "after_install",
    ]);
    expect(registerSync?.steps.map((step) => noticeStepText(step)).join("\n")).toContain(
      "`npx specdojo register branch-merge --project {project_id}` を流す。",
    );
  });
});

function readSchema(): string {
  return readFileSync(
    path.join(repositoryRoot, "docs/specdojo/schemas/v1/notice.schema.yaml"),
    "utf8",
  );
}

describe("noticeVersionApplies", () => {
  it("includes the minimum version and excludes the upper bound", () => {
    expect(noticeVersionApplies(notice, "0.13.9")).toBe(false);
    expect(noticeVersionApplies(notice, "0.14.0")).toBe(true);
    expect(noticeVersionApplies(notice, "0.99.0")).toBe(true);
    expect(noticeVersionApplies(notice, "1.0.0")).toBe(false);
  });
});

describe("evaluateNoticeCondition", () => {
  it("matches a directory only when it contains a regular file", () => {
    mkdirSync(path.join(dir, "docs/prj-0001/execution/exec/plans/nested"), { recursive: true });
    const condition = { dir_has_files: "{execution_path}/exec/plans" };

    expect(evaluateNoticeCondition(condition, project())).toBe(false);

    write("docs/prj-0001/execution/exec/plans/nested/a-plan.md", "plan\n");
    expect(evaluateNoticeCondition(condition, project())).toBe(true);
  });

  it("does not follow a symbolic link out of the directory", () => {
    write("outside/file.md", "x\n");
    mkdirSync(path.join(dir, "docs/prj-0001/execution/exec"), { recursive: true });
    symlinkSync(
      path.join(dir, "outside"),
      path.join(dir, "docs/prj-0001/execution/exec/plans"),
      "dir",
    );

    expect(
      evaluateNoticeCondition({ dir_has_files: "{execution_path}/exec/plans" }, project()),
    ).toBe(false);
  });

  it("matches dir_has_direct_files only for a file directly in the directory", () => {
    write("docs/prj-0001/execution/exec/events/PJR-AB12/20261103T134327Z-0123abcd.json", "{}\n");
    const condition = { dir_has_direct_files: "{execution_path}/exec/events" };

    expect(evaluateNoticeCondition(condition, project())).toBe(false);

    write(
      "docs/prj-0001/execution/exec/events/20261103T134327Z_indie_PJR-AB12_claim_0123.json",
      "{}\n",
    );
    expect(evaluateNoticeCondition(condition, project())).toBe(true);
  });

  it("matches files_match by segment wildcards, character classes and **", () => {
    write("docs/prj-0001/execution/reports/watch-scan/watch-scan-20261205T150000Z.md", "r\n");
    write("docs/prj-0001/execution/runs/job/JBR-x-0123456789ab/attempt-1/plan.md", "p\n");
    const dated = {
      files_match: "{execution_path}/reports/*/*-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9].md",
    };

    expect(evaluateNoticeCondition(dated, project())).toBe(false);
    expect(
      evaluateNoticeCondition(
        { files_match: "{execution_path}/reports/*/*T??????Z.md" },
        project(),
      ),
    ).toBe(true);
    expect(
      evaluateNoticeCondition({ files_match: "{execution_path}/runs/job/JBR-*/**/*" }, project()),
    ).toBe(true);
    expect(
      evaluateNoticeCondition({ files_match: "{execution_path}/runs/job/JBR-*" }, project()),
    ).toBe(false);

    write("docs/prj-0001/execution/reports/watch-scan/watch-scan-20261206.md", "r\n");
    expect(evaluateNoticeCondition(dated, project())).toBe(true);
  });

  it("does not follow a symbolic link in files_match", () => {
    write("outside/a.json", "{}\n");
    mkdirSync(path.join(dir, "docs/prj-0001/execution"), { recursive: true });
    symlinkSync(path.join(dir, "outside"), path.join(dir, "docs/prj-0001/execution/linked"), "dir");

    expect(evaluateNoticeCondition({ files_match: "{execution_path}/*/a.json" }, project())).toBe(
      false,
    );
  });

  it("checks path existence and config keys", () => {
    write("docs/prj-0001/a.md", "a\n");

    expect(evaluateNoticeCondition({ path_exists: "{base_path}/a.md" }, project())).toBe(true);
    expect(evaluateNoticeCondition({ path_missing: "{base_path}/a.md" }, project())).toBe(false);
    expect(
      evaluateNoticeCondition(
        { config_key_present: "sync.enabled" },
        project({ sync: { enabled: true } }),
      ),
    ).toBe(true);
    expect(evaluateNoticeCondition({ config_key_missing: "sync.enabled" }, project())).toBe(true);
  });

  it("treats a placeholder without a value as not matching", () => {
    const noRegister = project({ project_register_path: undefined });

    expect(expandNoticeText("{project_register_path}/x", noRegister)).toBeUndefined();
    expect(evaluateNoticeCondition({ path_missing: "{project_register_path}/x" }, noRegister)).toBe(
      false,
    );
  });

  it("rejects a path that resolves outside the repository", () => {
    expect(() =>
      evaluateNoticeCondition({ path_exists: "{base_path}/../../../etc" }, project()),
    ).toThrow(/outside the repository/u);
  });
});

describe("evaluateNotices", () => {
  it("separates pending, filed, not applicable, and out-of-range notices", () => {
    write("docs/prj-0001/execution/exec/plans/a-plan.md", "plan\n");
    const other: NoticeProject = {
      repoRoot: dir,
      projectId: "prj-0002",
      project: { base_path: "docs/prj-0002", project_register_path: "controls/project-register" },
    };

    const pending = evaluateNotices([notice], [project(), other], "0.14.0");
    expect(pending.map(({ projectId, state }) => [projectId, state])).toEqual([
      ["prj-0001", "pending"],
      ["prj-0002", "not-applicable"],
    ]);

    write(
      "docs/prj-0001/controls/project-register/pjr-ab12-notice-sample-move.md",
      "- specdojo 0.14.0 の移行のお知らせ `notice:sample-move` から起票した\n",
    );
    expect(evaluateNotices([notice], [project()], "0.14.0")[0]?.state).toBe("filed");
    expect(evaluateNotices([notice], [project()], "0.13.0")[0]?.state).toBe("out-of-version");
  });
});

describe("noticeBatchItem", () => {
  it("renders a todo with the notice marker, criteria, and work table", () => {
    const item = noticeBatchItem(notice, project(), "0.15.0");

    expect(item).toMatchObject({
      type: "todo",
      title: "古い置き場を移す",
      topic: "notice-sample-move",
      description: "`docs/prj-0001/execution/exec/plans` に記録が残っている。",
      priority: "medium",
    });
    expect(item.input).toEqual([
      "specdojo 0.15.0 の移行のお知らせ `notice:sample-move` から起票した（この印で同じお知らせを 2 回は起票しない）",
    ]);
    const sections = item.sections as Record<string, string>;
    expect(sections["完了条件"]).toBe(
      "- 移した結果を commit する。\n- `exec validate --project prj-0001 --records-only` が通る。\n",
    );
    expect(sections["作業内容"]).toContain(
      "| 1 | `--project prj-0001 --dry-run` を流す。 | - | open | - |",
    );
    expect(sections["作業内容"]).toContain("| 2 | a \\| b を確かめる。 | - | open | - |");
  });
});

describe("formatPendingNotices / noticeDoctorChecks", () => {
  it("shows only pending notices with the apply command per project", () => {
    const evaluations = [
      { projectId: "prj-0001", notice, state: "pending" as const },
      { projectId: "prj-0002", notice, state: "filed" as const },
      { projectId: "prj-0003", notice, state: "not-applicable" as const },
    ];

    const report = formatPendingNotices(evaluations);

    expect(report).toContain("  - prj-0001: sample-move — 古い置き場を移す");
    expect(report).toContain("  npx specdojo notice apply --project prj-0001 --dry-run");
    expect(report).not.toContain("prj-0002");
    expect(report).not.toContain("prj-0003");
    expect(noticeDoctorChecks(evaluations)).toEqual([
      {
        name: "notice prj-0001",
        status: "warn",
        detail: "sample-move: 古い置き場を移す",
        hint: "npx specdojo notice apply --project prj-0001 --dry-run, then without --dry-run to file it as a todo",
      },
    ]);
  });

  it("returns an empty report when nothing applies", () => {
    expect(formatPendingNotices([])).toBe("");
  });
});

describe("beforeUpdateNotices / formatBeforeUpdateNotices", () => {
  const beforeUpdate: Notice = {
    ...notice,
    id: "settings-move",
    title: "設定の古いキーを移す",
    versions: { min: "0.19.0" },
    before_update: true,
    applies_when: { any: [{ config_key_present: "register_sync" }] },
    summary: "`projects.{project_id}.register_sync` が残っている。",
  };
  const legacy = { register_sync: { enabled: true } } as unknown as Partial<
    NoticeProject["project"]
  >;

  it("marks the bundled register_sync notice as one to finish before updating", () => {
    const notices = loadNotices(repositoryRoot);

    expect(notices.find((item) => item.id === "register-sync-removal-0-19")?.before_update).toBe(
      true,
    );
    expect(
      notices.find((item) => item.id === "legacy-agent-settings-0-19")?.before_update,
    ).toBeUndefined();
  });

  it("returns a notice that enters its range at the target version and still applies", () => {
    const found = beforeUpdateNotices(
      [beforeUpdate, notice],
      [project(legacy)],
      "0.18.0",
      "0.19.0",
    );

    expect(found.map((item) => item.notice.id)).toEqual(["settings-move"]);
    const text = formatBeforeUpdateNotices(found, "0.18.0", "0.19.0");
    expect(text).toContain("Migrations to finish with specdojo 0.18.0 before installing 0.19.0:");
    expect(text).toContain("== prj-0001: settings-move — 設定の古いキーを移す");
    expect(text).toContain("`projects.prj-0001.register_sync` が残っている。");
    expect(text).toContain("  1. `--project prj-0001 --dry-run` を流す。");
    expect(text).toContain("  - `exec validate --project prj-0001 --records-only` が通る。");
  });

  it("ignores notices that do not apply, are already in range, or are not before_update", () => {
    const applies = [project(legacy)];

    expect(beforeUpdateNotices([beforeUpdate], [project()], "0.18.0", "0.19.0")).toEqual([]);
    expect(beforeUpdateNotices([beforeUpdate], applies, "0.19.0", "0.19.1")).toEqual([]);
    expect(beforeUpdateNotices([beforeUpdate], applies, "0.17.0", "0.18.0")).toEqual([]);
    expect(
      beforeUpdateNotices([{ ...beforeUpdate, before_update: false }], applies, "0.18.0", "0.19.0"),
    ).toEqual([]);
    expect(formatBeforeUpdateNotices([], "0.18.0", "0.19.0")).toBe("");
  });
});

describe.each([
  ["CLI", evaluateNoticeCondition],
  ["updater", evaluateUpdaterCondition],
] as const)("files_contain (%s)", (_name, evaluate) => {
  it("matches content with placeholders, segment globs and recursive globs", () => {
    const condition = {
      files_contain: { glob: "{base_path}/**/a[0-9]?.yaml", pattern: "^needle$" },
    };
    write("docs/prj-0001/a12.yaml", "other");
    expect(evaluate(condition, project())).toBe(false);
    write("docs/prj-0001/nested/a34.yaml", "needle");
    expect(evaluate(condition, project())).toBe(true);
    expect(
      evaluate(
        { files_contain: { glob: "{project_register_path}/*", pattern: "x" } },
        project({ project_register_path: undefined }),
      ),
    ).toBe(false);
    expect(() =>
      evaluate({ files_contain: { glob: "../outside/*", pattern: "x" } }, project()),
    ).toThrow(/outside the repository/u);
  });

  it.each([".git", "node_modules", "secrets", ".env", ".env.local"])(
    "never reads excluded path %s, even when explicitly selected",
    (excluded) => {
      // These are synthetic fixtures, never user secrets.
      const relative = `docs/prj-0001/${excluded}/a.yaml`;
      write(relative, "needle");
      const read = vi.mocked(fs.readFileSync);
      read.mockClear();
      try {
        for (const glob of ["{base_path}/**/*", relative]) {
          expect(evaluate({ files_contain: { glob, pattern: "needle" } }, project())).toBe(false);
        }
        expect(read).not.toHaveBeenCalled();
      } finally {
        read.mockClear();
      }
    },
  );

  it.each([".env", ".env.local"])("never reads excluded file %s", (name) => {
    write(`docs/prj-0001/${name}`, "needle");
    const read = vi.mocked(fs.readFileSync);
    read.mockClear();
    try {
      expect(
        evaluate({ files_contain: { glob: `{base_path}/${name}`, pattern: "needle" } }, project()),
      ).toBe(false);
      expect(read).not.toHaveBeenCalled();
    } finally {
      read.mockClear();
    }
  });

  it("never reads symlink files or directories, including a fixed prefix", () => {
    write("outside/a.yaml", "needle");
    mkdirSync(path.join(dir, "docs/prj-0001"), { recursive: true });
    symlinkSync(path.join(dir, "outside"), path.join(dir, "docs/prj-0001/linked"), "dir");
    symlinkSync(path.join(dir, "outside/a.yaml"), path.join(dir, "docs/prj-0001/a.yaml"));
    const read = vi.mocked(fs.readFileSync);
    read.mockClear();
    try {
      for (const glob of [
        "{base_path}/**/*.yaml",
        "{base_path}/linked/*.yaml",
        "{base_path}/a.yaml",
      ]) {
        expect(evaluate({ files_contain: { glob, pattern: "needle" } }, project())).toBe(false);
      }
      expect(read).not.toHaveBeenCalled();
    } finally {
      read.mockClear();
    }
  });
});

describe.each([
  ["CLI", evaluateNoticeCondition],
  ["updater", evaluateUpdaterCondition],
] as const)("0.23.0 migration notices (%s)", (_name, evaluate) => {
  function applies(id: string, target: NoticeProject): boolean {
    const { all, any } = loadNotices(repositoryRoot).find((item) => item.id === id)!.applies_when;
    return all
      ? all.every((condition) => evaluate(condition, target))
      : any!.some((condition) => evaluate(condition, target));
  }

  const terms = "terms:\n  - id: tm-a\n    term: A\n    definition: a\n    status: official\n";

  it.each([
    ["no status at the root", `id: gl-a\ntype: glossary\n${terms}`, true],
    ["CRLF", `id: gl-a\ntype: "glossary" # t\n${terms}`.replaceAll("\n", "\r\n"), true],
    ["a commented status", `# x\n# status: draft\ntype: glossary\n${terms}`, true],
    ["status before type", `status: draft\ntype: glossary\n${terms}`, false],
    ["status after type", `type: glossary\nlocale: ja\nstatus: draft\n${terms}`, false],
    ["another type", `id: x\ntype: data\n${terms}`, false],
  ])("shows the glossary notice only without a root status: %s", (_case, content, expected) => {
    write("docs/ja/product/gl-a.yaml", content);

    expect(applies("glossary-status-required-0-23", project())).toBe(expected);
  });

  it.each([
    ["a list at the root", "id: a\nbased_on:\n  - prj-0001:b\n", true],
    ["a list without indentation", "id: a\nbased_on: # why\n- prj-0001:b\n", true],
    ["a flow list", "id: a\nbased_on: [b]\n", true],
    ["x-spec-meta", "openapi: 3.1.0\nx-spec-meta:\n  id: a\n\n  based_on:\n    - b\n", true],
    ["an empty list", "id: a\nbased_on: []\n", false],
    ["another nested key", "id: a\nitems:\n  based_on:\n    - b\n", false],
    ["after x-spec-meta", "x-spec-meta:\n  id: a\nitems:\n  based_on: [b]\n", false],
  ])("shows the based_on notice for %s: %#", (_case, content, expected) => {
    write("docs/prj-0001/a.yaml", content);
    const withCatalog = project({ catalog_path: "catalog" });

    expect(applies("yaml-based-on-check-0-23", withCatalog)).toBe(expected);
    expect(applies("yaml-based-on-check-0-23", project())).toBe(false);
  });
});

describe.each([
  ["CLI", evaluateNoticeCondition],
  ["updater", evaluateUpdaterCondition],
] as const)("run log migration notice (%s)", (_name, evaluate) => {
  function applies(): boolean {
    const notice = loadNotices(repositoryRoot).find(
      ({ id }) => id === "run-logs-untracked-0-23-1",
    )!;
    return notice.applies_when.all!.every((condition) => evaluate(condition, project()));
  }

  it.each([
    ["no line for the logs", "node_modules/\ndocs/**/execution/runs/job/\n", true],
    ["only the older line", "docs/**/execution/runs/**/post-integration.log\n", true],
    ["a commented line", "# docs/**/execution/runs/**/*.log\n", true],
    ["the line of config init", "dist/\r\ndocs/**/execution/runs/**/*.log\r\n", false],
  ])("depends on .gitignore: %s", (_case, gitignore, expected) => {
    write(".gitignore", gitignore);
    expect(applies()).toBe(false);
    write("docs/prj-0001/execution/runs/register/PJR-AB12/run-1/executor.log", "log\n");
    expect(applies()).toBe(expected);
  });
});

describe("modeline migration notice", () => {
  it.each([
    "# yaml-language-server: $schema=../../specdojo/schemas/v1/notice.schema.yaml\nx: 1\n",
    "# comment\r\n\r\n# yaml-language-server: $schema=docs/specdojo/schemas/v1/notice.schema.yaml\r\nx: 1",
    "\n# yaml-language-server: $schema=./specdojo/schemas/v1/a-b.schema.yaml\n",
    "# yaml-language-server: $schema=https://docs.specdojo.org/schemas/v1/notice.schema.yaml\nx: 1",
    "x: |\n# yaml-language-server: $schema=docs/specdojo/schemas/v1/notice.schema.yaml\n",
    "# yaml-language-server: $schema=custom.schema.yaml\n",
    "# yaml-language-server:\n$schema=docs/specdojo/schemas/v1/notice.schema.yaml\n",
    "# yaml-language-server: $schema=docs/specdojo/schemas/v1/notice.schema.yaml.bak\n",
  ])("matches exactly the relative leading modelines rewritten by migration: %s", (content) => {
    const migration = loadNotices(repositoryRoot).find(
      ({ id }) => id === "yaml-modeline-schema-url-0-19",
    )!;
    const condition = migration.applies_when.all!.find((condition) => condition.files_contain)!;
    write("docs/prj-0001/a.yaml", content);
    const expected =
      !content.includes("https://") &&
      rewriteSchemaModeline(content, path.join(dir, "docs/prj-0001/a.yaml")) !== content;
    expect(evaluateNoticeCondition(condition, project())).toBe(expected);
    expect(evaluateUpdaterCondition(condition, project())).toBe(expected);
  });
});
