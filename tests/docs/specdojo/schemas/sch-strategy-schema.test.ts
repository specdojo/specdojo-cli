import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Ajv2020Module from "ajv/dist/2020.js";
import addFormatsModule from "ajv-formats";
import type { ValidateFunction } from "ajv";
import { describe, expect, it } from "vitest";
import { load as loadForSchemaFile } from "../../../../packages/docs-lint/src/yaml.js";
import { loadStrategyDocument } from "../../../../src/schedule/strategy-generate.js";
import { load } from "../../../../src/shared/yaml.js";

const Ajv2020 = Ajv2020Module.default;
const addFormats = addFormatsModule.default;
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const schemaDir = join(repoRoot, "docs", "specdojo", "schemas", "v1");
const schemaPath = join(schemaDir, "sch-strategy.schema.yaml");
// project の文書は specdojo-specdojo に移るため、tests/fixtures/ に写した strategy を読む（PJR-AV74）。
const scheduleDir = join(repoRoot, "tests", "fixtures", "project-docs", "prj-0001", "schedule");

type JsonObject = Record<string, unknown>;
type StrategyFixture = JsonObject & {
  phase_sets: Record<string, Array<Record<string, unknown>>>;
};

function compileStrategySchema(): ValidateFunction {
  const schema = load(readFileSync(schemaPath, "utf8")) as JsonObject;
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  for (const entry of readdirSync(schemaDir)) {
    if (!entry.endsWith(".schema.yaml") || entry === "sch-strategy.schema.yaml") continue;
    ajv.addSchema(load(readFileSync(join(schemaDir, entry), "utf8")) as JsonObject, entry);
  }
  return ajv.compile(schema);
}

function loadStrategyFixture(): StrategyFixture {
  return load(
    readFileSync(join(scheduleDir, "sch-strategy-launch.yaml"), "utf8"),
  ) as StrategyFixture;
}

function firstPhase(strategy: StrategyFixture): Record<string, unknown> {
  const phase = Object.values(strategy.phase_sets)[0]?.[0];
  if (!phase) throw new Error("test strategy must contain a phase");
  return phase;
}

describe("sch-strategy.schema.yaml agent_pipeline", () => {
  const validate = compileStrategySchema();

  it("keeps the fixture strategy files valid when agent_pipeline is omitted", () => {
    const strategyPaths = readdirSync(scheduleDir)
      .filter((entry) => /^sch-strategy-.*\.ya?ml$/.test(entry))
      .map((entry) => join(scheduleDir, entry));

    for (const strategyPath of strategyPaths) {
      const strategy = load(readFileSync(strategyPath, "utf8")) as JsonObject;
      expect(validate(strategy), `${strategyPath}: ${JSON.stringify(validate.errors)}`).toBe(true);
    }
  });

  it("accepts draft as a schedule phase approach", () => {
    const strategy = loadStrategyFixture();
    firstPhase(strategy).approach = "draft";
    expect(validate(strategy), JSON.stringify(validate.errors)).toBe(true);
  });

  it("accepts frontier on a phase and both pipeline stages", () => {
    const strategy = loadStrategyFixture();
    const phase = firstPhase(strategy);
    phase.proficiency = "frontier";
    phase.agent_pipeline = {
      stages: [
        { stage_role: "executor", proficiency: "frontier" },
        { stage_role: "reporter", proficiency: "frontier" },
      ],
    };
    expect(validate(strategy), JSON.stringify(validate.errors)).toBe(true);
  });

  it("accepts an executor-then-reporter pipeline with per-stage requirements", () => {
    const strategy = loadStrategyFixture();
    firstPhase(strategy).agent_pipeline = {
      stages: [
        { stage_role: "executor", capabilities: ["exec"], proficiency: "expert" },
        { stage_role: "reporter", capabilities: ["review"], proficiency: "normal" },
      ],
    };

    const valid = validate(strategy);

    expect(validate.errors ?? []).toEqual([]);
    expect(valid).toBe(true);
  });

  it("accepts by-name agent assignments on phases, overrides, and cross-deliverable passes", () => {
    const strategy = loadStrategyFixture();
    firstPhase(strategy).agent = { executor: "codex-executor", reporter: "gemma-reporter" };
    const ownerRules = strategy.owner_rules as Array<Record<string, unknown>>;
    ownerRules[0].phase_overrides = [
      { phase: firstPhase(strategy).id, agent: { executor: "claude-executor" } },
    ];
    strategy.cross_deliverable_passes = [
      {
        id: "dedup",
        name: "Deduplicate",
        task_suffix: "060",
        duration_days: 1,
        owner: "ARC",
        after_gate: "G-TEST",
        before_phase_set: Object.keys(strategy.phase_sets)[0],
        scope: { local_ids: ["a", "b"] },
        agent: { executor: "codex-executor", reporter: "gemma-reporter" },
      },
    ];

    expect(validate(strategy), JSON.stringify(validate.errors)).toBe(true);
  });

  it("rejects malformed agent assignments", () => {
    const strategy = loadStrategyFixture();
    firstPhase(strategy).agent = { reporter: "gemma-reporter" };

    expect(validate(strategy)).toBe(false);
  });

  it("rejects reversed pipeline stages", () => {
    const strategy = loadStrategyFixture();
    firstPhase(strategy).agent_pipeline = {
      stages: [{ stage_role: "reporter" }, { stage_role: "executor" }],
    };

    expect(validate(strategy)).toBe(false);
  });

  it("rejects a pipeline on a human-executed phase", () => {
    const strategy = loadStrategyFixture();
    const phase = firstPhase(strategy);
    phase.execution = "human";
    phase.agent_pipeline = {
      stages: [{ stage_role: "executor" }, { stage_role: "reporter" }],
    };

    expect(validate(strategy)).toBe(false);
  });
});

