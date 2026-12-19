import { describe, expect, it } from "vitest";
import type { Notice, NoticeProject } from "../../../packages/update/src/notices.js";
import { buildPlan, formatPlan } from "../../../packages/update/src/plan.js";

const install = [{ command: "npm", args: ["install", "--save-dev", "specdojo@^0.19.0"] }];

const migration: Notice = {
  id: "a-migration",
  title: "{project_id} を移す",
  versions: { min: "0.19.0" },
  before_update: true,
  applies_when: { any: [{ config_key_present: "old" }] },
  summary: "`{project_id}` の古い設定",
  steps: [
    { when: "before_install", manual: "{project_id} の全員と時刻を合わせる" },
    {
      when: "before_install",
      version: "installed",
      run: ["register", "branch-merge", "--project", "{project_id}"],
    },
    { when: "before_install", edit_config: [{ move: { from: "old", to: "new" } }] },
    {
      when: "after_install",
      version: "target",
      description: "確かめる",
      run: ["doctor", "--project", "{project_id}"],
    },
    { when: "after_install", manual: "commit する" },
  ],
  verification: ["`{project_id}` が読める"],
};

const legacy: Notice = {
  id: "b-legacy",
  title: "古いお知らせ",
  versions: { min: "0.15.0" },
  applies_when: { any: [{ path_exists: "x" }] },
  summary: "s",
  steps: [{ when: "after_install", manual: "手で移す" }],
  verification: ["v"],
};

const future: Notice = { ...legacy, id: "c-future", versions: { min: "0.20.0" } };

function project(projectId: string): NoticeProject {
  return { repoRoot: "/repo", projectId, project: {} };
}

const always = (): boolean => true;

describe("buildPlan", () => {
  it("orders steps: before installing, settings, install, after installing, distributed files", () => {
    const plan = buildPlan({
      notices: [migration, legacy, future],
      projects: [project("p1"), project("p2")],
      currentVersion: "0.18.0",
      targetVersion: "0.19.0",
      installCommands: install,
      applies: always,
    });

    expect(plan.blocked).toEqual([]);
    expect(plan.updating).toBe(true);
    expect(plan.steps.map((step) => `${step.phase} ${step.id}`)).toEqual([
      "before_install p1:a-migration#1",
      "before_install p1:a-migration#2",
      "before_install p2:a-migration#1",
      "before_install p2:a-migration#2",
      "config p1:a-migration#3",
      "config p2:a-migration#3",
      "install install",
      "after_install p1:a-migration#4",
      "after_install p1:a-migration#5",
      "after_install p1:b-legacy#1",
      "after_install p2:a-migration#4",
      "after_install p2:a-migration#5",
      "after_install p2:b-legacy#1",
      "after_install distributed-files",
    ]);
    expect(plan.steps[1]).toMatchObject({
      kind: "run",
      args: ["register", "branch-merge", "--project", "p1"],
    });
    expect(plan.steps[0]).toMatchObject({ kind: "manual", text: "p1 の全員と時刻を合わせる" });
    expect(plan.steps.at(-1)).toMatchObject({ kind: "files", args: ["update", "--files-only"] });
    expect(plan.notices.map((notice) => `${notice.projectId}:${notice.noticeId}`)).toEqual([
      "p1:a-migration",
      "p1:b-legacy",
      "p2:a-migration",
      "p2:b-legacy",
    ]);
    expect(plan.notices[0]?.verification).toEqual(["`p1` が読める"]);
  });

  it("leaves out notices that do not apply and the install when the version does not change", () => {
    const plan = buildPlan({
      notices: [migration, legacy],
      projects: [project("p1")],
      currentVersion: "0.19.0",
      targetVersion: "0.19.0",
      installCommands: [],
      applies: (notice) => notice.id === "b-legacy",
    });

    expect(plan.updating).toBe(false);
    expect(plan.steps.map((step) => step.id)).toEqual(["p1:b-legacy#1", "distributed-files"]);
  });

  it("blocks a before_update notice that is already in range at the installed version", () => {
    const plan = buildPlan({
      notices: [migration],
      projects: [project("p1")],
      currentVersion: "0.19.0",
      targetVersion: "0.19.1",
      installCommands: install,
      applies: always,
    });

    expect(plan.blocked).toEqual([
      expect.stringContaining(
        "p1: a-migration must be finished with a specdojo version older than 0.19.0, but 0.19.0 is installed",
      ),
    ]);
    expect(formatPlan(plan)).toContain("Cannot run this plan:");
  });

  it("blocks a run step whose arguments cannot be filled from the settings", () => {
    const plan = buildPlan({
      notices: [
        {
          ...legacy,
          steps: [
            {
              when: "after_install",
              version: "target",
              run: ["notice", "list", "{project_register_path}"],
            },
          ],
        },
      ],
      projects: [project("p1")],
      currentVersion: "0.18.0",
      targetVersion: "0.19.0",
      installCommands: install,
      applies: always,
    });

    expect(plan.blocked).toEqual([
      "p1:b-legacy#1: cannot fill the arguments of run (notice list {project_register_path}) from the project's settings.",
    ]);
  });
});

describe("formatPlan", () => {
  it("shows the phases, the step ids, and how to confirm steps done by hand", () => {
    const text = formatPlan(
      buildPlan({
        notices: [migration],
        projects: [project("p1")],
        currentVersion: "0.18.0",
        targetVersion: "0.19.0",
        installCommands: install,
        applies: always,
      }),
    );

    expect(text).toContain("Update plan: specdojo 0.18.0 -> 0.19.0");
    expect(text).toContain("  - p1: a-migration — p1 を移す");
    expect(text).toContain("Before installing (with specdojo 0.18.0):");
    expect(text).toContain(
      "  2. [p1:a-migration#2] run: npx specdojo register branch-merge --project p1",
    );
    expect(text).toContain("Rewrite the settings:");
    expect(text).toContain(
      "  3. [p1:a-migration#3] edit .specdojo/specdojo.config.json projects.p1: move old -> new",
    );
    expect(text).toContain("  4. install: npm install --save-dev specdojo@^0.19.0");
    expect(text).toContain("After installing (with specdojo 0.19.0):");
    expect(text).toContain(
      "  5. [p1:a-migration#4] run: npx specdojo doctor --project p1 — 確かめる",
    );
    expect(text).toContain("  6. [p1:a-migration#5] by hand (not run): commit する");
    expect(text).toContain("  7. check the distributed files: npx specdojo update --files-only");
    expect(text).toContain("--done p1:a-migration#1");
  });
});
