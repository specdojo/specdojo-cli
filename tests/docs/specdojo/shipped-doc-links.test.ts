import { readFileSync, readdirSync } from "node:fs";
import { join, posix } from "node:path";
import { describe, expect, it } from "vitest";

// PJR-W008: after PJR-DK3Q the site is built from the product repository (specdojo-cli), which
// keeps the shipped documents (docs/<locale>/specdojo, docs/specdojo) and the product documents
// (docs/ja/product), and the project documents move to the project repository. A link from a
// shipped document into docs/<locale>/projects/ would break there, and a project-qualified
// wikilink only resolves when the site config declares its project in external_projects.

const repoRoot = join(import.meta.dirname, "..", "..", "..");
const SHIPPED_DIRS = ["docs/ja/specdojo", "docs/en/specdojo"];
const PRODUCT_DIR = "docs/ja/product";
const PROPOSED_CLI_CONFIG = "tests/fixtures/project-docs/specdojo-cli.config.json";

function listFiles(directory: string, pattern: RegExp): string[] {
  return readdirSync(join(repoRoot, directory), { withFileTypes: true })
    .flatMap((entry) => {
      const path = posix.join(directory, entry.name);
      if (entry.isDirectory()) {
        return entry.name === "generated" || entry.name === "node_modules"
          ? []
          : listFiles(path, pattern);
      }
      return pattern.test(entry.name) ? [path] : [];
    })
    .sort();
}

// テンプレートの wikilink は、型から作った利用者の project の文書を指す雛形のため対象にしない。
function shippedMarkdown(): string[] {
  return SHIPPED_DIRS.flatMap((dir) => listFiles(dir, /\.md$/u)).filter(
    (file) => !file.includes("/templates/"),
  );
}

// コードブロックとインラインコードの中は記法の説明であり、リンクではない。
// コードスパンは、開きと同じ数のバッククォートで閉じる（中に、数の違うバッククォートを書ける）。
function withoutCode(markdown: string): string {
  return markdown
    .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[^\n]*$/gmu, "")
    .replace(/(?<!`)(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/gu, "");
}

function linkableText(file: string): string {
  return withoutCode(readFileSync(join(repoRoot, file), "utf8"));
}

function productDocIds(): Set<string> {
  const ids = new Set<string>();
  for (const file of listFiles(PRODUCT_DIR, /\.(?:md|ya?ml)$/u)) {
    const id = /^ {0,2}id:\s*["']?([^"'\s]+)/mu.exec(readFileSync(join(repoRoot, file), "utf8"));
    if (id) ids.add(id[1]!);
  }
  return ids;
}

function declaredExternalProjects(): Set<string> {
  const config = JSON.parse(readFileSync(join(repoRoot, PROPOSED_CLI_CONFIG), "utf8")) as {
    external_projects?: Record<string, { project_id?: string }>;
  };
  return new Set(
    Object.values(config.external_projects ?? {}).flatMap((entry) =>
      entry.project_id ? [entry.project_id] : [],
    ),
  );
}

function projectsTarget(file: string, href: string): string | undefined {
  if (/^(?:[a-z][a-z+.-]*:|#|\/\/)/iu.test(href)) return undefined;
  const pathPart = href.split(/[?#]/u)[0]!;
  if (pathPart === "") return undefined;
  const target = pathPart.startsWith("/")
    ? posix.join("docs", pathPart)
    : posix.normalize(posix.join(posix.dirname(file), pathPart));
  return /^docs\/[a-z]{2}\/projects(?:\/|$)/u.test(target) ? target : undefined;
}

describe("links of the shipped documents after the repository split", () => {
  it("does not link into the project documents by path", () => {
    const findings = shippedMarkdown().flatMap((file) =>
      [...linkableText(file).matchAll(/\]\(([^)\s]+)/gu)].flatMap((match) => {
        const target = projectsTarget(file, match[1]!);
        return target ? [`${file}: ${match[1]} -> ${target}`] : [];
      }),
    );

    expect(findings).toEqual([]);
  });

  it("qualifies wikilinks to project documents with a project declared in external_projects", () => {
    const productIds = productDocIds();
    const externalProjects = declaredExternalProjects();

    const findings = shippedMarkdown().flatMap((file) =>
      [...linkableText(file).matchAll(/\[\[([a-z][a-z0-9:_-]+)/gu)].flatMap((match) => {
        const id = match[1]!;
        const separator = id.indexOf(":");
        if (separator === -1) {
          return productIds.has(id) ? [] : [`${file}: [[${id}]] is not a product document id`];
        }
        const namespace = id.slice(0, separator);
        return namespace === "specdojo" || externalProjects.has(namespace)
          ? []
          : [`${file}: [[${id}]] has no external project ${namespace}`];
      }),
    );

    expect(externalProjects).toEqual(new Set(["prj-0001", "prj-0002"]));
    expect(findings).toEqual([]);
  });

  it("ignores wikilinks only inside code spans closed by the same number of backticks", () => {
    expect(withoutCode("a `[[single]]` b [[outside]] c")).toBe("a  b [[outside]] c");
    expect(withoutCode("a `` [[double\\|x]] `code` `` b [[outside]] c")).toBe("a  b [[outside]] c");
    expect(withoutCode("`a` [[between]] ``b``")).toBe(" [[between]] ");
    expect(withoutCode("`` [[unclosed]] `")).toBe("`` [[unclosed]] `");
    expect(withoutCode("`open\n[[next-line]]\nclose`")).toContain("[[next-line]]");
  });

  it("detects a relative link into the project documents", () => {
    expect(
      projectsTarget(
        "docs/ja/specdojo/guides/x.md",
        "../../projects/prj-0001/020-project-definition/prj-overview.md",
      ),
    ).toBe("docs/ja/projects/prj-0001/020-project-definition/prj-overview.md");
    expect(projectsTarget("docs/ja/specdojo/guides/x.md", "../../product/a.md")).toBeUndefined();
  });
});
