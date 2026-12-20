import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DOC_STATUS_MEANING,
  docStatusLabels,
  docStatusMeaningHref,
  headingAnchor,
  readDocStatus,
} from "../../../packages/docs-site/.vitepress/theme/doc-status-view.js";

const meaningDocPath = fileURLToPath(
  new URL("../../../docs/ja/specdojo/standards/document-metadata-standard.md", import.meta.url),
);

describe("status shown on kata pages of the docs site", () => {
  it.each(["draft", "ready", "deprecated"] as const)(
    "reads %s from specdojo.status on a kata page",
    (status) => {
      expect(
        readDocStatus(
          { specdojo: { id: "specdojo:x-rulebook", status } },
          "ja/specdojo/rulebooks/x-rulebook.md",
        ),
      ).toEqual({ status, locale: "ja" });
    },
  );

  it("uses the locale of the page path", () => {
    expect(
      readDocStatus({ specdojo: { status: "ready" } }, "en/specdojo/guides/quick-start-guide.md"),
    ).toEqual({ status: "ready", locale: "en" });
  });

  it("shows nothing when the page has no status", () => {
    expect(readDocStatus({ specdojo: { id: "specdojo:x" } }, "ja/specdojo/guides/x.md")).toBe(
      undefined,
    );
    expect(readDocStatus({}, "ja/specdojo/guides/x.md")).toBe(undefined);
    expect(readDocStatus(undefined, "ja/specdojo/guides/x.md")).toBe(undefined);
  });

  it("ignores values outside draft, ready and deprecated", () => {
    expect(readDocStatus({ specdojo: { status: "done" } }, "ja/specdojo/guides/x.md")).toBe(
      undefined,
    );
  });

  it("does not read the status of the generated document in a template", () => {
    expect(
      readDocStatus(
        { specdojo: { frontmatter_template: { specdojo: { status: "draft" } } } },
        "ja/specdojo/templates/x-template.md",
      ),
    ).toBe(undefined);
  });

  it("shows nothing on pages outside the kata, standards and guides", () => {
    expect(
      readDocStatus(
        { specdojo: { status: "draft" } },
        "ja/projects/prj-0001/010-overview/prj-overview.md",
      ),
    ).toBe(undefined);
  });

  it("has a summary for every status in both locales", () => {
    for (const locale of ["ja", "en"] as const) {
      const labels = docStatusLabels(locale);
      expect(Object.keys(labels.summaries).sort()).toEqual(["deprecated", "draft", "ready"]);
    }
  });
});

describe("link to the meaning of status", () => {
  it("builds the anchor the same way as VitePress", () => {
    expect(headingAnchor("2.5. status の意味")).toBe("_2-5-status-の意味");
    expect(headingAnchor("1. Overview (Draft)")).toBe("_1-overview-draft");
  });

  it("points at a heading that exists in the metadata standard", () => {
    const headings = readFileSync(meaningDocPath, "utf8")
      .split("\n")
      .filter((line) => /^#{2,4} /.test(line))
      .map((line) => line.replace(/^#{2,4} /, ""));
    expect(headings).toContain(DOC_STATUS_MEANING.heading);
    expect(readFileSync(meaningDocPath, "utf8")).toContain(`id: ${DOC_STATUS_MEANING.docId}`);
  });

  it("appends the anchor to the document href", () => {
    expect(docStatusMeaningHref("/ja/specdojo/standards/document-metadata-standard.html")).toBe(
      "/ja/specdojo/standards/document-metadata-standard.html#_2-5-status-の意味",
    );
    expect(docStatusMeaningHref("")).toBe("#_2-5-status-の意味");
  });
});
