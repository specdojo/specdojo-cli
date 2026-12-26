import Ajv2020Module from "ajv/dist/2020.js";
import { load } from "../../../src/shared/yaml.js";
import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  discoverGradeTargets,
  isGradeRubricOutdated,
  resolveGradeSourceHashes,
} from "../../../src/grade/grade.js";
import {
  gradeContentHash,
  resolveGradeResultsDirectory,
  gradeResultPath,
} from "../../../src/grade/result.js";
import { writeGradeResult } from "../../../src/grade/result.js";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";

const sourceHashSchema = (
  load(readFileSync("docs/specdojo/schemas/v1/grade-result.schema.yaml", "utf8")) as {
    properties: { source_hashes: object };
  }
).properties.source_hashes;
const validateSourceHashes = new Ajv2020Module.default({ strict: false }).compile(sourceHashSchema);

describe("grade triggers", () => {
  let rootDir: string;
  let executionPath: string;

  beforeEach(() => {
    rootDir = join(tmpdir(), "specdojo-test-" + randomBytes(4).toString("hex"));
    executionPath = join(rootDir, "docs/ja/projects/prj-0001/execution");
    mkdirSync(join(rootDir, "docs/ja/specdojo/rulebooks"), { recursive: true });
    mkdirSync(join(rootDir, "docs/ja/specdojo/recipes"), { recursive: true });
    mkdirSync(join(rootDir, "docs/ja/projects/prj-0001/010-deliverables-catalog"), {
      recursive: true,
    });
    mkdirSync(join(rootDir, "docs/ja/projects/prj-0001/schedule"), { recursive: true });
    mkdirSync(executionPath, { recursive: true });

    // Grade results resolve configuration from the supplied fixture root.
    mkdirSync(join(rootDir, ".specdojo"), { recursive: true });
    writeFileSync(
      join(rootDir, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "prj-0001",
        projects: {
          "prj-0001": {
            base_path: "docs/ja/projects/prj-0001",
            catalog_path: "010-deliverables-catalog",
            schedule_path: "schedule",
            execution_path: "execution",
            members_path: "030-project-management/pm-members.yaml",
            viewpoints_path: "030-project-management/pm-review-viewpoints.yaml",
          },
        },
      }),
    );

    // Rulebook
    writeFileSync(
      join(rootDir, "docs/ja/specdojo/rulebooks/pjr-rulebook.md"),
      "---\nspecdojo:\n  id: specdojo:pjr-rulebook\n---\nbody\n",
    );

    // Recipe Kata
    writeFileSync(
      join(rootDir, "docs/ja/specdojo/recipes/my-recipe.md"),
      "---\nspecdojo:\n  id: specdojo:my-recipe\n  rulebook: specdojo:pjr-rulebook\n---\nbody\n",
    );

    // Unreviewed Kata
    writeFileSync(
      join(rootDir, "docs/ja/specdojo/recipes/unreviewed-recipe.md"),
      "---\nspecdojo:\n  id: specdojo:unreviewed-recipe\n  rulebook: specdojo:other-rulebook\n---\nbody\n",
    );

    // Catalog
    writeFileSync(
      join(rootDir, "docs/ja/projects/prj-0001/010-deliverables-catalog/dct-test.yaml"),
      "version: 1\nproject_id: prj-0001\nbase_path: docs/ja/projects/prj-0001/controls\ngroups:\n  - id: g1\n    deliverables:\n      - local_id: doc-a\n        path: doc-a.md\n        depends_on: [doc-b]\n      - local_id: doc-b\n        path: doc-b.md\n      - local_id: doc-c\n        path: doc-c.md\n",
    );

    // Deliverables
    mkdirSync(join(rootDir, "docs/ja/projects/prj-0001/controls"), { recursive: true });
    writeFileSync(
      join(rootDir, "docs/ja/projects/prj-0001/controls/doc-a.md"),
      "---\nspecdojo:\n  id: prj-0001:doc-a\n---\nbody\n",
    );
    writeFileSync(
      join(rootDir, "docs/ja/projects/prj-0001/controls/doc-b.md"),
      "---\nspecdojo:\n  id: prj-0001:doc-b\n---\nbody\n",
    );
    writeFileSync(
      join(rootDir, "docs/ja/projects/prj-0001/controls/doc-c.md"),
      "---\nspecdojo:\n  id: prj-0001:doc-c\n---\nbody\n",
    );

    // Schedule
    writeFileSync(
      join(rootDir, "docs/ja/projects/prj-0001/schedule/sch-track-test.yaml"),
      'kind: track\nid: prj-0001:sch-track-test\ntrack: test\ntasks:\n  - local_id: my-recipe\n    phase_id: recipe-consolidate\n    phase_suffix: "10"\n  - local_id: doc-a\n    phase_id: review\n    phase_suffix: "20"\n  - local_id: doc-b\n    phase_id: review\n    phase_suffix: "30"\n',
    );
  });

  afterEach(() => {
    rmSync(rootDir, { recursive: true, force: true });
  });

  async function writeDeliverableResult(
    localId: string,
    fields: {
      gradedAt?: number;
      contentHash?: string;
      sourceHashes?: Record<string, string>;
      rubric?: string;
    },
  ): Promise<void> {
    await writeGradeResult(
      gradeResultPath(resolveGradeResultsDirectory("prj-0001", rootDir), `prj-0001:${localId}`),
      {
        version: 1,
        document: `prj-0001:${localId}`,
        path: `docs/ja/projects/prj-0001/controls/${localId}.md`,
        target: "deliverable",
        rubric: fields.rubric ?? "r1",
        verdict: "pass",
        score: 100,
        graded_at: new Date(fields.gradedAt ?? 1000).toISOString(),
        graded_by: "executor",
        content_hash: fields.contentHash ?? "hash",
        ...(fields.sourceHashes ? { source_hashes: fields.sourceHashes } : {}),
        categories: {},
        viewpoints: {},
        finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
        findings: [],
      },
    );
  }

  function deliverableHash(localId: string): string {
    return gradeContentHash(
      readFileSync(join(rootDir, `docs/ja/projects/prj-0001/controls/${localId}.md`), "utf8"),
    );
  }

  const docAPath = () => join(rootDir, "docs/ja/projects/prj-0001/controls/doc-a.md");

  it("selects a deliverable whose dependency content differs from the recorded hash", async () => {
    await writeDeliverableResult("doc-a", { sourceHashes: { "dependency:doc-b": "0".repeat(64) } });

    const targets = discoverGradeTargets(
      { target: "deliverable", project: "prj-0001", dependencyChanged: true },
      rootDir,
    );

    expect(targets).toEqual([docAPath()]);
  });

  it("selects a deliverable whose result predates dependency hash tracking", async () => {
    await writeDeliverableResult("doc-a", {});

    const targets = discoverGradeTargets(
      { target: "deliverable", project: "prj-0001", dependencyChanged: true },
      rootDir,
    );

    expect(targets).toEqual([docAPath()]);
  });

  it("does not select a deliverable when only the dependency was re-graded", async () => {
    await writeDeliverableResult("doc-a", {
      gradedAt: 1000,
      sourceHashes: { "dependency:doc-b": deliverableHash("doc-b") },
    });
    await writeDeliverableResult("doc-b", { gradedAt: 2000 });

    const targets = discoverGradeTargets(
      { target: "deliverable", project: "prj-0001", dependencyChanged: true },
      rootDir,
    );

    expect(targets).not.toContain(docAPath());
  });

  describe("changed-only with comparison sources", () => {
    const viewpointsPath = () =>
      join(rootDir, "docs/ja/projects/prj-0001/030-project-management/pm-review-viewpoints.yaml");
    const membersPath = () =>
      join(rootDir, "docs/ja/projects/prj-0001/030-project-management/pm-members.yaml");

    beforeEach(() => {
      mkdirSync(join(rootDir, "docs/ja/projects/prj-0001/030-project-management"), {
        recursive: true,
      });
      writeFileSync(
        viewpointsPath(),
        [
          "id: prj-0001:pm-review-viewpoints",
          "viewpoints:",
          "  - id: vp-arc-cross-document-consistency",
          "    role: ARC",
          "    category: consistency",
          "    title: 成果物間整合",
          "    check: 突き合わせる",
          "    evidence: 突き合わせ先",
          "    default_severity: major",
          "    evaluation: referential",
          "    grade_targets: [deliverable]",
          "    comparison_sources: [catalog-entry, dependencies, members]",
          "",
        ].join("\n"),
      );
      writeFileSync(membersPath(), "members: []\n");
    });

    it("accepts every comparison and dependency key written by the CLI", () => {
      const viewpointsPath = join(
        rootDir,
        "docs/ja/projects/prj-0001/030-project-management/pm-review-viewpoints.yaml",
      );
      writeFileSync(
        viewpointsPath,
        readFileSync(viewpointsPath, "utf8").replace(
          "[catalog-entry, dependencies, members]",
          "[catalog-entry, dependencies, schedule, members, roles, deliverable:doc-c]",
        ),
      );
      const hashes = resolveGradeSourceHashes(
        { path: docAPath(), target: "deliverable", project: "prj-0001" },
        rootDir,
      );
      expect(Object.keys(hashes).sort()).toEqual([
        "catalog-entry",
        "deliverable:doc-c",
        "dependency:doc-b",
        "members",
        "roles",
        "schedule",
        "viewpoints",
      ]);
      expect(validateSourceHashes(hashes), JSON.stringify(validateSourceHashes.errors)).toBe(true);
      expect(validateSourceHashes({ "unknown-source": "a".repeat(64) })).toBe(false);
      expect(validateSourceHashes({ schedule: "invalid" })).toBe(false);
    });

    const catalogPath = () =>
      join(rootDir, "docs/ja/projects/prj-0001/010-deliverables-catalog/dct-test.yaml");

    async function recordGradeWithCurrentSources(): Promise<void> {
      await writeDeliverableResult("doc-a", {
        contentHash: deliverableHash("doc-a"),
        sourceHashes: resolveGradeSourceHashes(
          { path: docAPath(), target: "deliverable", project: "prj-0001" },
          rootDir,
        ),
      });
    }

    function changedOnlyTargets(): string[] {
      return discoverGradeTargets(
        { target: "deliverable", project: "prj-0001", changedOnly: true },
        rootDir,
      );
    }

    it("records the declared sources and the resolvable dependencies", () => {
      const hashes = resolveGradeSourceHashes(
        { path: docAPath(), target: "deliverable", project: "prj-0001" },
        rootDir,
      );

      expect(Object.keys(hashes)).toEqual([
        "catalog-entry",
        "dependency:doc-b",
        "members",
        "viewpoints",
      ]);
      expect(hashes["dependency:doc-b"]).toBe(deliverableHash("doc-b"));
      expect(hashes.members).toBe(gradeContentHash(readFileSync(membersPath(), "utf8")));
    });

    it("does not select a deliverable whose content and sources are unchanged", async () => {
      await recordGradeWithCurrentSources();

      expect(changedOnlyTargets()).not.toContain(docAPath());
    });

    it("selects a graded deliverable whose result has no source hashes", async () => {
      await writeDeliverableResult("doc-a", { contentHash: deliverableHash("doc-a") });

      expect(changedOnlyTargets()).toContain(docAPath());
    });

    it("selects an unchanged deliverable when a member definition changes", async () => {
      await recordGradeWithCurrentSources();

      writeFileSync(membersPath(), "members:\n  - nickname: new-member\n");

      expect(changedOnlyTargets()).toContain(docAPath());
    });

    it("selects an unchanged deliverable when a dependency changes", async () => {
      await recordGradeWithCurrentSources();

      const dependency = join(rootDir, "docs/ja/projects/prj-0001/controls/doc-b.md");
      writeFileSync(dependency, `${readFileSync(dependency, "utf8")}changed\n`);

      expect(changedOnlyTargets()).toContain(docAPath());
    });

    it("selects a deliverable only when its own catalog entry changes", async () => {
      await recordGradeWithCurrentSources();

      writeFileSync(
        catalogPath(),
        readFileSync(catalogPath(), "utf8").replace(
          "      - local_id: doc-c\n        path: doc-c.md\n",
          "      - local_id: doc-c\n        path: doc-c.md\n        depends_on: [doc-b]\n",
        ),
      );
      expect(changedOnlyTargets()).not.toContain(docAPath());

      writeFileSync(
        catalogPath(),
        readFileSync(catalogPath(), "utf8").replace(
          "        depends_on: [doc-b]\n      - local_id: doc-b",
          "        depends_on: [doc-b, doc-c]\n      - local_id: doc-b",
        ),
      );
      expect(changedOnlyTargets()).toContain(docAPath());
    });
  });

  describe("rubric-outdated", () => {
    const viewpointsDirectory = () =>
      join(rootDir, "docs/ja/projects/prj-0001/030-project-management");

    function writeViewpoints(rubricId: string | undefined): void {
      mkdirSync(viewpointsDirectory(), { recursive: true });
      writeFileSync(
        join(viewpointsDirectory(), "pm-review-viewpoints.yaml"),
        [
          "id: prj-0001:pm-review-viewpoints",
          "viewpoints: []",
          ...(rubricId === undefined
            ? []
            : ["grade_rubric:", `  id: ${rubricId}`, "  pass_score: 75", "  levels: []"]),
          "",
        ].join("\n"),
      );
    }

    function rubricOutdatedTargets(): string[] {
      return discoverGradeTargets(
        { target: "deliverable", project: "prj-0001", rubricOutdated: true },
        rootDir,
      );
    }

    const controlsPath = (localId: string) =>
      join(rootDir, `docs/ja/projects/prj-0001/controls/${localId}.md`);

    it("selects results graded with an older rubric or without a rubric record", async () => {
      writeViewpoints("grade-rubric-v2");
      await writeDeliverableResult("doc-a", { rubric: "grade-rubric-v2" });
      await writeDeliverableResult("doc-b", { rubric: "grade-rubric-v1" });
      await writeDeliverableResult("doc-c", { rubric: "" });

      expect(rubricOutdatedTargets()).toEqual([controlsPath("doc-b"), controlsPath("doc-c")]);
    });

    it("does not select documents without a stored grade", async () => {
      writeViewpoints("grade-rubric-v2");
      await writeDeliverableResult("doc-b", { rubric: "grade-rubric-v1" });

      expect(rubricOutdatedTargets()).toEqual([controlsPath("doc-b")]);
    });

    it("fails with context when the current rubric id cannot be resolved", () => {
      writeViewpoints(undefined);

      expect(() => rubricOutdatedTargets()).toThrow(/--rubric-outdated requires grade_rubric\.id/);
    });

    it("rejects combining with --ungraded", () => {
      writeViewpoints("grade-rubric-v2");

      expect(() =>
        discoverGradeTargets(
          { target: "deliverable", project: "prj-0001", rubricOutdated: true, ungraded: true },
          rootDir,
        ),
      ).toThrow(/--ungraded cannot be combined with --rubric-outdated/);
    });
  });

  describe("framework documents selected by type (PJR-BAYZ)", () => {
    const controlsPath = (name: string) =>
      join(rootDir, `docs/ja/projects/prj-0001/controls/${name}.md`);
    const standardPath = () =>
      join(rootDir, "docs/ja/specdojo/standards/guide-authoring-standard.md");

    function writeDocument(localId: string, type: string, status = "draft"): void {
      writeFileSync(
        controlsPath(localId),
        `---\nspecdojo:\n  id: prj-0001:${localId}\n  type: ${type}\n  status: ${status}\n---\n\n# ${localId}\n`,
      );
    }

    beforeEach(() => {
      writeFileSync(
        join(rootDir, "docs/ja/projects/prj-0001/010-deliverables-catalog/dct-test.yaml"),
        [
          "version: 1",
          "project_id: prj-0001",
          "base_path: docs/ja/projects/prj-0001/controls",
          "groups:",
          "  - id: g1",
          "    deliverables:",
          ...["doc-a", "guide-a", "guide-b", "guide-old", "standard-a", "instructions"].flatMap(
            (localId) => [`      - local_id: ${localId}`, `        path: ${localId}.md`],
          ),
          "",
        ].join("\n"),
      );
      writeDocument("guide-a", "guide");
      writeDocument("guide-b", "guide");
      writeDocument("guide-old", "guide", "deprecated");
      writeDocument("standard-a", "standard");
      // カタログに載せた、SpecDojo のメタ情報を持たない文書（typescript.instructions.md など）。
      writeFileSync(controlsPath("instructions"), "---\napplyTo: '**/*.ts'\n---\n\n# Rules\n");
      mkdirSync(join(rootDir, "docs/ja/specdojo/standards"), { recursive: true });
      writeFileSync(
        standardPath(),
        "---\nspecdojo:\n  id: specdojo:guide-authoring-standard\n  type: standard\n---\n\n# v1\n",
      );
    });

    async function recordGuideGrade(localId: string, withSourceHashes = true): Promise<void> {
      await writeDeliverableResult(localId, {
        contentHash: deliverableHash(localId),
        ...(withSourceHashes
          ? {
              sourceHashes: resolveGradeSourceHashes(
                { path: controlsPath(localId), target: "deliverable", project: "prj-0001" },
                rootDir,
              ),
            }
          : {}),
      });
    }

    it("skips a catalog document without SpecDojo metadata with a warning", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      try {
        const all = discoverGradeTargets({ target: "deliverable", project: "prj-0001" }, rootDir);
        const changed = discoverGradeTargets(
          { target: "deliverable", project: "prj-0001", changedOnly: true },
          rootDir,
        );

        expect(all).not.toContain(controlsPath("instructions"));
        expect(all).toContain(controlsPath("guide-a"));
        expect(changed).toContain(controlsPath("guide-a"));
        expect(warn).toHaveBeenCalledWith(
          expect.stringMatching(/^grade: skipped .*instructions\.md: frontmatter must contain/),
        );
      } finally {
        warn.mockRestore();
      }
    });

    it("still stops on a document without SpecDojo metadata named with --path", () => {
      expect(() =>
        discoverGradeTargets(
          {
            target: "deliverable",
            project: "prj-0001",
            paths: [controlsPath("instructions")],
            changedOnly: true,
          },
          rootDir,
        ),
      ).toThrow(/frontmatter must contain a specdojo mapping/);
    });

    it("selects changed and ungraded documents of the given types, excluding deprecated ones", async () => {
      await recordGuideGrade("guide-b");
      await writeDeliverableResult("standard-a", { contentHash: "stale" });

      const targets = discoverGradeTargets(
        {
          target: "deliverable",
          project: "prj-0001",
          docTypes: ["guide", "standard", "reference", "philosophy"],
          changedOnly: true,
        },
        rootDir,
      );

      expect(targets).toEqual([controlsPath("guide-a"), controlsPath("standard-a")]);
    });

    it("selects every non-deprecated document of the given types without other filters", () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const targets = discoverGradeTargets(
        { target: "deliverable", project: "prj-0001", docTypes: ["guide"] },
        rootDir,
      );
      vi.restoreAllMocks();

      expect(targets).toEqual([controlsPath("guide-a"), controlsPath("guide-b")]);
    });

    it("rejects --doc-type and --standard-changed for kata", () => {
      expect(() =>
        discoverGradeTargets({ target: "kata", project: "prj-0001", docTypes: ["guide"] }, rootDir),
      ).toThrow(/--doc-type is only valid for deliverable/);
      expect(() =>
        discoverGradeTargets(
          { target: "kata", project: "prj-0001", standardChanged: true },
          rootDir,
        ),
      ).toThrow(/--standard-changed is only valid for deliverable/);
    });

    it("records the hash of the authoring standard for a guide", () => {
      const hashes = resolveGradeSourceHashes(
        { path: controlsPath("guide-a"), target: "deliverable", project: "prj-0001" },
        rootDir,
      );

      expect(validateSourceHashes(hashes), JSON.stringify(validateSourceHashes.errors)).toBe(true);
      expect(hashes["authoring-standard"]).toBe(
        gradeContentHash(readFileSync(standardPath(), "utf8")),
      );
      expect(
        resolveGradeSourceHashes(
          { path: docAPath(), target: "deliverable", project: "prj-0001" },
          rootDir,
        ),
      ).not.toHaveProperty("authoring-standard");
    });

    it("selects graded documents whose authoring standard changed", async () => {
      await recordGuideGrade("guide-a");
      await recordGuideGrade("guide-b", false);
      const standardChanged = () =>
        discoverGradeTargets(
          { target: "deliverable", project: "prj-0001", standardChanged: true },
          rootDir,
        );

      // 記録の無い結果は変更扱い。未評価の文書と標準を持たない種類は選ばない。
      expect(standardChanged()).toEqual([controlsPath("guide-b")]);

      writeFileSync(standardPath(), `${readFileSync(standardPath(), "utf8")}\nchanged\n`);

      expect(standardChanged()).toEqual([controlsPath("guide-a"), controlsPath("guide-b")]);
    });
  });

  describe("isGradeRubricOutdated", () => {
    it("does not treat a result graded with the current rubric as outdated", () => {
      expect(isGradeRubricOutdated({ rubric: "grade-rubric-v2" }, "grade-rubric-v2")).toBe(false);
    });

    it("treats a result graded with another rubric as outdated", () => {
      expect(isGradeRubricOutdated({ rubric: "grade-rubric-v1" }, "grade-rubric-v2")).toBe(true);
    });

    it("treats a result without a rubric record as outdated", () => {
      expect(isGradeRubricOutdated({}, "grade-rubric-v2")).toBe(true);
      expect(isGradeRubricOutdated({ rubric: "" }, "grade-rubric-v2")).toBe(true);
    });

    it("does not select a document without a result", () => {
      expect(isGradeRubricOutdated(undefined, "grade-rubric-v2")).toBe(false);
    });
  });

  it("should detect kata rulebook updated", async () => {
    await writeGradeResult(
      gradeResultPath(resolveGradeResultsDirectory("prj-0001", rootDir), "specdojo:my-recipe"),
      {
        version: 1,
        document: "specdojo:my-recipe",
        path: "docs/ja/specdojo/recipes/my-recipe.md",
        target: "kata",
        rubric: "r1",
        verdict: "pass",
        score: 100,
        graded_at: new Date(1000).toISOString(),
        graded_by: "executor",
        content_hash: "hash",
        categories: {},
        viewpoints: {},
        finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
        findings: [],
      },
    );

    await writeGradeResult(
      gradeResultPath(resolveGradeResultsDirectory("prj-0001", rootDir), "specdojo:pjr-rulebook"),
      {
        version: 1,
        document: "specdojo:pjr-rulebook",
        path: "docs/ja/specdojo/rulebooks/pjr-rulebook.md",
        target: "kata",
        rubric: "r1",
        verdict: "pass",
        score: 100,
        graded_at: new Date(2000).toISOString(),
        graded_by: "executor",
        content_hash: "hash",
        categories: {},
        viewpoints: {},
        finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
        findings: [],
      },
    );

    const targets = discoverGradeTargets(
      {
        target: "kata",
        project: "prj-0001",
        rulebookChanged: true,
      },
      rootDir,
    );

    expect(targets).toContain(join(rootDir, "docs/ja/specdojo/recipes/my-recipe.md"));
  });

  describe("rulebook-changed with the recorded rulebook hash (PJR-6J3D)", () => {
    const recipePath = () => join(rootDir, "docs/ja/specdojo/recipes/my-recipe.md");
    const rulebookPath = () => join(rootDir, "docs/ja/specdojo/rulebooks/pjr-rulebook.md");

    async function recordKataGrade(name: string, path: string, gradedAt: number): Promise<void> {
      await writeGradeResult(
        gradeResultPath(resolveGradeResultsDirectory("prj-0001", rootDir), `specdojo:${name}`),
        {
          version: 1,
          document: `specdojo:${name}`,
          path: path.slice(rootDir.length + 1),
          target: "kata",
          rubric: "r1",
          verdict: "pass",
          score: 100,
          graded_at: new Date(gradedAt).toISOString(),
          graded_by: "executor",
          content_hash: gradeContentHash(readFileSync(path, "utf8")),
          source_hashes: resolveGradeSourceHashes(
            { path, target: "kata", project: "prj-0001" },
            rootDir,
          ),
          categories: {},
          viewpoints: {},
          finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
          findings: [],
        },
      );
    }

    const rulebookChanged = (target: "kata" | "deliverable" = "kata") =>
      discoverGradeTargets({ target, project: "prj-0001", rulebookChanged: true }, rootDir);

    it("selects a document when its rulebook changed, even if the rulebook was not graded again", async () => {
      await recordKataGrade("my-recipe", recipePath(), 1000);
      expect(rulebookChanged()).toEqual([]);

      writeFileSync(rulebookPath(), `${readFileSync(rulebookPath(), "utf8")}changed\n`);

      expect(rulebookChanged()).toEqual([recipePath()]);
    });

    it("does not select a document when its unchanged rulebook was only graded again", async () => {
      await recordKataGrade("my-recipe", recipePath(), 1000);
      await recordKataGrade("pjr-rulebook", rulebookPath(), 2000);

      expect(rulebookChanged()).toEqual([]);
    });

    it("detects a change of a rulebook under the authority of the repository", async () => {
      const configPath = join(rootDir, ".specdojo/specdojo.config.json");
      const config = JSON.parse(readFileSync(configPath, "utf8")) as Record<string, unknown>;
      writeFileSync(configPath, JSON.stringify({ ...config, kata_authority: "customer" }));
      const userRulebook = join(rootDir, "docs/ja/specdojo/rulebooks/customer/payment-rulebook.md");
      mkdirSync(join(userRulebook, ".."), { recursive: true });
      writeFileSync(userRulebook, "---\nspecdojo:\n  id: customer:payment-rulebook\n---\nbody\n");
      writeFileSync(
        docAPath(),
        "---\nspecdojo:\n  id: prj-0001:doc-a\n  rulebook: customer:payment-rulebook\n---\nbody\n",
      );
      const hashes = resolveGradeSourceHashes(
        { path: docAPath(), target: "deliverable", project: "prj-0001" },
        rootDir,
      );
      expect(validateSourceHashes(hashes), JSON.stringify(validateSourceHashes.errors)).toBe(true);
      await writeDeliverableResult("doc-a", { sourceHashes: hashes });
      expect(rulebookChanged("deliverable")).toEqual([]);

      writeFileSync(userRulebook, `${readFileSync(userRulebook, "utf8")}changed\n`);

      expect(rulebookChanged("deliverable")).toEqual([docAPath()]);
    });

    it("does not treat the recorded rulebook hash as a change for changed-only", async () => {
      await recordKataGrade("my-recipe", recipePath(), 1000);
      writeFileSync(rulebookPath(), `${readFileSync(rulebookPath(), "utf8")}changed\n`);

      expect(
        discoverGradeTargets({ target: "kata", project: "prj-0001", changedOnly: true }, rootDir),
      ).not.toContain(recipePath());
    });
  });

  it("reads the schedule from schedule_path when selecting unreviewed documents", () => {
    const configPath = join(rootDir, ".specdojo/specdojo.config.json");
    writeFileSync(
      configPath,
      readFileSync(configPath, "utf8").replace(
        '"schedule_path":"schedule"',
        '"schedule_path":"040-schedule"',
      ),
    );
    const schedule = join(rootDir, "docs/ja/projects/prj-0001/schedule");
    const moved = join(rootDir, "docs/ja/projects/prj-0001/040-schedule");
    mkdirSync(moved, { recursive: true });
    writeFileSync(
      join(moved, "sch-track-test.yaml"),
      readFileSync(join(schedule, "sch-track-test.yaml"), "utf8"),
    );
    rmSync(schedule, { recursive: true });

    const targets = discoverGradeTargets(
      { target: "deliverable", project: "prj-0001", unreviewed: true },
      rootDir,
    );

    expect(targets).toEqual([join(rootDir, "docs/ja/projects/prj-0001/controls/doc-c.md")]);
  });

  it("should detect unreviewed documents", async () => {
    const kataPath = join(rootDir, "docs/ja/specdojo/recipes/unreviewed-recipe.md");
    const deliverablePath = join(rootDir, "docs/ja/projects/prj-0001/controls/doc-c.md");
    const targets = discoverGradeTargets(
      {
        target: "kata",
        project: "prj-0001",
        unreviewed: true,
      },
      rootDir,
    );

    expect(targets).toContain(kataPath);
    expect(targets).not.toContain(join(rootDir, "docs/ja/specdojo/recipes/my-recipe.md"));

    const targetsDel = discoverGradeTargets(
      {
        target: "deliverable",
        project: "prj-0001",
        unreviewed: true,
      },
      rootDir,
    );

    expect(targetsDel).toContain(deliverablePath);
    expect(targetsDel).not.toContain(join(rootDir, "docs/ja/projects/prj-0001/controls/doc-a.md"));

    for (const [path, document, target] of [
      [kataPath, "specdojo:unreviewed-recipe", "kata"],
      [deliverablePath, "prj-0001:doc-c", "deliverable"],
    ] as const) {
      const content = readFileSync(path, "utf8");
      await writeGradeResult(
        gradeResultPath(resolveGradeResultsDirectory("prj-0001", rootDir), document),
        {
          version: 1,
          document,
          path: path.slice(rootDir.length + 1),
          target,
          rubric: "r1",
          verdict: "pass",
          score: 100,
          graded_at: new Date(1000).toISOString(),
          graded_by: "executor",
          content_hash: gradeContentHash(content),
          categories: {},
          viewpoints: {},
          finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
          findings: [],
        },
      );
    }

    expect(
      discoverGradeTargets({ target: "kata", project: "prj-0001", unreviewed: true }, rootDir),
    ).not.toContain(kataPath);
    expect(
      discoverGradeTargets(
        { target: "deliverable", project: "prj-0001", unreviewed: true },
        rootDir,
      ),
    ).not.toContain(deliverablePath);

    writeFileSync(kataPath, `${readFileSync(kataPath, "utf8")}changed\n`);
    writeFileSync(deliverablePath, `${readFileSync(deliverablePath, "utf8")}changed\n`);

    expect(
      discoverGradeTargets({ target: "kata", project: "prj-0001", unreviewed: true }, rootDir),
    ).toContain(kataPath);
    expect(
      discoverGradeTargets(
        { target: "deliverable", project: "prj-0001", unreviewed: true },
        rootDir,
      ),
    ).toContain(deliverablePath);
  });

  it("authority サブディレクトリの利用者 kata を評価対象として列挙する", () => {
    const userKataPath = join(rootDir, "docs/ja/specdojo/rulebooks/customer/payment-rulebook.md");
    mkdirSync(join(userKataPath, ".."), { recursive: true });
    writeFileSync(
      userKataPath,
      "---\nspecdojo:\n  id: customer:payment-rulebook\n  type: rulebook\n  status: draft\n---\n",
      "utf8",
    );

    expect(discoverGradeTargets({ target: "kata", project: "prj-0001" }, rootDir)).toContain(
      userKataPath,
    );
  });
});
