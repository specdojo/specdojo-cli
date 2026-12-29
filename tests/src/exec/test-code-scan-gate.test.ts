import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExecDefaultsConfig } from "../../../src/exec/agent-config.js";
import {
  failedParentValidationReason,
  hasRecordedParentValidations,
} from "../../../src/exec/parent-validation.js";
import { runConfiguredParentValidationBatch } from "../../../src/exec/run/agent.js";
import {
  resolveTestCodeScanConfig,
  scanTestCodeBeforeParentValidations,
  type TestCodeScanApproval,
} from "../../../src/exec/test-code-scan-gate.js";

// 検査で止まる例は、このテスト自身が検査で止まらないよう、コードではない fixture から読む。
const flaggedCode = `${
  readFileSync(resolve(__dirname, "../../fixtures/test-code-scan/flagged-lines.txt"), "utf8")
    .split("\n")[0]
    .split("\t")[1]
}\n`;
const flaggedSha256 = createHash("sha256").update(flaggedCode).digest("hex");
const cleanCode = "export const ok = true;\n";

function approval(overrides: Partial<TestCodeScanApproval> = {}): TestCodeScanApproval {
  return {
    path: "tests/a.test.ts",
    sha256: flaggedSha256,
    reason: "the request is mocked",
    approved_by: "reviewer",
    ...overrides,
  };
}

describe("resolveTestCodeScanConfig", () => {
  it("enables the scan without approvals by default", () => {
    expect(resolveTestCodeScanConfig(undefined)).toEqual({ enabled: true, approvals: [] });
  });

  it("keeps a valid approval and the switch", () => {
    const config = { enabled: false, approvals: [approval({ approved_at: "2026-12-29" })] };

    expect(resolveTestCodeScanConfig(config)).toEqual(config);
  });

  it.each<{ name: string; config: unknown; message: RegExp }>([
    { name: "a list", config: [], message: /must be an object/ },
    { name: "an unknown key", config: { allow: [] }, message: /unknown key\(s\) "allow"/ },
    {
      name: "a non-boolean switch",
      config: { enabled: "no" },
      message: /enabled must be a boolean/,
    },
    {
      name: "approvals that are not a list",
      config: { approvals: {} },
      message: /approvals must be an array/,
    },
    {
      name: "an approval without the approver",
      config: { approvals: [{ ...approval(), approved_by: " " }] },
      message: /approvals\[0\]\.approved_by must be a non-empty string/,
    },
    {
      name: "an approval without the reason",
      config: {
        approvals: [{ path: "tests/a.test.ts", sha256: flaggedSha256, approved_by: "reviewer" }],
      },
      message: /approvals\[0\]\.reason must be a non-empty string/,
    },
    {
      name: "an approval whose hash is not SHA-256",
      config: { approvals: [approval({ sha256: "abc" })] },
      message: /approvals\[0\]\.sha256 must be 64 lowercase hexadecimal characters/,
    },
  ])("rejects $name", ({ config, message }) => {
    expect(() => resolveTestCodeScanConfig(config)).toThrow(message);
  });
});

