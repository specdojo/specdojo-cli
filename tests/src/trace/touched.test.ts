import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dump } from "js-yaml";
import { renderTraceStaleLines } from "../../../src/dashboard/trace-stale.js";
import type { TraceStaleReport } from "../../../src/trace/stale.js";
import { renderTraceStaleMarkdown } from "../../../src/trace/stale-report.js";
import {
  findTouchedEvidence,
  formatTraceTouchedReport,
  readyEvidenceDocuments,
  type ReadyEvidenceDocument,
} from "../../../src/trace/touched.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

const CART =
  "export function total(a: number[]) {\n  return a.length;\n}\n\nexport const tax = 0.1;\n";

function cartDocument(symbol?: string): ReadyEvidenceDocument {
  const ref = {
    kind: "implementation" as const,
    path: "src/cart.ts",
    ...(symbol ? { symbol } : {}),
    purpose: "Totals",
  };
  return { path: "docs/cart.md", localId: "cart", refs: [{ ref, path: "src/cart.ts" }] };
}

describe("findTouchedEvidence", () => {
  it("reports a ready document when the change alters its evidence file", () => {
    const touched = findTouchedEvidence(
      [cartDocument()],
      [{ path: "src/cart.ts", before: CART, after: CART.replace("0.1", "0.08") }],
    );

    expect(touched).toEqual([
      {
        path: "docs/cart.md",
        localId: "cart",
        evidence: [{ ref: cartDocument().refs[0]!.ref, files: ["src/cart.ts"] }],
      },
    ]);
  });

  it("ignores a change that only reformats the code", () => {
    const reformatted =
      "// totals\nexport function total(a: number[]) { return a.length }\nexport const tax = 0.1\n";

    const touched = findTouchedEvidence(
      [cartDocument()],
      [{ path: "src/cart.ts", before: CART, after: reformatted }],
    );

    expect(touched).toEqual([]);
  });

  it("reports a symbol only when the change reaches its declaration", () => {
    const otherDeclaration = {
      path: "src/cart.ts",
      before: CART,
      after: CART.replace("0.1", "0.08"),
    };
    const ownDeclaration = {
      path: "src/cart.ts",
      before: CART,
      after: CART.replace("a.length", "a.length + 1"),
    };

    expect(findTouchedEvidence([cartDocument("total")], [otherDeclaration])).toEqual([]);
    expect(findTouchedEvidence([cartDocument("total")], [ownDeclaration])).toHaveLength(1);
  });

  it("does not report changes outside the evidence", () => {
    const touched = findTouchedEvidence(
      [cartDocument()],
      [
        {
          path: "src/cart-view.ts",
          before: "export const a = 1;\n",
          after: "export const a = 2;\n",
        },
      ],
    );

    expect(touched).toEqual([]);
  });

  it("reports files under a directory evidence and treats deletion as a change", () => {
    const document: ReadyEvidenceDocument = {
      path: "docs/cart.md",
      localId: "cart",
      refs: [{ ref: { kind: "implementation", path: "src", purpose: "All" }, path: "src" }],
    };

    const touched = findTouchedEvidence(
      [document],
      [
        { path: "src/cart.ts", before: CART },
        { path: "src/generated/out.ts", before: "export const a = 1;\n", after: "" },
      ],
    );

    expect(touched[0]?.evidence[0]?.files).toEqual(["src/cart.ts"]);
  });
});

describe("formatTraceTouchedReport", () => {
  const report = {
    ready: 1,
    changedFiles: 1,
    touched: findTouchedEvidence(
      [cartDocument("total")],
      [{ path: "src/cart.ts", before: CART, after: CART.replace("a.length", "0") }],
    ),
    skipped: [],
    skippedCatalogs: [],
  };

  it("names the ready document and the evidence, and points to trace confirm", () => {
    const text = formatTraceTouchedReport(report);

    expect(text).toContain("warning: evidence of ready document docs/cart.md [cart]");
    expect(text).toContain("  src/cart.ts (symbol total)\n");
    expect(text).toContain("specdojo trace confirm");
    expect(text).toContain("trace touched: changed=1 ready=1 touched=1");
  });

  it("writes one GitHub Actions warning per changed file", () => {
    const lines = formatTraceTouchedReport(report, "github").trimEnd().split("\n");

    expect(lines[0]).toMatch(
      /^::warning file=src\/cart\.ts,title=ready document evidence changed::src\/cart\.ts changes the evidence src\/cart\.ts \(symbol total\) of the ready document docs\/cart\.md \[cart\]/u,
    );
    expect(lines).toHaveLength(2);
  });
});

