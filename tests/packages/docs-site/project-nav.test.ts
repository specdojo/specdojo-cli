import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  classifyDocLink,
  collectExternalDocLinks,
  loadExternalProjectLinkSources,
  selectExternalDocLinks,
} from "../../../packages/docs-site/.vitepress/external-links.js";
import { buildProjectNavItem } from "../../../packages/docs-site/.vitepress/project-nav.js";

const OVERVIEW_ENTRY = "docs/ja/projects/prj-0001/020-project-definition/prj-overview.md";
const PROJECT_SOURCE_URL = "https://github.com/specdojo/specdojo-specdojo/blob/develop";

const local = (id: string) => ({ id, directory: `docs/ja/projects/${id}` });

let warnings: string[];
const warn = (message: string): void => {
  warnings.push(message);
};

beforeEach(() => {
  warnings = [];
});

describe("buildProjectNavItem", () => {
  it("links a single local project to its overview page", () => {
    const actual = buildProjectNavItem(
      {
        localProjects: [local("prj-0001")],
        localDocIndex: { "prj-0001:prj-overview": OVERVIEW_ENTRY },
        externalProjectIds: [],
        externalDocLinks: {},
      },
      warn,
    );

    expect(actual).toEqual({
      text: "プロジェクト",
      link: "/ja/projects/prj-0001/020-project-definition/prj-overview",
    });
  });

  it("lists local projects in id order and links one without an overview to its top", () => {
    const actual = buildProjectNavItem(
      {
        localProjects: [local("prj-0002"), local("prj-0001")],
        localDocIndex: { "prj-0001:prj-overview": OVERVIEW_ENTRY },
        externalProjectIds: [],
        externalDocLinks: {},
      },
      warn,
    );

    expect(actual).toEqual({
      text: "プロジェクト",
      items: [
        { text: "prj-0001", link: "/ja/projects/prj-0001/020-project-definition/prj-overview" },
        { text: "prj-0002", link: "/ja/projects/prj-0002/" },
      ],
    });
  });

  it("links an external project to the overview in its repository when no project is local", () => {
    const href = `${PROJECT_SOURCE_URL}/${OVERVIEW_ENTRY}`;

    const actual = buildProjectNavItem(
      {
        localProjects: [],
        localDocIndex: {},
        externalProjectIds: ["prj-0001"],
        externalDocLinks: { "prj-0001:prj-overview": { alias: "prj-0001", href } },
      },
      warn,
    );

    expect(actual).toEqual({ text: "プロジェクト", link: href });
    expect(warnings).toEqual([]);
  });

  it("prefers the local project over an external declaration of the same id", () => {
    const actual = buildProjectNavItem(
      {
        localProjects: [local("prj-0001")],
        localDocIndex: { "prj-0001:prj-overview": OVERVIEW_ENTRY },
        externalProjectIds: ["prj-0001"],
        externalDocLinks: {},
      },
      warn,
    );

    expect(actual).toEqual({
      text: "プロジェクト",
      link: "/ja/projects/prj-0001/020-project-definition/prj-overview",
    });
    expect(warnings).toEqual([]);
  });

  it("omits the entry and warns when an external project has no overview to link", () => {
    const actual = buildProjectNavItem(
      {
        localProjects: [],
        localDocIndex: {},
        externalProjectIds: ["prj-0001"],
        externalDocLinks: {},
      },
      warn,
    );

    expect(actual).toBeUndefined();
    expect(warnings).toEqual([
      "skip external project prj-0001 in the navigation: prj-0001:prj-overview is not found in its repository",
    ]);
  });
});

