import { Command } from "commander";
import { mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { dump, load } from "../../../src/shared/yaml.js";
import { describe, expect, it } from "vitest";
import { buildScheduleTrack } from "../../../src/schedule/build.js";
import {
  collectProjectMilestones,
  registerScheduleCommands,
  updateMilestonesFile,
  withSchemaModeline,
} from "../../../src/schedule/schedule.js";

function writeMilestoneStrategy(
  dir: string,
  track: string,
  milestoneId: string,
  projectId = "prj-test",
  status = "ready",
): string {
  const localId = `doc-${track}`;
  const catalogFile = `catalog-${track}.yaml`;
  writeFileSync(
    join(dir, catalogFile),
    dump({
      groups: [
        {
          name: track,
          deliverables: [{ local_id: localId, name: track, kind: "work", path: `${localId}.md` }],
        },
      ],
    }),
    "utf8",
  );

  const strategyFile = `sch-strategy-${track}.yaml`;
  writeFileSync(
    join(dir, strategyFile),
    dump({
      kind: "strategy",
      id: `${projectId}:sch-strategy-${track}`,
      type: "project",
      status,
      track,
      scope: {
        catalogs: [{ id: `${projectId}:catalog-${track}`, path: `/${catalogFile}` }],
        include_kinds: ["work"],
      },
      approach_rules: [{ local_ids: [localId], intent: "author-deliverable" }],
      phase_sets: {
        first: [{ id: "draft", name: "Draft", task_suffix: "010", duration_days: 1 }],
      },
      default_phase_sets: ["first"],
      owner_rules: [{ local_ids: [localId], owner: "BA" }],
      phase_gates: [
        {
          id: milestoneId,
          name: `${track} complete`,
          after_phase_sets: ["first"],
          owner: "PM",
          scope: { local_ids: [localId] },
        },
      ],
    }),
    "utf8",
  );
  return strategyFile;
}

describe("schedule command registration", () => {
  it("build コマンドを内部互換用として登録する", () => {
    const program = new Command();
    registerScheduleCommands(program);

    const schedule = program.commands.find((command) => command.name() === "schedule")!;
    const commandNames = schedule.commands.map((command) => command.name());

    expect(commandNames).toEqual(["build", "strategy"]);
    expect(
      schedule
        .createHelp()
        .visibleCommands(schedule)
        .map((command) => command.name()),
    ).not.toContain("build");
  });
});

describe("project milestone rebuild", () => {
  it("単一 track の短縮 ID への再生成で、別の旧 track の milestone 参照を変えない", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-milestone-legacy-ids-"));
    try {
      const targetTrack = "first-long-track";
      const savedTrack = "other-long-track";
      const targetPath = join(dir, writeMilestoneStrategy(dir, targetTrack, "G-FIRST-first"));
      writeMilestoneStrategy(dir, savedTrack, "G-OTHER-first");
      const legacyId = `T-${savedTrack.toUpperCase()}-doc-${savedTrack}-010`;
      writeFileSync(
        join(dir, `sch-track-${savedTrack}.yaml`),
        dump({
          kind: "track",
          track: savedTrack,
          tasks: [{ local_id: `doc-${savedTrack}`, phase_suffix: "010", depends_on: [] }],
        }),
      );
      const targetResult = buildScheduleTrack(targetPath, dir);
      const result = collectProjectMilestones(dir, dir, "prj-test", {
        strategyPath: targetPath,
        result: targetResult,
      });
      expect(result.errors).toEqual([]);
      expect(
        result.milestones.find((milestone) => milestone.id === "G-OTHER-first")?.depends_on,
      ).toEqual([legacyId]);
      expect(
        result.milestones.find((milestone) => milestone.id === "G-FIRST-first")?.depends_on,
      ).toEqual([targetResult.tasks[0].id]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("全 strategy の milestone をファイル名順に集約する", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-schedule-milestones-"));
    try {
      writeMilestoneStrategy(dir, "beta", "G-BETA-first");
      writeMilestoneStrategy(dir, "alpha", "G-ALPHA-first");

      const result = collectProjectMilestones(dir, dir, "prj-test");

      expect(result.errors).toEqual([]);
      expect(result.milestones.map((milestone) => milestone.id)).toEqual([
        "G-ALPHA-first",
        "G-BETA-first",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("既存 milestone の順序を維持して新規 track の項目を末尾へ追加する", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-schedule-milestone-order-"));
    try {
      writeMilestoneStrategy(dir, "launch", "G-LAUNCH-first");
      const initial = collectProjectMilestones(dir, dir, "prj-test");
      updateMilestonesFile(dir, "prj-test", initial.milestones, false);

      writeMilestoneStrategy(dir, "data-flow", "G-DATA-FLOW-first");
      const rebuilt = collectProjectMilestones(dir, dir, "prj-test");
      updateMilestonesFile(dir, "prj-test", rebuilt.milestones, false);
      const doc = load(readFileSync(join(dir, "sch-milestones.yaml"), "utf8")) as {
        milestones: Array<{ id: string }>;
      };

      expect(rebuilt.milestones.map((milestone) => milestone.id)).toEqual([
        "G-DATA-FLOW-first",
        "G-LAUNCH-first",
      ]);
      expect(doc.milestones.map((milestone) => milestone.id)).toEqual([
        "G-LAUNCH-first",
        "G-DATA-FLOW-first",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("削除された strategy 由来の stale milestone を再構築時に除去する", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-schedule-milestone-removal-"));
    try {
      writeMilestoneStrategy(dir, "alpha", "G-ALPHA-first");
      const betaFile = writeMilestoneStrategy(dir, "beta", "G-BETA-first");
      const initial = collectProjectMilestones(dir, dir, "prj-test");
      updateMilestonesFile(dir, "prj-test", initial.milestones, false);

      unlinkSync(join(dir, betaFile));
      const rebuilt = collectProjectMilestones(dir, dir, "prj-test");
      rebuilt.milestones[0] = {
        ...rebuilt.milestones[0],
        owner: "PO",
        tags: ["rebuilt"],
      };
      const update = updateMilestonesFile(dir, "prj-test", rebuilt.milestones, false);
      const doc = load(readFileSync(join(dir, "sch-milestones.yaml"), "utf8")) as {
        milestones: Array<{ id: string; owner: string; tags?: string[] }>;
      };

      expect(update.removed).toEqual(["G-BETA-first"]);
      expect(doc.milestones.map((milestone) => milestone.id)).toEqual(["G-ALPHA-first"]);
      expect(doc.milestones[0]).toMatchObject({ owner: "PO", tags: ["rebuilt"] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("strategy 間の milestone ID 重複をエラーにする", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-schedule-milestone-duplicate-"));
    try {
      writeMilestoneStrategy(dir, "alpha", "G-SHARED-first");
      writeMilestoneStrategy(dir, "beta", "G-SHARED-first");

      const result = collectProjectMilestones(dir, dir, "prj-test");

      expect(result.errors).toContain(
        "Duplicate milestone ID 'G-SHARED-first' generated by sch-strategy-alpha.yaml and sch-strategy-beta.yaml",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("新規 milestone 集約ファイルを draft で作成する", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-schedule-milestone-status-new-"));
    try {
      writeMilestoneStrategy(dir, "alpha", "G-ALPHA-first");
      const result = collectProjectMilestones(dir, dir, "prj-test");

      updateMilestonesFile(dir, "prj-test", result.milestones, false);
      const doc = load(readFileSync(join(dir, "sch-milestones.yaml"), "utf8")) as {
        status: string;
      };

      expect(doc.status).toBe("draft");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    ["ready", "draft"],
    ["draft", "ready"],
    ["deprecated", "ready"],
  ])(
    "既存 milestone 集約ファイルの status=%s を strategy status=%s の再構築でも保持する",
    (status, strategyStatus) => {
      const dir = mkdtempSync(join(tmpdir(), "specdojo-schedule-milestone-status-existing-"));
      try {
        writeMilestoneStrategy(dir, "alpha", "G-ALPHA-first", "prj-test", strategyStatus);
        writeFileSync(
          join(dir, "sch-milestones.yaml"),
          dump({
            kind: "milestones",
            id: "prj-test:sch-milestones",
            type: "project",
            status,
            version: 1,
            project_id: "prj-test",
            settings: {},
            milestones: [],
          }),
          "utf8",
        );
        const result = collectProjectMilestones(dir, dir, "prj-test");

        updateMilestonesFile(dir, "prj-test", result.milestones, false);
        const doc = load(readFileSync(join(dir, "sch-milestones.yaml"), "utf8")) as {
          status: string;
        };

        expect(doc.status).toBe(status);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );

  it("別 strategy が不正なら不完全な集約結果を成功扱いしない", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-schedule-milestone-invalid-"));
    try {
      writeMilestoneStrategy(dir, "alpha", "G-ALPHA-first");
      writeFileSync(join(dir, "sch-strategy-broken.yaml"), "track: broken\n", "utf8");

      const result = collectProjectMilestones(dir, dir, "prj-test");

      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toContain("sch-strategy-broken.yaml");
      expect(result.errors[0]).toContain("missing required fields");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("schedule output schema modeline", () => {
  it("prepends a modeline that resolves to the schema from the output directory", () => {
    const outFile = resolve("docs/ja/projects/prj-0001/schedule/sch-track-launch.yaml");

    const actual = withSchemaModeline(
      outFile,
      "docs/specdojo/schemas/v1/sch-track.schema.yaml",
      "kind: track\n",
    );

    expect(actual).toBe(
      "# yaml-language-server: $schema=../../../../specdojo/schemas/v1/sch-track.schema.yaml\nkind: track\n",
    );
  });

  it("keeps the milestones modeline when the file is created and rebuilt", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-schedule-milestone-modeline-"));
    try {
      writeMilestoneStrategy(dir, "launch", "G-LAUNCH-first");
      const initial = collectProjectMilestones(dir, dir, "prj-test");
      updateMilestonesFile(dir, "prj-test", initial.milestones, false);
      const created = readFileSync(join(dir, "sch-milestones.yaml"), "utf8");

      writeMilestoneStrategy(dir, "data-flow", "G-DATA-FLOW-first");
      const rebuilt = collectProjectMilestones(dir, dir, "prj-test");
      updateMilestonesFile(dir, "prj-test", rebuilt.milestones, false);
      const updated = readFileSync(join(dir, "sch-milestones.yaml"), "utf8");

      const schemaPath = resolve("docs/specdojo/schemas/v1/sch-milestones.schema.yaml");
      const firstLine = (content: string): string => content.split("\n")[0] ?? "";
      const schemaRef = firstLine(updated).replace("# yaml-language-server: $schema=", "");
      expect(firstLine(created)).toBe(firstLine(updated));
      expect(firstLine(updated)).toMatch(
        /^# yaml-language-server: \$schema=\S+sch-milestones\.schema\.yaml$/,
      );
      expect(resolve(dirname(join(dir, "sch-milestones.yaml")), schemaRef)).toBe(schemaPath);
      expect(updated.match(/yaml-language-server/g)).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