describe("scanTestCodeBeforeParentValidations", () => {
  let root: string;
  let product: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-test-code-gate-"));
    product = mkdtempSync(join(tmpdir(), "specdojo-test-code-gate-product-"));
    for (const directory of [root, product]) {
      mkdirSync(join(directory, "tests"), { recursive: true });
      mkdirSync(join(directory, "src"), { recursive: true });
    }
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
    rmSync(product, { recursive: true, force: true });
  });

  it("stops with the line and the reason when a changed test has a finding", () => {
    writeFileSync(join(root, "tests", "a.test.ts"), flaggedCode, "utf8");

    const outcome = scanTestCodeBeforeParentValidations(
      { project: root },
      { selection: { changedPaths: ["tests/a.test.ts"] } },
    );

    expect(outcome.blocked).toBe(true);
    expect(outcome.validations).toMatchObject([
      { id: "test-code-scan", source: "runner", status: "failed" },
    ]);
    expect(outcome.validations[0].summary).toContain(
      "tests/a.test.ts:1 [network/network-client-module]",
    );
    expect(outcome.validations[0].summary).toContain("parent validations were not run");
    expect(outcome.failureOutputs).toMatchObject([
      { id: "test-code-scan", label: "test-code-scan" },
    ]);
    expect(outcome.failureOutputs[0].stdout).toContain(`sha256: ${flaggedSha256}`);
    expect(outcome.failureOutputs[0].stdout).toContain('path: "tests/a.test.ts"');
  });

  it("records nothing for a change without test code", () => {
    writeFileSync(join(root, "src", "client.ts"), flaggedCode, "utf8");

    const outcome = scanTestCodeBeforeParentValidations(
      { project: root },
      { selection: { changedPaths: ["src/client.ts", "docs/guide.md"] } },
    );

    expect(outcome).toEqual({ validations: [], failureOutputs: [], blocked: false });
  });

  it("records nothing for changed test code without findings", () => {
    writeFileSync(join(root, "tests", "a.test.ts"), cleanCode, "utf8");

    const outcome = scanTestCodeBeforeParentValidations(
      { project: root },
      { selection: { changedPaths: ["tests/a.test.ts"] } },
    );

    expect(outcome).toEqual({ validations: [], failureOutputs: [], blocked: false });
  });

  it("lets an approved file pass and records who approved it and why", () => {
    writeFileSync(join(root, "tests", "a.test.ts"), flaggedCode, "utf8");

    const outcome = scanTestCodeBeforeParentValidations(
      { project: root },
      {
        selection: { changedPaths: ["tests/a.test.ts"] },
        config: { approvals: [approval({ approved_at: "2026-12-29" })] },
      },
    );

    expect(outcome.blocked).toBe(false);
    expect(outcome.failureOutputs).toEqual([]);
    expect(outcome.validations).toMatchObject([
      { id: "test-code-scan", source: "runner", status: "passed" },
    ]);
    expect(outcome.validations[0].summary).toContain(
      "approved by reviewer at 2026-12-29: the request is mocked",
    );
    expect(outcome.validations[0].summary).toContain(`sha256 ${flaggedSha256.slice(0, 12)}`);
  });

  it("stops again when the approved file changed after the approval", () => {
    writeFileSync(join(root, "tests", "a.test.ts"), `${flaggedCode}${flaggedCode}`, "utf8");

    const outcome = scanTestCodeBeforeParentValidations(
      { project: root },
      {
        selection: { changedPaths: ["tests/a.test.ts"] },
        config: { approvals: [approval()] },
      },
    );

    expect(outcome.blocked).toBe(true);
  });

  it("does not apply an approval for another path", () => {
    writeFileSync(join(root, "tests", "a.test.ts"), flaggedCode, "utf8");

    const outcome = scanTestCodeBeforeParentValidations(
      { project: root },
      {
        selection: { changedPaths: ["tests/a.test.ts"] },
        config: { approvals: [approval({ path: "tests/b.test.ts" })] },
      },
    );

    expect(outcome.blocked).toBe(true);
  });

  it("scans a product repository and names its files as <repo>:<path>", () => {
    writeFileSync(join(product, "tests", "a.test.ts"), flaggedCode, "utf8");
    const roots = { project: root, repos: { cli: product } };
    const selection = { changedPaths: ["docs/note.md", "cli:tests/a.test.ts"] };

    const stopped = scanTestCodeBeforeParentValidations(roots, { selection });
    const approved = scanTestCodeBeforeParentValidations(roots, {
      selection,
      config: { approvals: [approval({ path: "cli:tests/a.test.ts" })] },
    });

    expect(stopped.blocked).toBe(true);
    expect(stopped.validations).toMatchObject([{ repo: "cli", status: "failed" }]);
    expect(stopped.validations[0].summary).toContain("cli:tests/a.test.ts:1");
    expect(stopped.failureOutputs.map((output) => output.label)).toEqual(["cli:test-code-scan"]);
    expect(approved.blocked).toBe(false);
    expect(approved.validations).toMatchObject([{ repo: "cli", status: "passed" }]);
  });

  it("lists the changed files itself when the run has no recorded change list", () => {
    writeFileSync(join(root, "tests", "a.test.ts"), flaggedCode, "utf8");
    const listed: string[] = [];

    const outcome = scanTestCodeBeforeParentValidations(
      { project: root },
      {
        changedPaths: (path) => {
          listed.push(path);
          return ["tests/a.test.ts"];
        },
      },
    );

    expect(listed).toEqual([root]);
    expect(outcome.blocked).toBe(true);
  });

  it("stops when the changed files cannot be listed", () => {
    const outcome = scanTestCodeBeforeParentValidations(
      { project: root },
      {
        changedPaths: () => {
          throw new Error("git status failed: exit 128");
        },
      },
    );

    expect(outcome.blocked).toBe(true);
    expect(outcome.validations[0].summary).toContain(
      "could not check the changed test code, so parent validations were not run: git status failed",
    );
  });

  it("stops in a directory that is not a Git working tree when there is no change list", () => {
    const outcome = scanTestCodeBeforeParentValidations({ project: root });

    expect(outcome.blocked).toBe(true);
    expect(outcome.validations[0].summary).toContain("is not a Git working tree");
  });

  it("has nothing to scan when the working tree does not exist", () => {
    const outcome = scanTestCodeBeforeParentValidations({ project: join(root, "missing") });

    expect(outcome).toEqual({ validations: [], failureOutputs: [], blocked: false });
  });

  it("does not scan when it is turned off", () => {
    writeFileSync(join(root, "tests", "a.test.ts"), flaggedCode, "utf8");

    const outcome = scanTestCodeBeforeParentValidations(
      { project: root },
      { selection: { changedPaths: ["tests/a.test.ts"] }, config: { enabled: false } },
    );

    expect(outcome).toEqual({ validations: [], failureOutputs: [], blocked: false });
  });
});

