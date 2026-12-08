import { describe, expect, it } from "vitest";
import {
  isTrashedPath,
  resolveBasePath,
  resolveDeliverablePath,
} from "../../../src/catalog/paths.js";

describe("isTrashedPath", () => {
  it("matches a trash path segment without matching similarly named segments", () => {
    expect(isTrashedPath("docs/ja/product/trash/retired.md")).toBe(true);
    expect(isTrashedPath("docs/ja/projects/prj-0001/trash/retired.md")).toBe(true);
    expect(isTrashedPath("docs/ja/product/trash-bin/current.md")).toBe(false);
  });
});

describe("resolveBasePath", () => {
  it("appends a relative child to the parent base", () => {
    expect(resolveBasePath("docs/ja", "projects")).toBe("docs/ja/projects");
  });

  it("returns the parent unchanged when the child is absent", () => {
    expect(resolveBasePath("docs/ja", undefined)).toBe("docs/ja");
  });

  it("re-anchors at the repo root and strips the leading slash for an absolute child", () => {
    expect(resolveBasePath("docs/ja", "/docs/specdojo")).toBe("docs/specdojo");
  });

  it("does not emit a leading slash when there is no parent", () => {
    expect(resolveBasePath("", "docs/ja")).toBe("docs/ja");
  });
});

describe("resolveDeliverablePath", () => {
  it("joins the item path onto the section base", () => {
    expect(resolveDeliverablePath("docs/ja/projects", "prj-overview.md")).toBe(
      "docs/ja/projects/prj-overview.md",
    );
  });

  it("falls back to the section base when the item has no path", () => {
    expect(resolveDeliverablePath("docs/ja/projects", undefined)).toBe("docs/ja/projects");
  });

  it("re-anchors at the repo root for an absolute item path", () => {
    expect(resolveDeliverablePath("docs/ja/projects", "/docs/other/file.md")).toBe(
      "docs/other/file.md",
    );
  });
});

describe("repository-qualified catalog paths", () => {
  it("keeps a <repo>: base and appends relative children inside that repository", () => {
    expect(resolveBasePath("", "app1:docs/ja/product")).toBe("app1:docs/ja/product");
    expect(resolveBasePath("app1:docs/ja", "product")).toBe("app1:docs/ja/product");
    expect(resolveDeliverablePath("app1:docs", "spec.md")).toBe("app1:docs/spec.md");
  });

  it("anchors a child at the repository root when the base is the repository root", () => {
    expect(resolveDeliverablePath("app1:", "spec.md")).toBe("app1:spec.md");
    expect(resolveDeliverablePath("app1:.", "spec.md")).toBe("app1:spec.md");
  });

  it("re-anchors a <repo>: child and a leading slash child regardless of the parent", () => {
    expect(resolveBasePath("docs/ja", "app1:docs")).toBe("app1:docs");
    expect(resolveDeliverablePath("app1:docs", "/docs/ja/x.md")).toBe("docs/ja/x.md");
  });
});
