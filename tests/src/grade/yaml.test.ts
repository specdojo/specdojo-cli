import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { parseGradeDocument, parseMarkdown, pipelineContentHash } from "../../../src/grade/core.js";
import { deterministicResults } from "../../../src/grade/plan.js";
import { gradeDocumentId, markdownDocumentId } from "../../../src/shared/grade-result.js";
import type { ReviewViewpointsDoc } from "../../../src/review/types.js";

const require = createRequire(import.meta.url);
const selectMetadata = require("../../../lib/yaml-metadata.cjs") as (
  value: unknown,
) => Record<string, unknown> | undefined;
const metadata = { id: "test:data", type: "data", status: "draft", rulebook: "none" };
const topLevel = "# source\nid: test:data\ntype: data\nstatus: draft\nrulebook: none\nfields: []\n";
const external =
  "---\nopenapi: 3.1.0\nx-spec-meta:\n  id: test:data\n  type: data\n  status: draft\n  rulebook: none\npaths: {}\n";

describe("YAML grade documents", () => {
  it.each([
    ["top-level.yaml", topLevel, { ...metadata, fields: [] }],
    ["external.yml", external, metadata],
  ])("reads metadata and preserves every source line for %s", (path, content, expectedMetadata) => {
    const document = parseGradeDocument(content, path);
    expect(document.data.specdojo).toEqual(expectedMetadata);
    expect(document.body).toBe(content);
    expect(gradeDocumentId(content, path)).toBe("test:data");
    expect(pipelineContentHash(document)).toBe(createHash("sha256").update(content).digest("hex"));
    expect(pipelineContentHash(parseGradeDocument(`${content}\n`, path))).not.toBe(
      pipelineContentHash(document),
    );
  });

  it("uses the same external metadata precedence as validate:schema", () => {
    expect(selectMetadata({ id: "outer", "x-spec-meta": metadata })).toEqual(metadata);
    expect(selectMetadata({ ...metadata, "x-spec-meta": [] })).toEqual({
      ...metadata,
      "x-spec-meta": [],
    });
    expect(selectMetadata([])).toBeUndefined();
    expect(gradeDocumentId(`id: ignored\n${external.replace("---\n", "")}`, "api.yaml")).toBe(
      "test:data",
    );
  });

  it.each(["id", "type", "status", "rulebook"])("explains missing metadata %s", (key) => {
    const content = topLevel.replace(new RegExp(`^${key}:.*\\n`, "m"), "");
    expect(() => parseGradeDocument(content, "missing.yaml")).toThrow(`metadata ${key}`);
  });

  it("does not require a Markdown heading in YAML", () => {
    const definitions: ReviewViewpointsDoc = {
      id: "test:viewpoints",
      type: "standard",
      status: "draft",
      viewpoints: [
        {
          id: "vp-arc-document-structure",
          role: "ARC",
          category: "architecture",
          title: "Structure",
          check: "Structure",
          evidence: "Metadata",
          default_severity: "major",
          evaluation: "deterministic",
        },
      ],
    };
    expect(
      deterministicResults(parseGradeDocument(topLevel, "data.yaml"), definitions, "deliverable"),
    ).toEqual([{ id: "vp-arc-document-structure", level: 4, findings: [] }]);
  });

  it("keeps Markdown parsing and existing document IDs unchanged", () => {
    const content =
      "---\nspecdojo:\n  id: test:markdown\n  type: data\n  status: draft\n---\n\n# Title\n";
    expect(parseGradeDocument(content, "data.md")).toEqual(parseMarkdown(content, "data.md"));
    expect(gradeDocumentId(content, "data.md")).toBe(markdownDocumentId(content, "data.md"));
  });
});

describe("vp-qe-config-validity placeholder check", () => {
  const definitions: ReviewViewpointsDoc = {
    id: "test:viewpoints",
    type: "standard",
    status: "draft",
    viewpoints: [
      {
        id: "vp-qe-config-validity",
        role: "QE",
        category: "quality",
        title: "Config",
        check: "Config",
        evidence: "Config",
        default_severity: "major",
        evaluation: "deterministic",
      },
    ],
  };
  const sample = (marker: string): ReturnType<typeof parseGradeDocument> =>
    parseGradeDocument(
      `---\nspecdojo:\n  id: test:sample\n  type: sample\n  status: draft\n---\n\n# Title\n\n- ${marker}: 未確定\n`,
      "sample.md",
    );

  it.each(["_ASSUMPTION_", "_UNDECIDED_"])("does not flag %s for kata", (marker) => {
    const [result] = deterministicResults(sample(marker), definitions, "kata");
    expect(result?.findings).toEqual([]);
  });

  it("flags _TODO_ for kata as major", () => {
    const [result] = deterministicResults(sample("_TODO_"), definitions, "kata");
    expect(result?.findings).toEqual([
      { severity: "major", message: "未解決の _TODO_ が残っています。", line: expect.any(Number) },
    ]);
  });

  it("keeps flagging _ASSUMPTION_ for deliverable", () => {
    const [result] = deterministicResults(sample("_ASSUMPTION_"), definitions, "deliverable");
    expect(result?.findings ?? []).toHaveLength(1);
    expect(result?.findings?.[0]?.severity).toBe("major");
  });

  const flaggedLines = (body: string, target: "deliverable" | "kata"): (string | undefined)[] => {
    const document = parseGradeDocument(
      `---\nspecdojo:\n  id: test:doc\n  type: standard\n  status: draft\n---\n${body}`,
      "doc.md",
    );
    const [result] = deterministicResults(document, definitions, target);
    const lines = document.body.split("\n");
    return (result?.findings ?? []).map((finding) => lines[(finding.line ?? 0) - 1]);
  };

  describe.each(["deliverable", "kata"] as const)("markers in code for %s", (target) => {
    it.each([
      ["inline code", "目印は `_TODO_` / `_ASSUMPTION_` と書く。"],
      ["a fenced block", "```md\n- _TODO_: 例\n\n- _ASSUMPTION_: 例\n```"],
    ])("ignores markers in %s", (_label, body) => {
      expect(flaggedLines(body, target)).toEqual([]);
    });

    it("reports the original line of the marker outside code", () => {
      const body =
        "`_TODO_` の説明\n\n```md\n_TODO_\n```\n\n`複数行の\n_TODO_`\n\n- `_TODO_` の欄: _TODO_\n";
      expect(flaggedLines(body, target)).toEqual(["- `_TODO_` の欄: _TODO_"]);
    });

    it("still flags a marker after an unclosed backtick", () => {
      expect(flaggedLines("閉じていない ` の後の _TODO_\n\n別の段落の `code`", target)).toEqual([
        "閉じていない ` の後の _TODO_",
      ]);
    });
  });
});
