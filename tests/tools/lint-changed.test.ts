import { describe, expect, it } from "vitest";
import {
  listChangedFiles,
  selectFiles,
  withYamlPages,
} from "../../packages/docs-lint/src/lint-changed.mjs";

describe("lint-changed listChangedFiles", () => {
  function fakeGit(hasHead: boolean, outputs: Record<string, string>) {
    const calls: string[] = [];
    const git = (args: string[]) => {
      const key = args.join(" ");
      calls.push(key);
      if (key === "rev-parse --verify --quiet HEAD") return { status: hasHead ? 0 : 1, stdout: "" };
      return { status: 0, stdout: outputs[key] ?? "" };
    };
    return { git, calls };
  }

  it("lists changes from HEAD and untracked files when the repository has a commit", () => {
    const { git, calls } = fakeGit(true, {
      "diff --name-only -z --diff-filter=ACMR HEAD": "docs/a.md\0",
      "ls-files -z --others --exclude-standard": "docs/new.md\0",
    });

    expect(listChangedFiles(git)).toEqual(["docs/a.md", "docs/new.md"]);
    expect(calls).not.toContain("ls-files -z --cached");
  });

  it("treats every indexed file as added when the repository has no commit yet", () => {
    const { git, calls } = fakeGit(false, {
      "ls-files -z --cached": "README.md\0docs/a.md\0",
      "ls-files -z --others --exclude-standard": "docs/new.md\0",
    });

    expect(listChangedFiles(git)).toEqual(["README.md", "docs/a.md", "docs/new.md"]);
    expect(calls).not.toContain("diff --name-only -z --diff-filter=ACMR HEAD");
  });
});

describe("lint-changed withYamlPages", () => {
  it("adds the existing display page of each changed YAML under docs/ja or docs/en", () => {
    const changed = [
      "docs/ja/a/ifx-index.yaml",
      "docs/en/b/pm-roles.yml",
      "docs/ja/a/no-page.yaml",
      "docs/specdojo/schemas/v1/x.schema.yaml",
      "src/x.ts",
    ];
    const pages = new Set(["docs/ja/a/generated/ifx-index.md", "docs/en/b/generated/pm-roles.md"]);

    const actual = withYamlPages(changed, (path: string) => pages.has(path));

    expect(selectFiles("md", actual)).toEqual([
      "docs/en/b/generated/pm-roles.md",
      "docs/ja/a/generated/ifx-index.md",
    ]);
  });
});

describe("lint-changed selectFiles", () => {
  const changed = ["README.md", "docs/a/b.md", "docs/a/c.mdx", "src/x.ts", "docs/a/b.md"];

  it("selects every changed Markdown file for md without duplicates", () => {
    expect(selectFiles("md", changed)).toEqual(["README.md", "docs/a/b.md"]);
  });

  it("selects only Markdown and MDX under docs for fm", () => {
    expect(selectFiles("fm", changed)).toEqual(["docs/a/b.md", "docs/a/c.mdx"]);
  });
});