// PJR-W008: specdojo-cli（プロダクトリポジトリ）のサイトは project の文書を持たず、prj-0001・prj-0002 の
// 文書は specdojo-specdojo（プロジェクトリポジトリ）を external_projects で宣言して URL へ引く。
describe("site of the product repository after the split", () => {
  let parent: string;
  let cli: string;
  let project: string;

  function write(filePath: string, content: string): void {
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, content, "utf8");
  }

  function writeCliConfig(): void {
    write(
      join(cli, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: {},
        external_projects: {
          "prj-0001": {
            path: "../specdojo-specdojo",
            project_id: "prj-0001",
            source_url: PROJECT_SOURCE_URL,
          },
          "prj-0002": {
            path: "../specdojo-specdojo",
            project_id: "prj-0002",
            source_url: PROJECT_SOURCE_URL,
          },
        },
      }),
    );
  }

  beforeEach(() => {
    parent = mkdtempSync(join(tmpdir(), "specdojo-split-site-"));
    cli = join(parent, "specdojo-cli");
    project = join(parent, "specdojo-specdojo");
    mkdirSync(cli, { recursive: true });
    writeCliConfig();
  });

  afterEach(() => {
    rmSync(parent, { recursive: true, force: true });
  });

  function resolveSite(): {
    nav: ReturnType<typeof buildProjectNavItem>;
    hrefOf: (id: string) => string | undefined;
  } {
    const sources = loadExternalProjectLinkSources(cli, {}, warn);
    const localIds = new Set(["specdojo:pjr-rulebook"]);
    const links = selectExternalDocLinks(collectExternalDocLinks(sources, warn), localIds);
    const nav = buildProjectNavItem(
      {
        localProjects: [],
        localDocIndex: {},
        externalProjectIds: sources.map((source) => source.projectId),
        externalDocLinks: links,
      },
      warn,
    );
    const hrefOf = (id: string): string | undefined => {
      const target = classifyDocLink(id, localIds, links);
      return target.kind === "external" ? target.href : undefined;
    };
    return { nav, hrefOf };
  }

  it("links register items, YAML documents, run records and the project entry to the project repository", () => {
    write(
      join(project, ".specdojo/doc-index.json"),
      JSON.stringify({
        entries: {
          "prj-0001:prj-overview": OVERVIEW_ENTRY,
          "prj-0001:pjr-27z9-codex-bwrap-proc-mount":
            "docs/ja/projects/prj-0001/controls/project-register/pjr-27z9-codex-bwrap-proc-mount.md",
          "prj-0001:dct-kata": "docs/ja/projects/prj-0001/010-deliverables-catalog/dct-kata.yaml:3",
          "prj-0001:xer-pjr-w008-20261206t090307z-18bdc651":
            "docs/ja/projects/prj-0001/execution/runs/register/PJR-W008/20261206T090307Z-18bdc651/result.md",
          "prj-0002:prj-overview":
            "docs/ja/projects/prj-0002/020-project-definition/prj-overview.md",
        },
      }),
    );

    const { nav, hrefOf } = resolveSite();

    expect(hrefOf("prj-0001:pjr-27z9-codex-bwrap-proc-mount")).toBe(
      `${PROJECT_SOURCE_URL}/docs/ja/projects/prj-0001/controls/project-register/pjr-27z9-codex-bwrap-proc-mount.md`,
    );
    expect(hrefOf("prj-0001:dct-kata")).toBe(
      `${PROJECT_SOURCE_URL}/docs/ja/projects/prj-0001/010-deliverables-catalog/dct-kata.yaml#L3`,
    );
    expect(hrefOf("prj-0001:xer-pjr-w008-20261206t090307z-18bdc651")).toBe(
      `${PROJECT_SOURCE_URL}/docs/ja/projects/prj-0001/execution/runs/register/PJR-W008/20261206T090307Z-18bdc651/result.md`,
    );
    expect(hrefOf("specdojo:pjr-rulebook")).toBeUndefined();
    expect(nav).toEqual({
      text: "プロジェクト",
      items: [
        { text: "prj-0001", link: `${PROJECT_SOURCE_URL}/${OVERVIEW_ENTRY}` },
        {
          text: "prj-0002",
          link: `${PROJECT_SOURCE_URL}/docs/ja/projects/prj-0002/020-project-definition/prj-overview.md`,
        },
      ],
    });
    expect(warnings).toEqual([]);
  });

  it("warns and leaves the project links and entry out when the project repository is not checked out", () => {
    const { nav, hrefOf } = resolveSite();

    expect(hrefOf("prj-0001:pjr-27z9-codex-bwrap-proc-mount")).toBeUndefined();
    expect(nav).toBeUndefined();
    expect(warnings).toEqual([
      `skip external project "prj-0001": ${project} not found`,
      `skip external project "prj-0002": ${project} not found`,
      "skip external project prj-0001 in the navigation: prj-0001:prj-overview is not found in its repository",
      "skip external project prj-0002 in the navigation: prj-0002:prj-overview is not found in its repository",
    ]);
  });
});
