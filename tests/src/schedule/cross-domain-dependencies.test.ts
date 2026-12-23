import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildScheduleTrack, type BuildResult } from "../../../src/schedule/build.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { dump } from "../../../src/shared/yaml.js";

let root: string;

function writeCatalog(domain: string, localIds: string[]): void {
  const deliverables = localIds.map((id) => ({
    local_id: id,
    name: id,
    kind: "work",
    path: `${id}.md`,
  }));
  writeFileSync(
    join(root, `catalog/dct-${domain}.yaml`),
    dump({ domain, groups: [{ name: domain, deliverables }] }),
  );
}

function build(
  dependency: { dependent: string; requires: string },
  options: { completed?: string[]; locale?: OutputLocale } = {},
): BuildResult {
  const path = join(root, "schedule/sch-strategy-main.yaml");
  const localIds = ["first", "second"];
  const completed = (options.completed ?? []).map((id) => ({ local_id: id }));
  writeFileSync(
    path,
    dump({
      kind: "strategy",
      id: "prj-0001:sch-strategy-main",
      type: "project",
      status: "draft",
      track: "main",
      scope: {
        catalogs: [
          { id: "prj-0001:dct-main", path: "/catalog/dct-main.yaml", local_ids: localIds },
        ],
        include_kinds: ["work"],
      },
      phase_sets: { draft: [{ id: "draft", name: "Draft", task_suffix: "010", duration_days: 1 }] },
      default_phase_sets: ["draft"],
      owner_rules: [{ local_ids: localIds, owner: "ARC" }],
      cross_domain_dependencies: [dependency],
      initial_state: { completed_deliverables: completed },
    }),
  );
  return buildScheduleTrack(path, root, undefined, true, options.locale);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-cross-domain-"));
  mkdirSync(join(root, "catalog"));
  mkdirSync(join(root, "schedule"));
  writeCatalog("main", ["first", "second", "finished"]);
  writeCatalog("other", ["elsewhere"]);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("cross_domain_dependencies of a schedule strategy", () => {
  it("adds a dependency between deliverables of the track", () => {
    const result = build({ dependent: "first", requires: "second" });

    expect(result.errors).toEqual([]);
    expect(result.tasks.find((task) => task.local_id === "first")?.depends_on).toEqual([
      "T-MAIN-second-010",
    ]);
  });

  it.each([
    { field: "dependent", dependency: { dependent: "frist", requires: "second" }, id: "frist" },
    { field: "requires", dependency: { dependent: "first", requires: "secnod" }, id: "secnod" },
  ])("rejects a misspelled $field and generates no task", ({ field, dependency, id }) => {
    const result = build(dependency);

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain(`cross_domain_dependencies[0].${field}`);
    expect(result.errors[0]).toContain(`'${id}'`);
    expect(result.tasks).toEqual([]);
  });

  it("writes the error in the output language", () => {
    const dependency = { dependent: "first", requires: "secnod" };

    expect(build(dependency, { locale: "ja" }).errors[0]).toContain("どのカタログにもありません");
    expect(build(dependency, { locale: "en" }).errors[0]).toContain("is not in any catalog");
  });

  it("accepts a deliverable of another track and warns that this track does not wait for it", () => {
    const result = build({ dependent: "first", requires: "elsewhere" });

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([expect.stringContaining("'elsewhere'")]);
    expect(result.tasks).toHaveLength(2);
  });

  it("accepts a completed deliverable that was taken out of the scope", () => {
    const result = build({ dependent: "first", requires: "finished" }, { completed: ["finished"] });

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it("names an unreadable catalog that may define the missing deliverable", () => {
    writeFileSync(join(root, "catalog/dct-other.yaml"), "<<<<<<< HEAD\ngroups: [\n");

    const result = build({ dependent: "first", requires: "elsewhere" });

    expect(result.errors[0]).toContain("dct-other.yaml");
  });
});
