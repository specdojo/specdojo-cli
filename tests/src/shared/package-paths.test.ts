import { readFileSync } from "node:fs";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  isBundledPackagePath,
  openableSpecdojoPackagePath,
  renderSpecdojoPackageRefs,
  specdojoPackageRef,
  specdojoPackageRootDir,
  specdojoPackageVersion,
} from "../../../src/shared/package-paths.js";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function repositoryPackageVersion(): string {
  const parsed: unknown = JSON.parse(
    readFileSync(path.join(repositoryRoot, "package.json"), "utf8"),
  );
  if (typeof parsed === "object" && parsed !== null && "version" in parsed) {
    const version = (parsed as { version: unknown }).version;
    if (typeof version === "string") return version;
  }
  throw new Error("test fixture: package.json に version がない");
}

const originalOverride = process.env.SPECDOJO_PACKAGE_ROOT;
const temporaryRoots: string[] = [];

afterEach(() => {
  if (originalOverride === undefined) delete process.env.SPECDOJO_PACKAGE_ROOT;
  else process.env.SPECDOJO_PACKAGE_ROOT = originalOverride;
  while (temporaryRoots.length > 0) rmSync(temporaryRoots.pop()!, { recursive: true, force: true });
});

describe("specdojoPackageVersion", () => {
  it("reports the version written in the package.json of the running CLI", () => {
    expect(specdojoPackageVersion()).toBe(repositoryPackageVersion());
  });

  it("ignores SPECDOJO_PACKAGE_ROOT because that variable redirects kata, not the CLI itself", () => {
    const other = mkdtempSync(path.join(tmpdir(), "specdojo-package-root-"));
    temporaryRoots.push(other);
    process.env.SPECDOJO_PACKAGE_ROOT = other;

    // kata の解決先は差し替わるが、報告する版は実行中の CLI のものを保つ。
    expect(specdojoPackageRootDir()).toBe(other);
    expect(specdojoPackageVersion()).toBe(repositoryPackageVersion());
  });
});

describe("isBundledPackagePath", () => {
  const repoRoot = path.resolve("/work/user-repo");
  const packageRoot = path.join(repoRoot, "node_modules", "specdojo");

  it("treats a path under the installed package as bundled", () => {
    const target = path.join(packageRoot, "docs/ja/specdojo/samples/opd-sample.md");

    expect(isBundledPackagePath(repoRoot, target, packageRoot)).toBe(true);
  });

  it("does not treat a path in the user repository as bundled", () => {
    expect(
      isBundledPackagePath(repoRoot, "docs/ja/specdojo/samples/opd-sample.md", packageRoot),
    ).toBe(false);
  });

  it("does not treat any path as bundled when the package root is the repository root", () => {
    expect(isBundledPackagePath(repoRoot, "docs/ja/specdojo/samples/opd-sample.md", repoRoot)).toBe(
      false,
    );
  });
});

