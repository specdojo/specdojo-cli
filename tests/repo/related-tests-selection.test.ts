import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  buildTestDependencyGraph,
  selectRelatedTests,
  type TestDependencyGraph,
} from "../../src/exec/related-tests.js";
import { isScanned } from "../../src/exec/source-scans.js";

// PJR-XBPW: このリポジトリのテストのうち、ソースや文書を走査して規則を確かめるものが、走査する範囲の変更で
// 選ばれることを実物で確かめる。見分け方（src/exec/source-scans.ts）を変えて漏れたら、ここで落ちる。
const repoRoot = join(import.meta.dirname, "..", "..");

let graphs: Record<"unit" | "integration", TestDependencyGraph>;

beforeAll(async () => {
  graphs = {
    unit: await buildTestDependencyGraph(repoRoot, "unit"),
    integration: await buildTestDependencyGraph(repoRoot, "integration"),
  };
});

const TEMPLATE = "docs/ja/specdojo/templates/a-template.md";
const EXEC_TEMPLATE = "docs/ja/specdojo/exec-templates/a-template.md";
const SAMPLE = "docs/ja/specdojo/samples/a-sample.yaml";
const ENGLISH = "docs/en/specdojo/guides/a-guide.md";

describe("tests of this repository that scan sources and documents", () => {
  it.each([
    ["tests/src/shared/git-environment-isolation.test.ts", "src/shared/git.ts"],
    ["tests/src/shared/git-environment-isolation.test.ts", "tools/lint-changed.mjs"],
    ["tests/src/shared/git-environment-isolation.test.ts", "tests/src/shared/git.test.ts"],
    ["tests/src/shared/message-catalogs.test.ts", "src/exec/messages/ja.ts"],
    ["tests/tools/check-japanese-literals.test.ts", "src/notice/notice.ts"],
    ["tests/repo/project-docs-boundary.test.ts", "tests/src/shared/git.test.ts"],
    ["tests/repo/related-tests-selection.test.ts", "tests/src/shared/git.test.ts"],
    ["tests/docs/specdojo/english-docs-japanese.test.ts", ENGLISH],
    ["tests/docs/specdojo/translations.test.ts", ENGLISH],
    ["tests/docs/specdojo/shipped-doc-links.test.ts", ENGLISH],
    ["tests/packages/docs-site/sidebar-config.test.ts", ENGLISH],
    ["tests/packages/docs-site/sidebar-kata.test.ts", ENGLISH],
    ["tests/src/catalog/catalog-sizes.test.ts", TEMPLATE],
    ["tests/src/catalog/english-templates.test.ts", TEMPLATE],
    ["tests/src/catalog/scaffold.test.ts", TEMPLATE],
    ["tests/src/catalog/template-catalog-viewpoints.test.ts", TEMPLATE],
    ["tests/src/register/register.test.ts", TEMPLATE],
    ["tests/src/shared/document-headings.test.ts", TEMPLATE],
    ["tests/src/exec/review-template-table.test.ts", EXEC_TEMPLATE],
    ["tests/src/exec/shared.test.ts", EXEC_TEMPLATE],
    ["tests/src/docs/yaml-pages.test.ts", SAMPLE],
    ["tests/src/test-docs/cbt/samples.test.ts", SAMPLE],
    ["tests/templates/skill-descriptions.test.ts", "templates/agent-skills/a/SKILL.md"],
    ["tests/tools/validate-orchestrator-sync.test.ts", "templates/agent-skills/a/SKILL.md"],
    ["tests/repo/package-distribution.integration.test.ts", ENGLISH],
  ])("%s is related to %s", (test, changed) => {
    const { scans } = graphs[test.endsWith(".integration.test.ts") ? "integration" : "unit"];

    expect(isScanned(changed, scans?.get(test) ?? [])).toBe(true);
  });

  it.each([
    ["tests/src/init/init-locale.test.ts"],
    ["tests/src/shared/viewpoints-scaffold.test.ts"],
    ["tests/src/exec/watch-scan.test.ts"],
    ["tests/packages/docs-lint/glob-files.test.ts"],
    ["tests/src/commands/where.integration.test.ts"],
    ["tests/src/exec/merge-staged-changes.integration.test.ts"],
  ])("%s only enumerates temporary directories", (test) => {
    const { scans } = graphs[test.endsWith(".integration.test.ts") ? "integration" : "unit"];

    expect(scans?.get(test)).toBeUndefined();
  });

  it.each([
    { name: "PJR-3WFM", changed: ["src/shared/git.ts", "tests/src/shared/git.test.ts"] },
    { name: "an exec module", changed: ["src/exec/related-tests.ts"] },
    { name: "a docs module", changed: ["src/docs/yaml-pages.ts"] },
    { name: "a leaf module", changed: ["src/notice/notice.ts"] },
    { name: "a tool", changed: ["tools/lint-changed.mjs"] },
    { name: "a module and a template", changed: ["src/catalog/scaffold.ts", TEMPLATE] },
    { name: "a module and an English guide", changed: ["src/notice/notice.ts", ENGLISH] },
  ])("adds only a few scans for a change to $name", ({ changed }) => {
    for (const graph of Object.values(graphs)) {
      const before = selectRelatedTests({ ...graph, scans: undefined }, changed);
      const after = selectRelatedTests(graph, changed);
      if (before.mode !== "related" || after.mode !== "related") {
        expect(after).toEqual(before);
        continue;
      }
      const added = after.selected.length - before.selected.length;
      expect(added).toBeGreaterThan(0);
      expect(added / graph.tests.length).toBeLessThan(0.1);
    }
  });
});
