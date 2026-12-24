import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  classifyDocLink,
  collectAmbiguousDocIds,
  collectExternalDocLinks,
  createAmbiguousWikilinkReporter,
  createUnresolvedWikilinkReporter,
  externalEntryHref,
  loadExternalProjectLinkSources,
  resolveProjectSiteUrl,
  selectExternalDocLinks,
  type ExternalProjectLinkSource,
} from "../../../packages/docs-site/.vitepress/external-links.js";
import { resolveExecRecordWikilink } from "../../../packages/docs-site/.vitepress/exec-record-links.js";
import { ownValue } from "../../../packages/docs-site/.vitepress/own-value.js";

function write(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function writeJson(filePath: string, value: unknown): void {
  write(filePath, JSON.stringify(value));
}

let parent: string;
let workspace: string;
let external: string;
let warnings: string[];
const warn = (message: string): void => {
  warnings.push(message);
};

beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), "specdojo-external-links-"));
  workspace = join(parent, "specdojo");
  external = join(parent, "lp-specdojo");
  mkdirSync(workspace, { recursive: true });
  mkdirSync(external, { recursive: true });
  warnings = [];
});

afterEach(() => {
  rmSync(parent, { recursive: true, force: true });
});

function source(overrides: Partial<ExternalProjectLinkSource> = {}): ExternalProjectLinkSource {
  return {
    alias: "lp",
    projectId: "prj-0002",
    root: external,
    sourceUrl: "https://github.com/example/lp-specdojo/blob/main",
    ...overrides,
  };
}

describe("loadExternalProjectLinkSources", () => {
  it("reads aliases with source_url and resolves path from the workspace root", () => {
    writeJson(join(workspace, ".specdojo/specdojo.config.json"), {
      version: 1,
      projects: {},
      external_projects: {
        lp: {
          path: "../lp-specdojo",
          project_id: "prj-0002",
          source_url: "https://github.com/example/lp-specdojo/blob/main/",
        },
        other: { path: "../other", project_id: "prj-0003" },
      },
    });

    const actual = loadExternalProjectLinkSources(workspace, {}, warn);

    expect(actual).toEqual([source()]);
    expect(warnings).toEqual([]);
  });

  it("applies the local config path override to a shared alias", () => {
    writeJson(join(workspace, ".specdojo/specdojo.config.json"), {
      version: 1,
      projects: {},
      external_projects: {
        lp: {
          path: "../missing",
          project_id: "prj-0002",
          source_url: "https://github.com/example/lp-specdojo/blob/main",
        },
      },
    });
    writeJson(join(workspace, ".specdojo/specdojo.local.config.json"), {
      version: 1,
      external_projects: { lp: { path: "../lp-specdojo", project_id: "prj-9999" } },
    });

    const actual = loadExternalProjectLinkSources(workspace, {}, warn);

    expect(actual).toEqual([source()]);
  });

  it("warns and skips a source_url that is not an http(s) URL", () => {
    writeJson(join(workspace, ".specdojo/specdojo.config.json"), {
      version: 1,
      projects: {},
      external_projects: {
        lp: { path: "../lp-specdojo", project_id: "prj-0002", source_url: "../lp-specdojo" },
      },
    });

    const actual = loadExternalProjectLinkSources(workspace, {}, warn);

    expect(actual).toEqual([]);
    expect(warnings).toEqual([
      'skip external project "lp": source_url must start with http:// or https://',
    ]);
  });
});

describe("externalEntryHref", () => {
  it("turns a line-suffixed doc index entry into a line anchor", () => {
    expect(
      externalEntryHref("https://github.com/o/r/blob/main", "docs/ja/projects/a b.yaml:42"),
    ).toBe("https://github.com/o/r/blob/main/docs/ja/projects/a%20b.yaml#L42");
  });

  const github = "https://github.com/o/r/blob/main";
  const site = "https://projects.example.org/";

  it("points a document on the project site to its rendered page", () => {
    expect(externalEntryHref(github, "docs/ja/projects/prj-0001/a b.md", site)).toBe(
      "https://projects.example.org/ja/projects/prj-0001/a%20b.html",
    );
    const yaml = "docs/ja/projects/prj-0001/010-x/dct-a.yaml";
    expect(externalEntryHref(github, yaml, site)).toBe(
      "https://projects.example.org/ja/projects/prj-0001/010-x/generated/dct-a.html",
    );
  });

  it("keeps source_url for documents that the project site does not render", () => {
    for (const entry of [
      "docs/ja/projects/prj-0001/execution/runs/register/PJR-X/20261211T000000Z-1/plan.md",
      "docs/ja/projects/prj-0001/execution/exec/results/r.md",
      "docs/ja/projects/prj-0001/execution/grade/generated/runs/a/plan.md",
      "docs/ja/projects/prj-0001/trash/old.md",
      "README.md",
    ]) {
      expect(externalEntryHref(github, entry, site)).toBe(`${github}/${entry}`);
    }
    expect(externalEntryHref(github, "docs/ja/projects/prj-0001/a.yaml:42", site)).toBe(
      `${github}/docs/ja/projects/prj-0001/a.yaml#L42`,
    );
  });
});

