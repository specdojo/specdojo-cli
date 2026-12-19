import { describe, expect, it } from "vitest";
import {
  resolveExecRecordWikilink,
  rewriteExecRecordMarkdownHref,
  type GitHubSource,
} from "../../../packages/docs-site/.vitepress/exec-record-links.js";
import {
  TRASH_SRC_EXCLUDE,
  isTrashedSitePath,
} from "../../../packages/docs-site/.vitepress/trash-paths.js";

const source: GitHubSource = {
  repositoryUrl: "https://github.com/specdojo/specdojo",
  branch: "main",
};

describe("trashed documents on the docs site", () => {
  it("excludes every trash directory below docs from the page scan", () => {
    expect(TRASH_SRC_EXCLUDE).toEqual(["docs/**/trash/**"]);
  });

  it.each([
    "docs/ja/product/trash/cdfd-action.md",
    "docs/ja/specdojo/trash/opd-sample.md",
    "docs/ja/specdojo/trash/opr-sample.md",
    "docs/ja/projects/prj-0001/trash/generated/tml-index.md",
    "/ja/product/trash/cdfd-action",
  ])("treats %s as trashed", (path) => {
    expect(isTrashedSitePath(path)).toBe(true);
  });

  it("keeps similarly named directories and pages", () => {
    expect(isTrashedSitePath("docs/ja/product/trash-bin/cdfd-action.md")).toBe(false);
    expect(isTrashedSitePath("docs/ja/product/010-business-specs/trash.md")).toBe(false);
    expect(isTrashedSitePath(undefined)).toBe(false);
  });

  it("resolves a wikilink to a trashed document to its source file", () => {
    expect(
      resolveExecRecordWikilink(
        "prj-0001:cdfd-routine|旧 routine",
        { "prj-0001:cdfd-routine": "docs/ja/product/trash/cdfd-routine.md" },
        source,
      ),
    ).toEqual({
      displayText: "旧 routine",
      href: "https://github.com/specdojo/specdojo/blob/main/docs/ja/product/trash/cdfd-routine.md",
    });
  });

  it("resolves a wikilink to a trashed YAML document with a line suffix", () => {
    expect(
      resolveExecRecordWikilink(
        "prj-0001:tml-index",
        { "prj-0001:tml-index": "docs/ja/projects/prj-0001/trash/tml-index.yaml:3" },
        source,
      )?.href,
    ).toBe(
      "https://github.com/specdojo/specdojo/blob/main/docs/ja/projects/prj-0001/trash/tml-index.yaml",
    );
  });

  it("rewrites a relative Markdown link into trash to its source file", () => {
    expect(
      rewriteExecRecordMarkdownHref(
        "../trash/cdfd-routine.md#overview",
        "ja/product/010-business-specs/cdfd-overview.md",
        source,
      ),
    ).toBe(
      "https://github.com/specdojo/specdojo/blob/main/docs/ja/product/trash/cdfd-routine.md#overview",
    );
  });

  it("leaves links to published documents unchanged", () => {
    expect(
      resolveExecRecordWikilink(
        "cdfd-overview",
        { "cdfd-overview": "docs/ja/product/010-business-specs/cdfd-overview.md" },
        source,
      ),
    ).toBeUndefined();
  });
});