describe("sch-strategy.schema.yaml unquoted task_suffix", () => {
  const validate = compileStrategySchema();
  const unquotedPhase = "phase_sets:\n  first:\n    - task_suffix: 090\n";

  function taskSuffixOf(doc: unknown): unknown {
    return (doc as StrategyFixture).phase_sets.first?.[0]?.task_suffix;
  }

  it("validate:schema:file・テスト・実装の読み込みが 090 を同じ文字列として読む", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-strategy-yaml-"));
    try {
      const strategyPath = join(dir, "sch-strategy-test.yaml");
      writeFileSync(strategyPath, unquotedPhase, "utf8");

      const forSchemaFile = taskSuffixOf(loadForSchemaFile(unquotedPhase));
      const forTest = taskSuffixOf(load(unquotedPhase));
      const forImplementation = taskSuffixOf(loadStrategyDocument(strategyPath));

      expect([forSchemaFile, forTest, forImplementation]).toEqual(["090", "090", "090"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("引用符のない 090 を持つ strategy を schema で受け入れる", () => {
    const strategy = loadStrategyFixture();
    firstPhase(strategy).task_suffix = taskSuffixOf(load(unquotedPhase));

    expect(validate(strategy), JSON.stringify(validate.errors)).toBe(true);
  });
});

describe("sch-strategy.schema.yaml catalog local_ids", () => {
  const validate = compileStrategySchema();

  it("catalog ごとの成果物選択を受け入れる", () => {
    const strategy = loadStrategyFixture();
    const scope = strategy.scope as { catalogs: Array<Record<string, unknown>> };
    scope.catalogs[0].local_ids = ["prj-charter"];

    expect(validate(strategy), JSON.stringify(validate.errors)).toBe(true);
  });

  it("空または重複した local_ids を拒否する", () => {
    const strategy = loadStrategyFixture();
    const scope = strategy.scope as { catalogs: Array<Record<string, unknown>> };
    scope.catalogs[0].local_ids = ["prj-charter", "prj-charter"];

    expect(validate(strategy)).toBe(false);
    scope.catalogs[0].local_ids = [];
    expect(validate(strategy)).toBe(false);
  });
});