describe("readyEvidenceDocuments", () => {
  let directory: string;

  function write(path: string, content: string): void {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), content, "utf8");
  }

  function deliverable(localId: string) {
    return {
      local_id: localId,
      name: localId,
      kind: "work",
      overview: localId,
      path: `docs/${localId}.md`,
      done_criteria: [{ text: "Covers totals", roles: ["QE"], viewpoint: "vp-content" }],
      evidence_refs: [{ kind: "implementation", path: "src/cart.ts", purpose: "Totals" }],
    };
  }

  function document(localId: string, status: string): string {
    return `---\nspecdojo:\n  id: test:${localId}\n  type: project\n  status: ${status}\n  rulebook: none\n---\n\n# ${localId}\n`;
  }

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "specdojo-trace-touched-"));
    writeGradeRunFixture(directory);
    write(
      "catalog/dct-test.yaml",
      dump({
        id: "test:dct-test",
        type: "project",
        status: "draft",
        project_id: "test",
        domain: "test",
        groups: [{ name: "group", deliverables: [deliverable("ready"), deliverable("draft")] }],
      }),
    );
    write("docs/ready.md", document("ready", "ready"));
    write("docs/draft.md", document("draft", "draft"));
    write("src/cart.ts", CART);
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it("returns only documents whose status is ready", () => {
    const { documents } = readyEvidenceDocuments(directory, "test", directory);

    expect(documents.map((entry) => entry.localId)).toEqual(["ready"]);
    expect(documents[0]?.refs.map((entry) => entry.path)).toEqual(["src/cart.ts"]);
  });
});

const STALE_REPORT: TraceStaleReport = {
  checked: 2,
  stale: [
    {
      path: "docs/cart.md",
      localId: "cart",
      baseline: { recorded_at: "2026-12-01T00:00:00.000Z", method: "grade", run_id: "run-1" },
      evidence: [
        {
          path: "src/cart.ts",
          symbol: "total",
          change: "changed",
          commits: [{ hash: "abc1234", date: "2026-12-02T00:00:00Z", subject: "fix totals" }],
        },
      ],
    },
  ],
  noBaseline: [{ path: "docs/other.md", localId: "other" }],
  notCreated: [],
  unavailable: [{ path: "docs/x.md", localId: "x", message: "/repo/docs/x.md: no <repo> here" }],
  skippedCatalogs: [],
};

describe("renderTraceStaleMarkdown", () => {
  it("lists the stale documents with their evidence and commits, without the checkout path", () => {
    const markdown = renderTraceStaleMarkdown({
      projectId: "test",
      report: STALE_REPORT,
      generatedAt: "2026-12-05T21:00:00.000Z",
      rootDir: "/repo",
    });

    expect(markdown).toContain("  id: test:trace-stale-report-20261205t210000z\n");
    expect(markdown).toContain(
      "- 件数: 照らした 2、根拠が変わった 1、記録なし 1、未作成 0、比べられない 1",
    );
    expect(markdown).toContain(
      "- `docs/cart.md`（`cart`）: 記録 `2026-12-01T00:00:00.000Z`（`grade`）\n  - changed: `src/cart.ts` (`total`) `abc1234`",
    );
    expect(markdown).toContain("- `docs/x.md`: `docs/x.md: no <repo> here`");
  });
});

describe("renderTraceStaleLines", () => {
  it("shows the counts and a table of stale documents for the dashboard", () => {
    const lines = renderTraceStaleLines({ projectId: "test", report: STALE_REPORT });

    expect(lines[0]).toBe("### 根拠が変わった文書");
    expect(lines).toContain("- 件数: 根拠が変わった 1、照らした 2、記録なし 1、比べられない 1");
    expect(lines).toContain("| `docs/cart.md` | `2026-12-01T00:00:00.000Z` | `grade` | 1 |");
  });

  it("omits the section when no project root is given and no report is passed", () => {
    expect(renderTraceStaleLines({ projectId: "test" })).toEqual([]);
  });
});