describe("resolveProjectSiteUrl", () => {
  it("is undefined without SPECDOJO_DOCS_PROJECT_SITE_URL so the default build keeps GitHub links", () => {
    expect(resolveProjectSiteUrl({})).toBeUndefined();
    expect(resolveProjectSiteUrl({ SPECDOJO_DOCS_PROJECT_SITE_URL: " " })).toBeUndefined();
  });

  it("normalizes the trailing slash and rejects a non-http(s) URL", () => {
    expect(
      resolveProjectSiteUrl({ SPECDOJO_DOCS_PROJECT_SITE_URL: "https://projects.example.org" }),
    ).toBe("https://projects.example.org/");
    expect(() => resolveProjectSiteUrl({ SPECDOJO_DOCS_PROJECT_SITE_URL: "projects" })).toThrow(
      /must start with http/,
    );
  });
});

describe("collectExternalDocLinks", () => {
  it("maps only the external project's doc ids from its doc index", () => {
    writeJson(join(external, ".specdojo/doc-index.json"), {
      entries: {
        "prj-0002:pjr-hepk-lp-content": "docs/ja/projects/prj-0002/pjr-hepk.md",
        "specdojo:pjr-rulebook": "docs/ja/specdojo/rulebooks/pjr-rulebook.md",
      },
    });

    const actual = collectExternalDocLinks([source()], warn);

    const link = {
      alias: "lp",
      href: "https://github.com/example/lp-specdojo/blob/main/docs/ja/projects/prj-0002/pjr-hepk.md",
    };
    // 別名で修飾した id でも同じ文書を引ける（PJR-ERGC）。
    expect(actual).toEqual({
      "prj-0002:pjr-hepk-lp-content": link,
      "lp:pjr-hepk-lp-content": link,
    });
  });

  it("distinguishes an external project that shares the local project ID by its alias and reports the ambiguous id (PJR-ERGC)", () => {
    writeJson(join(external, ".specdojo/doc-index.json"), {
      entries: {
        "prj-0001:pjr-tdcd-notice": "docs/ja/projects/prj-0001/pjr-tdcd.md",
        "prj-0001:prj-overview": "docs/ja/projects/prj-0001/prj-overview.md",
      },
    });
    const all = collectExternalDocLinks(
      [source({ alias: "lessons", projectId: "prj-0001" })],
      warn,
    );
    const localIds = new Set(["prj-0001:prj-overview"]);
    const links = selectExternalDocLinks(all, localIds);

    // 手元に無い id は今までどおり外部へ、手元にもある id は手元へ、別名の id は外部へ引く。
    expect(classifyDocLink("prj-0001:pjr-tdcd-notice", localIds, links).kind).toBe("external");
    expect(classifyDocLink("prj-0001:prj-overview", localIds, links)).toEqual({ kind: "local" });
    expect(classifyDocLink("lessons:prj-overview", localIds, links)).toEqual({
      kind: "external",
      href: "https://github.com/example/lp-specdojo/blob/main/docs/ja/projects/prj-0001/prj-overview.md",
    });

    const ambiguous = collectAmbiguousDocIds(all, localIds);
    expect(ambiguous).toEqual({ "prj-0001:prj-overview": "lessons" });
    const report = createAmbiguousWikilinkReporter(ambiguous, warn);
    report("prj-0001:prj-overview", "ja/a.md");
    report("prj-0001:prj-overview", "ja/a.md");
    report("lessons:prj-overview", "ja/a.md");
    report("prj-0001:pjr-tdcd-notice", "ja/a.md");
    expect(warnings).toEqual([
      'ambiguous wikilink "[[prj-0001:prj-overview]]" in ja/a.md: external project "lessons" has the same id; ' +
        "linked to the local document. Write [[lessons:prj-overview]] for the external one",
    ]);
  });

  it("scans the project's base_path when the external repository has no doc index", () => {
    writeJson(join(external, ".specdojo/specdojo.config.json"), {
      version: 1,
      projects: { "prj-0002": { base_path: "docs/ja/projects/prj-0002" } },
    });
    write(
      join(external, "docs/ja/projects/prj-0002/controls/pjr-hepk.md"),
      "---\nspecdojo:\n  id: prj-0002:pjr-hepk-lp-content\n  type: project\n---\n\n# x\n",
    );

    const actual = collectExternalDocLinks([source()], warn);

    expect(actual["prj-0002:pjr-hepk-lp-content"]?.href).toBe(
      "https://github.com/example/lp-specdojo/blob/main/docs/ja/projects/prj-0002/controls/pjr-hepk.md",
    );
  });

  it("maps to the project site when projectSiteUrl is given", () => {
    writeJson(join(external, ".specdojo/doc-index.json"), {
      entries: {
        "prj-0002:prj-overview": "docs/ja/projects/prj-0002/prj-overview.md",
      },
    });

    const actual = collectExternalDocLinks([source()], warn, {
      projectSiteUrl: "https://projects.example.org/",
    });

    expect(actual["prj-0002:prj-overview"]?.href).toBe(
      "https://projects.example.org/ja/projects/prj-0002/prj-overview.html",
    );
  });

  it("warns and skips an external repository that is not checked out", () => {
    const missing = join(parent, "missing");

    const actual = collectExternalDocLinks([source({ root: missing })], warn);

    expect(actual).toEqual({});
    expect(warnings).toEqual([`skip external project "lp": ${missing} not found`]);
  });
});

