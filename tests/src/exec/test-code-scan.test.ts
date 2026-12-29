import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  isTestSideCode,
  scanChangedTestCode,
  scanTestCodeText,
} from "../../../src/exec/test-code-scan.js";

// 検査に当てる例は、このテスト自身が検査で止まらないよう、コードではない fixture に置く。
const fixtures = resolve(__dirname, "../../fixtures/test-code-scan");
const fixture = (name: string): string => readFileSync(join(fixtures, name), "utf8");
const flaggedLines = fixture("flagged-lines.txt")
  .split("\n")
  .filter((line) => line.length > 0)
  .map((line) => {
    const [rule, code] = line.split("\t");
    return { rule, code };
  });

describe("isTestSideCode", () => {
  it.each([
    "tests/src/exec/a.test.ts",
    "tests/helpers/git.ts",
    "tests/fixtures/pipeline/fake-agent.mjs",
    "src/exec/a.spec.ts",
    "packages/docs-lint/__tests__/rule.js",
    "vitest.config.ts",
    "vitest.unit.config.ts",
    "jest.config.cjs",
  ])("treats %s as test-side code", (file) => {
    expect(isTestSideCode(file)).toBe(true);
  });

  it.each([
    "src/exec/parent-validation.ts",
    "tools/lint-changed.mjs",
    "tests/fixtures/test-code-scan/flagged-lines.txt",
    "tests/src/exec/a.test.ts.snap",
    "docs/ja/specdojo/guides/exec-config-guide.md",
    "tests/node_modules/pkg/index.js",
  ])("does not treat %s as test-side code", (file) => {
    expect(isTestSideCode(file)).toBe(false);
  });
});

describe("scanTestCodeText", () => {
  it.each(flaggedLines)("reports $rule for: $code", ({ rule, code }) => {
    const findings = scanTestCodeText("tests/a.test.ts", `const before = 1;\n${code}\n`);

    expect(findings.map((finding) => finding.rule)).toEqual([rule]);
    expect(findings[0]).toMatchObject({ file: "tests/a.test.ts", line: 2, text: code });
    expect(findings[0].reason).not.toBe("");
  });

  it("names the kind of each rule", () => {
    const kinds = new Map<string, string>();
    for (const { rule, code } of flaggedLines) {
      kinds.set(rule, scanTestCodeText("tests/a.test.ts", code)[0].kind);
    }

    expect(Object.fromEntries(kinds)).toEqual({
      "network-client-module": "network",
      "network-call": "network",
      "home-directory": "home-or-credentials",
      "credential-file": "home-or-credentials",
      "secret-environment": "home-or-credentials",
      "exfiltration-command": "exfiltration-command",
    });
  });

  it("reports nothing for loopback calls, writes, data strings and comments", () => {
    expect(scanTestCodeText("tests/a.test.ts", fixture("clean-lines.txt"))).toEqual([]);
  });

  it("reports a network function imported over several lines at the line of the import", () => {
    const findings = scanTestCodeText("tests/a.test.ts", fixture("named-import.txt"));

    expect(findings).toMatchObject([{ line: 2, kind: "network", rule: "network-client-import" }]);
  });

  it("bounds the reported text of a long line", () => {
    const code = `${flaggedLines[0].code} // ${"x".repeat(500)}`;

    const [finding] = scanTestCodeText("tests/a.test.ts", code);

    expect(finding.text.length).toBe(200);
  });
});

describe("scanChangedTestCode", () => {
  let root: string;
  const flagged = flaggedLines[0].code;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-test-code-scan-"));
    mkdirSync(join(root, "tests", "helpers"), { recursive: true });
    mkdirSync(join(root, "src"), { recursive: true });
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("scans only the changed test-side code and reports the hash of what it read", () => {
    writeFileSync(join(root, "tests", "a.test.ts"), `${flagged}\n`, "utf8");
    writeFileSync(join(root, "tests", "helpers", "net.ts"), "export const ok = true;\n", "utf8");
    writeFileSync(join(root, "tests", "unchanged.test.ts"), `${flagged}\n`, "utf8");
    writeFileSync(join(root, "src", "client.ts"), `${flagged}\n`, "utf8");

    const scanned = scanChangedTestCode(root, [
      "tests/a.test.ts",
      "tests/helpers/net.ts",
      "src/client.ts",
      "tests/deleted.test.ts",
    ]);

    expect(scanned.map((file) => [file.file, file.findings.length])).toEqual([
      ["tests/a.test.ts", 1],
      ["tests/helpers/net.ts", 0],
    ]);
    expect(scanned[0].sha256).toBe(createHash("sha256").update(`${flagged}\n`).digest("hex"));
  });

  it("scans the new name of a renamed test", () => {
    writeFileSync(join(root, "tests", "new.test.ts"), `${flagged}\n`, "utf8");

    const scanned = scanChangedTestCode(root, ["tests/old.test.ts -> tests/new.test.ts"]);

    expect(scanned.map((file) => file.file)).toEqual(["tests/new.test.ts"]);
  });

  it("reports a test that is a link without reading where it points", () => {
    writeFileSync(join(root, "src", "real.ts"), "export const ok = true;\n", "utf8");
    symlinkSync(join(root, "src", "real.ts"), join(root, "tests", "link.test.ts"));

    const scanned = scanChangedTestCode(root, ["tests/link.test.ts"]);

    expect(scanned).toMatchObject([
      { file: "tests/link.test.ts", sha256: "", findings: [{ rule: "not-a-regular-file" }] },
    ]);
  });

  it("does not read a path outside the repository", () => {
    expect(scanChangedTestCode(root, ["../tests/a.test.ts", "/tests/a.test.ts"])).toEqual([]);
  });
});