describe("runConfiguredParentValidationBatch with the test code scan", () => {
  let root: string;
  const selection = { changedPaths: ["tests/a.test.ts"] };

  async function run(execDefaults: ExecDefaultsConfig, changedPaths = selection.changedPaths) {
    const invoked: string[] = [];
    const batch = await runConfiguredParentValidationBatch(execDefaults, root, {
      label: "PJR-AAAA",
      selection: { changedPaths },
      refreshYamlPages: () => ({ status: "skipped" }),
      invoke: async (definition) => {
        invoked.push(definition.id);
        return { exitCode: 0, stdout: "", stderr: "" };
      },
    });
    return { batch, invoked };
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-test-code-batch-"));
    mkdirSync(join(root, "tests"), { recursive: true });
    mkdirSync(join(root, "src"), { recursive: true });
    writeFileSync(join(root, "tests", "a.test.ts"), flaggedCode, "utf8");
    writeFileSync(join(root, "src", "client.ts"), flaggedCode, "utf8");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("runs no parent validation when a changed test has an unapproved finding", async () => {
    const execDefaults: ExecDefaultsConfig = {
      pipeline: { parent_validations: ["typecheck", "test-unit"] },
    };

    const { batch, invoked } = await run(execDefaults);

    expect(invoked).toEqual([]);
    expect(batch.validations.map((validation) => [validation.id, validation.status])).toEqual([
      ["test-code-scan", "failed"],
    ]);
    expect(batch.failureOutputs.map((output) => output.label)).toEqual(["test-code-scan"]);
    expect(failedParentValidationReason(batch.validations)).toBe(
      "parent validation failed: test-code-scan (changed test code needs a human review; no parent validation was run)",
    );
    expect(hasRecordedParentValidations(batch.validations, ["typecheck", "test-unit"])).toBe(false);
  });

  it("runs the parent validations after a human approval and keeps the record of it", async () => {
    const execDefaults: ExecDefaultsConfig = {
      pipeline: {
        parent_validations: ["typecheck", "test-unit"],
        test_code_scan: { approvals: [approval()] },
      },
    };

    const { batch, invoked } = await run(execDefaults);

    expect(invoked).toEqual(["typecheck", "test-unit"]);
    expect(batch.validations.map((validation) => [validation.id, validation.status])).toEqual([
      ["test-code-scan", "passed"],
      ["typecheck", "passed"],
      ["test-unit", "passed"],
    ]);
    expect(batch.validations[0].summary).toContain("approved by reviewer");
    expect(failedParentValidationReason(batch.validations)).toBeUndefined();
    // 承認の記録があっても、設定した検証が揃っていれば再開で流し直さない。
    expect(hasRecordedParentValidations(batch.validations, ["typecheck", "test-unit"])).toBe(true);
  });

  it("runs the parent validations unchanged for a change without test code", async () => {
    const execDefaults: ExecDefaultsConfig = {
      pipeline: { parent_validations: ["typecheck", "test-unit"] },
    };

    const { batch, invoked } = await run(execDefaults, ["src/client.ts"]);

    expect(invoked).toEqual(["typecheck", "test-unit"]);
    expect(batch.validations.map((validation) => [validation.id, validation.status])).toEqual([
      ["typecheck", "passed"],
      ["test-unit", "passed"],
    ]);
  });
});