describe("ids named like built-in object members", () => {
  const names = ["constructor", "toString", "valueOf"];

  it.each(names)("leaves [[%s]] unresolved", (id) => {
    expect(classifyDocLink(id, new Set(), {})).toEqual({ kind: "unresolved" });
  });

  it("does not take [[constructor]] for a document of the repository", () => {
    const github = { repositoryUrl: "https://example.com/repo", branch: "main" };

    expect(resolveExecRecordWikilink("constructor", {}, github)).toBeUndefined();
  });

  it.each(names)("finds only own entries for %s", (id) => {
    expect(ownValue({}, id)).toBeUndefined();
    expect(ownValue(Object.fromEntries([[id, "href"]]), id)).toBe("href");
  });
});

describe("classifyDocLink", () => {
  const externalHref =
    "https://github.com/example/lp-specdojo/blob/main/docs/ja/projects/prj-0002/pjr-hepk.md";

  it("prefers the local doc index over an external URL for the same id", () => {
    const localIds = new Set(["prj-0002:pjr-hepk-lp-content"]);
    const links = selectExternalDocLinks(
      { "prj-0002:pjr-hepk-lp-content": { alias: "lp", href: externalHref } },
      localIds,
    );

    const actual = classifyDocLink("prj-0002:pjr-hepk-lp-content", localIds, links);

    expect(actual).toEqual({ kind: "local" });
    expect(links).toEqual({});
  });

  it("resolves an id missing from the local doc index to the external URL", () => {
    const actual = classifyDocLink("prj-0002:pjr-hepk-lp-content", new Set(), {
      "prj-0002:pjr-hepk-lp-content": { alias: "lp", href: externalHref },
    });

    expect(actual).toEqual({ kind: "external", href: externalHref });
  });

  it("leaves an id unresolved when its project is not declared in external_projects", () => {
    writeJson(join(workspace, ".specdojo/specdojo.config.json"), {
      version: 1,
      projects: {},
      external_projects: {
        other: {
          path: "../lp-specdojo",
          project_id: "prj-0003",
          source_url: "https://github.com/example/other/blob/main",
        },
      },
    });
    writeJson(join(external, ".specdojo/doc-index.json"), {
      entries: { "prj-0002:pjr-hepk-lp-content": "docs/ja/projects/prj-0002/pjr-hepk.md" },
    });
    const links = collectExternalDocLinks(
      loadExternalProjectLinkSources(workspace, {}, warn),
      warn,
    );

    const actual = classifyDocLink("prj-0002:pjr-hepk-lp-content", new Set(), links);

    expect(actual).toEqual({ kind: "unresolved" });
    expect(warnings).toEqual([]);
  });
});

describe("createUnresolvedWikilinkReporter", () => {
  it("warns once per document with the id and the document path", () => {
    const report = createUnresolvedWikilinkReporter(warn);

    report("prj-0002:pjr-hepk-lp-content", "ja/projects/prj-0001/a.md");
    report("prj-0002:pjr-hepk-lp-content", "ja/projects/prj-0001/a.md");
    report("prj-0002:pjr-hepk-lp-content", "ja/projects/prj-0001/b.md");

    expect(warnings).toEqual([
      'unresolved wikilink "[[prj-0002:pjr-hepk-lp-content]]" in ja/projects/prj-0001/a.md: not found in the local doc index nor in external_projects',
      'unresolved wikilink "[[prj-0002:pjr-hepk-lp-content]]" in ja/projects/prj-0001/b.md: not found in the local doc index nor in external_projects',
    ]);
  });

  it("does not warn for an id without a namespace prefix", () => {
    const report = createUnresolvedWikilinkReporter(warn);

    report("pjr-hepk-lp-content", "ja/projects/prj-0001/a.md");

    expect(warnings).toEqual([]);
  });
});
