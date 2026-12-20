import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  evaluateCondition,
  expandNoticeText,
  loadNotices,
  noticeProblems,
  normalizeSteps,
  type NoticeProject,
  type RawNotice,
} from "../../../packages/update/src/notices.js";

const repositoryRoot = path.resolve(import.meta.dirname, "../../..");

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "specdojo-update-notices-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function write(relPath: string, content: string): void {
  const filePath = path.join(dir, ...relPath.split("/"));
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

const legacy: RawNotice = {
  id: "legacy",
  title: "t",
  versions: { min: "0.1.0" },
  applies_when: { any: [{ path_exists: "a" }] },
  summary: "s",
  steps: ["first", "second"],
  verification: ["v"],
};

describe("normalizeSteps (backward compatibility)", () => {
  it("reads string steps as manual steps after installing", () => {
    expect(normalizeSteps(legacy)).toEqual([
      { when: "after_install", manual: "first" },
      { when: "after_install", manual: "second" },
    ]);
  });

  it("reads string steps of a before_update notice as manual steps before installing", () => {
    expect(normalizeSteps({ ...legacy, before_update: true, steps: ["x"] })).toEqual([
      { when: "before_install", manual: "x" },
    ]);
  });

  it("keeps step objects as they are", () => {
    const step = { when: "after_install" as const, version: "target" as const, run: ["doctor"] };
    expect(normalizeSteps({ ...legacy, steps: ["x", step] })[1]).toBe(step);
  });
});

describe("noticeProblems", () => {
  it("accepts string steps and well-formed step objects", () => {
    expect(
      noticeProblems({
        ...legacy,
        steps: [
          "by hand",
          { when: "before_install", version: "installed", run: ["register", "branch-merge"] },
          { when: "before_install", edit_config: [{ move: { from: "a.b", to: "c.d" } }] },
          { when: "after_install", manual: "m" },
        ],
      }),
    ).toEqual([]);
  });

  it("rejects steps with no kind, two kinds, or a version that does not fit the phase", () => {
    const problems = noticeProblems({
      ...legacy,
      steps: [
        { when: "before_install" },
        { when: "before_install", manual: "m", run: ["x"] },
        { when: "before_install", version: "target", run: ["x"] },
        { when: "after_install", run: ["x"] },
        { when: "after_install", edit_config: [{ delete: "a" }] },
        { when: "before_install", edit_config: [{ set: { a: 1 } }] },
        { when: "later", manual: "m" },
      ],
    });

    expect(problems).toEqual([
      "/steps/0 must have exactly one of run, edit_config, manual",
      "/steps/1 must have exactly one of run, edit_config, manual",
      "/steps/2 a before_install step runs with the installed version",
      "/steps/3 a run step needs version",
      "/steps/4 edit_config runs before_install",
      "/steps/5 edit_config[0] unknown operation set",
      "/steps/6 when must be before_install or after_install",
    ]);
  });
});

describe("loadNotices", () => {
  it("loads the bundled notices, the register_sync one in the step form", () => {
    const notices = loadNotices(repositoryRoot);
    const registerSync = notices.find((notice) => notice.id === "register-sync-removal-0-19");

    expect(registerSync?.steps.map((step) => step.run ?? step.edit_config ?? "manual")).toEqual([
      "manual",
      ["register", "branch-merge", "--project", "{project_id}"],
      "manual",
      [
        {
          require_missing: expect.objectContaining({ key: "register_sync.branch" }),
        },
        { move: { from: "register_sync.enabled", to: "sync.enabled" } },
        { move: { from: "register_sync.remote", to: "sync.remote" } },
        { delete: "register_sync" },
      ],
      ["register", "branch-push", "--project", "{project_id}", "--dry-run"],
      "manual",
    ]);
    expect(registerSync?.steps[1]).toMatchObject({ when: "before_install", version: "installed" });
    expect(registerSync?.steps[4]).toMatchObject({ when: "after_install", version: "target" });
    // 文字列の段のお知らせは、入れた後に人が行う段として読む。
    const records = notices.find((notice) => notice.id === "records-migration-0-15");
    expect(records?.steps.every((step) => step.when === "after_install" && step.manual)).toBe(true);
  });

  it("rejects an invalid notice and a notice whose id differs from the file name", () => {
    write("templates/notices/bad.yaml", "id: bad\ntitle: t\n");
    write(
      "templates/notices/other.yaml",
      [
        "id: sample",
        "title: t",
        "versions: { min: '0.1.0' }",
        "applies_when: { any: [{ path_exists: a }] }",
        "summary: s",
        "steps: [s]",
        "verification: [v]",
        "",
      ].join("\n"),
    );

    expect(() => loadNotices(dir)).toThrow(/bad\.yaml: \/versions is invalid/u);
    expect(() => loadNotices(dir)).toThrow(/id "sample" must match the file name/u);
  });

  it("returns no notices when the package has none", () => {
    expect(loadNotices(dir)).toEqual([]);
  });
});

describe("conditions and placeholders", () => {
  function project(settings: Record<string, unknown>): NoticeProject {
    return { repoRoot: dir, projectId: "prj-0001", project: settings };
  }

  it("expands project values and leaves unresolved values undefined", () => {
    const settings = project({ base_path: "docs/p", project_register_path: "reg" });

    expect(
      expandNoticeText("{project_id} {execution_path} {project_register_path}", settings),
    ).toBe("prj-0001 docs/p/execution docs/p/reg");
    expect(expandNoticeText("{project_register_path}", project({}))).toBeUndefined();
  });

  it("evaluates config keys, paths, and globs like the main CLI", () => {
    write("docs/p/execution/exec/plans/a.md", "x");
    const settings = project({ base_path: "docs/p", register_sync: { enabled: true } });

    expect(evaluateCondition({ config_key_present: "register_sync" }, settings)).toBe(true);
    expect(evaluateCondition({ config_key_missing: "sync.enabled" }, settings)).toBe(true);
    expect(evaluateCondition({ dir_has_files: "{execution_path}/exec" }, settings)).toBe(true);
    expect(evaluateCondition({ dir_has_direct_files: "{execution_path}/exec" }, settings)).toBe(
      false,
    );
    expect(evaluateCondition({ files_match: "{execution_path}/**/*.md" }, settings)).toBe(true);
    expect(() => evaluateCondition({ path_exists: "../outside" }, settings)).toThrow(
      /outside the repository/u,
    );
  });
});

describe("files_contain validation", () => {
  it.each([
    {},
    { glob: "**/*" },
    { glob: "**/*", pattern: "" },
    { glob: "../outside", pattern: "x" },
    { glob: "/outside", pattern: "x" },
    { glob: "**/*", pattern: "[" },
    { glob: "**/*", pattern: "x", command: "x" },
  ])("rejects malformed content conditions: %j", (files_contain) => {
    expect(
      noticeProblems({ ...legacy, applies_when: { any: [{ files_contain }] } }).join(" "),
    ).toContain("files_contain");
  });
  it("accepts a content condition", () => {
    expect(
      noticeProblems({
        ...legacy,
        applies_when: {
          any: [{ files_contain: { glob: "{base_path}/**/*.yaml", pattern: "^#" } }],
        },
      }),
    ).toEqual([]);
  });
});