// PJR-C9ST: 記録には導入のしかたに依存しない `specdojo:<path>` を書き、渡すときに開けるパスへ直す。
describe("specdojo:<path> package references", () => {
  const TEMPLATE = "docs/ja/specdojo/exec-templates/xp-common-conventions-template.md";

  // Node は CLI のモジュールの symlink を解決するため、実行中のパッケージのルートは実体のパスになる。
  function layout(kind: "npm" | "npm-link" | "pnpm" | "outside") {
    const parent = realpathSync(mkdtempSync(path.join(tmpdir(), "specdojo-package-ref-")));
    temporaryRoots.push(parent);
    const repo = path.join(parent, "repo");
    mkdirSync(path.join(repo, "node_modules"), { recursive: true });
    const link = path.join(repo, "node_modules", "specdojo");
    let packageRoot: string;
    if (kind === "npm") {
      packageRoot = link;
    } else if (kind === "pnpm") {
      packageRoot = path.join(repo, "node_modules/.pnpm/specdojo@1.0.0/node_modules/specdojo");
    } else {
      packageRoot = path.join(parent, kind === "npm-link" ? "specdojo-cli" : "global/specdojo");
    }
    mkdirSync(path.join(packageRoot, path.dirname(TEMPLATE)), { recursive: true });
    writeFileSync(path.join(packageRoot, TEMPLATE), "rules\n");
    if (kind === "npm-link" || kind === "pnpm") symlinkSync(packageRoot, link, "dir");
    return { repo, packageRoot };
  }

  it.each([
    ["npm", "node_modules/specdojo/"],
    ["npm-link", "node_modules/specdojo/"],
    ["pnpm", "node_modules/specdojo/"],
  ] as const)(
    "records %s installs as specdojo:<path> and renders the linked path",
    (kind, base) => {
      const { repo, packageRoot } = layout(kind);
      const ref = specdojoPackageRef(repo, path.join(packageRoot, TEMPLATE), packageRoot);
      expect(ref).toBe(`specdojo:${TEMPLATE}`);
      const rendered = openableSpecdojoPackagePath(TEMPLATE, repo, packageRoot);
      expect(rendered).toBe(`${base}${TEMPLATE}`);
      expect(readFileSync(path.join(repo, rendered!), "utf8")).toBe("rules\n");
    },
  );

  // PJR-D209: worktree が link 先から写した `node_modules/specdojo` は実体のディレクトリになる。
  it("renders the node_modules/specdojo path for an identical copy (a worktree's inherited copy)", () => {
    const { repo, packageRoot } = layout("outside");
    const copy = path.join(repo, "node_modules", "specdojo", TEMPLATE);
    mkdirSync(path.dirname(copy), { recursive: true });
    writeFileSync(copy, "rules\n");
    expect(openableSpecdojoPackagePath(TEMPLATE, repo, packageRoot)).toBe(
      `node_modules/specdojo/${TEMPLATE}`,
    );
  });

  it.each([
    ["no node_modules/specdojo (npx, global)", undefined],
    ["a different node_modules/specdojo version", "older rules\n"],
  ] as const)("embeds the file instead of an absolute path with %s", (_label, installed) => {
    const { repo, packageRoot } = layout("outside");
    if (installed === undefined) {
      rmSync(path.join(repo, "node_modules"), { recursive: true });
    } else {
      const copy = path.join(repo, "node_modules", "specdojo", TEMPLATE);
      mkdirSync(path.dirname(copy), { recursive: true });
      writeFileSync(copy, installed);
    }
    expect(specdojoPackageRef(repo, path.join(packageRoot, TEMPLATE), packageRoot)).toBe(
      `specdojo:${TEMPLATE}`,
    );
    expect(openableSpecdojoPackagePath(TEMPLATE, repo, packageRoot)).toBeUndefined();
    const text = `詳細 \`specdojo:${TEMPLATE}\` を読む。もう一度 \`specdojo:${TEMPLATE}\`。`;
    const rendered = renderSpecdojoPackageRefs(text, repo, packageRoot);
    expect(rendered).not.toContain(packageRoot);
    expect(rendered.startsWith(text)).toBe(true);
    expect(rendered).toContain("### 参照先の本文");
    expect(rendered.split(`#### \`specdojo:${TEMPLATE}\``)).toHaveLength(2);
    expect(rendered).toContain("```markdown\nrules\n```");
  });

  it("keeps the reference when the running CLI does not have the file", () => {
    const { repo, packageRoot } = layout("outside");
    const text = "`specdojo:docs/ja/specdojo/exec-templates/missing.md`";
    expect(renderSpecdojoPackageRefs(text, repo, packageRoot)).toBe(text);
  });

  it("uses a fence longer than the backticks in the embedded body", () => {
    const { repo, packageRoot } = layout("outside");
    rmSync(path.join(repo, "node_modules"), { recursive: true });
    writeFileSync(path.join(packageRoot, TEMPLATE), "```sh\nnpm test\n```\n");
    const rendered = renderSpecdojoPackageRefs(`\`specdojo:${TEMPLATE}\``, repo, packageRoot);
    expect(rendered).toContain("````markdown\n```sh\nnpm test\n```\n````");
  });

  it("keeps ejected files and SpecDojo's own repository out of specdojo:<path>", () => {
    const { repo, packageRoot } = layout("npm");
    expect(specdojoPackageRef(repo, path.join(repo, TEMPLATE), packageRoot)).toBeUndefined();
    expect(specdojoPackageRef(repo, path.join(repo, TEMPLATE), repo)).toBeUndefined();
  });

  it("rewrites only specdojo:docs/<path> and leaves wikilinks and other references", () => {
    const { repo, packageRoot } = layout("npm");
    const schema = path.join(packageRoot, "docs/specdojo/schemas/v1/x.yaml");
    mkdirSync(path.dirname(schema), { recursive: true });
    writeFileSync(schema, "type: object\n");
    const text = [
      `詳細 \`specdojo:${TEMPLATE}\` を読む。`,
      "`npm run validate:schema:file -- --schema specdojo:docs/specdojo/schemas/v1/x.yaml --data f`",
      "[[specdojo:pm-review-viewpoints|共通レビュー観点一覧]] と `specdojo:cdfd-overview-rulebook`",
      "`cli:docs/ja/specdojo/exec-templates/xep-template.md`",
    ].join("\n");
    expect(renderSpecdojoPackageRefs(text, repo, packageRoot)).toBe(
      [
        `詳細 \`node_modules/specdojo/${TEMPLATE}\` を読む。`,
        "`npm run validate:schema:file -- --schema node_modules/specdojo/docs/specdojo/schemas/v1/x.yaml --data f`",
        "[[specdojo:pm-review-viewpoints|共通レビュー観点一覧]] と `specdojo:cdfd-overview-rulebook`",
        "`cli:docs/ja/specdojo/exec-templates/xep-template.md`",
      ].join("\n"),
    );
  });
});
