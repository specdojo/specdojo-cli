import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateDctDoc } from "../../../src/catalog/build.js";
import type { DctDeliverableItem, DctDoc } from "../../../src/catalog/types.js";
import {
  isDeliverableGradedPath,
  loadCatalogViewpoints,
  type CatalogViewpoints,
} from "../../../src/catalog/viewpoints-check.js";
import type { SpecDojoProjectConfig } from "../../../src/shared/specdojo-config.js";

const viewpoints: CatalogViewpoints = new Map([
  ["vp-deliverable", { id: "vp-deliverable", grade_targets: ["deliverable"] }],
  ["vp-both", { id: "vp-both", grade_targets: ["kata", "deliverable"] }],
  ["vp-any", { id: "vp-any" }],
  ["vp-kata-only", { id: "vp-kata-only", grade_targets: ["kata"] }],
]);

function docWithViewpoints(...ids: string[]): DctDoc {
  const item: DctDeliverableItem = {
    local_id: "guide-1",
    name: "ガイド",
    kind: "work",
    overview: "概要",
    path: "docs/guide-1.md",
    done_criteria: ids.map((viewpoint) => ({ text: "完了基準", roles: [], viewpoint })),
  };
  return {
    id: "dct-test",
    type: "project",
    status: "draft",
    project_id: "prj-test",
    domain: "テスト領域",
    groups: [{ name: "グループA", deliverables: [item] }],
  };
}

describe("validateDctDoc の done_criteria 観点検査", () => {
  const validate = (...ids: string[]) =>
    validateDctDoc(
      docWithViewpoints(...ids),
      "/dummy/dct.yaml",
      undefined,
      undefined,
      undefined,
      viewpoints,
    );

  it("観点定義に存在しない観点はファイル・local_id・観点 ID 付きでエラーにする", () => {
    const result = validate("vp-missing");

    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      "/dummy/dct.yaml: guide-1: done_criteria viewpoint not defined: vp-missing",
    ]);
  });

  it("grade_targets が deliverable を含まない型だけの観点はエラーにする", () => {
    const result = validate("vp-kata-only");

    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      "/dummy/dct.yaml: guide-1: done_criteria viewpoint cannot grade deliverables (grade_targets: [kata]): vp-kata-only",
    ]);
  });

  it("成果物に使える観点と grade_targets を省いた観点は通す", () => {
    const result = validate("vp-deliverable", "vp-both", "vp-any");

    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it.each([
    ["/docs/ja/specdojo", "samples"],
    ["docs/ja/specdojo", "trash"],
  ])(
    "kata として採点する型の置き場と trash の成果物は観点の存在だけを検査する（%s/%s）",
    (basePath, sectionBase) => {
      const doc = docWithViewpoints("vp-kata-only", "vp-missing");
      doc.base_path = basePath;
      doc.groups[0].base_path = sectionBase;

      const result = validateDctDoc(
        doc,
        "/dummy/dct.yaml",
        undefined,
        undefined,
        undefined,
        viewpoints,
      );

      expect(result.errors).toEqual([
        "/dummy/dct.yaml: guide-1: done_criteria viewpoint not defined: vp-missing",
      ]);
    },
  );

  it("観点定義を渡さないときは観点を検査しない", () => {
    const result = validateDctDoc(docWithViewpoints("vp-missing"), "/dummy/dct.yaml");

    expect(result.errors).toEqual([]);
  });
});

describe("isDeliverableGradedPath", () => {
  it("repo 修飾の型の置き場と trash は成果物として採点しない", () => {
    expect(isDeliverableGradedPath("cli:docs/ja/specdojo/samples/tsp-sample.md")).toBe(false);
    expect(isDeliverableGradedPath("cli:docs/ja/specdojo/trash/opd-sample.md")).toBe(false);
    expect(isDeliverableGradedPath("cli:docs/ja/specdojo/guides/exec-watch-guide.md")).toBe(true);
    expect(isDeliverableGradedPath("docs/ja/projects/prj-0001/guide.md")).toBe(true);
  });
});

describe("loadCatalogViewpoints", () => {
  let root: string | undefined;
  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  it("viewpoints_path を指定していてファイルが無いときは検査を飛ばして警告を 1 件返す", () => {
    root = mkdtempSync(join(tmpdir(), "catalog-viewpoints-"));
    const project = { viewpoints_path: "missing/viewpoints.yaml" } as SpecDojoProjectConfig;

    const loaded = loadCatalogViewpoints(project, root);

    expect(loaded.viewpoints).toBeUndefined();
    expect(loaded.warning).toBe(
      "viewpoints_path not found: missing/viewpoints.yaml; skipped done_criteria viewpoint check",
    );
  });

  it("viewpoints_path が未設定なら共通の観点定義と突き合わせる", () => {
    const loaded = loadCatalogViewpoints({} as SpecDojoProjectConfig, process.cwd());

    expect(loaded.warning).toBeUndefined();
    expect(loaded.viewpoints?.get("vp-qe-kata-conformance")?.grade_targets).toEqual(["kata"]);
  });
});
