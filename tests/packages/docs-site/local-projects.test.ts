import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  buildProjectNavItem,
  listLocalProjects,
  type LocalProject,
} from "../../../packages/docs-site/.vitepress/project-nav.js";
import { isProjectsScopePath } from "../../../packages/docs-site/.vitepress/site-scope.js";

const local = (id: string, locale = "ja"): LocalProject => ({
  id,
  directory: `docs/${locale}/projects/${id}`,
});

describe("listLocalProjects", () => {
  let root: string;

  function writeConfig(content: string): void {
    mkdirSync(join(root, ".specdojo"), { recursive: true });
    writeFileSync(join(root, ".specdojo/specdojo.config.json"), content, "utf8");
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-local-projects-"));
    for (const directory of [
      "docs/ja/projects/prj-0001",
      "docs/ja/projects/prj-0009",
      "docs/en/projects/prj-0002",
      "docs/teams/prj-0003",
      "projects/prj-0004",
    ]) {
      mkdirSync(join(root, directory), { recursive: true });
    }
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("adds the projects that base_path places elsewhere under docs/", () => {
    writeConfig(
      JSON.stringify({
        version: 1,
        projects: {
          "prj-0001": { base_path: "docs/ja/projects/prj-0001" },
          "prj-0002": { base_path: "docs/en/projects/prj-0002/" },
          "prj-0003": { base_path: "docs/teams/prj-0003" },
          "prj-0004": { base_path: "projects/prj-0004" },
          "prj-0005": { base_path: "docs/en/projects/prj-0005" },
          "prj-0006": {},
        },
      }),
    );
    const ja = [local("prj-0001"), local("prj-0009")];

    expect(listLocalProjects(root)).toEqual([
      ...ja,
      local("prj-0002", "en"),
      { id: "prj-0003", directory: "docs/teams/prj-0003" },
    ]);
    // A site of the project documents only has no page for docs/teams/.
    expect(
      listLocalProjects(root, (directory) => isProjectsScopePath(`${directory}/index.md`)),
    ).toEqual([...ja, local("prj-0002", "en")]);
  });

  it("lists only docs/ja/projects/ without a readable configuration", () => {
    const ja = [local("prj-0001"), local("prj-0009")];
    expect(listLocalProjects(root)).toEqual(ja);

    writeConfig("{");
    expect(listLocalProjects(root)).toEqual(ja);
  });
});

describe("navigation of a docs/en project", () => {
  it.each([
    [{}, "/en/projects/prj-0002/"],
    [
      { "prj-0002:prj-overview": "docs/en/projects/prj-0002/020-definition/prj-overview.md" },
      "/en/projects/prj-0002/020-definition/prj-overview",
    ],
  ])("links to its overview or its top under /en/ (%j)", (localDocIndex, link) => {
    expect(
      buildProjectNavItem({
        localProjects: [local("prj-0002", "en")],
        localDocIndex,
        externalProjectIds: [],
        externalDocLinks: {},
      }),
    ).toEqual({ text: "プロジェクト", link });
  });
});
