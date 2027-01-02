import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

/**
 * 統括の文書サイトの試験に使う、複数のリポジトリの一式。
 *
 * - `hub`: 統括 prj-0000 の作業ツリー（主の作業ツリー）。同じリポジトリの prj-0001 の統合ブランチは
 *   `hub-prj-0001` に取り出してある。
 * - `other`: 別のリポジトリ。`hub` と同じ ID の prj-0001 と、`hub` と同じ名前のプロダクト shop を持つ。
 * - `common`: 両方の prj-0001 が使うプロダクト。
 */
export type CoordinatorDocsFixture = {
  base: string;
  hub: string;
  worktree: string;
  other: string;
};

export function writeFixtureFile(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, "utf8");
}

export function doc(id: string, title: string, body = ""): string {
  return `---\nspecdojo:\n  id: ${id}\n---\n\n# ${title}\n\n${body}\n`;
}

/** フォルダの中のすべてのファイルと中身。書き込んでいないことを比べる。 */
export function snapshotTree(directory: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(directory, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
      .map((file) => [relative(directory, file), readFileSync(file, "utf8")]),
  );
}

// Git を起動せずに、読み取りに要る管理のファイルだけを置く。
function writeBranch(gitDir: string, commonDir: string, branch: string): void {
  writeFixtureFile(join(gitDir, "HEAD"), `ref: refs/heads/${branch}\n`);
  writeFixtureFile(join(commonDir, "refs/heads", ...branch.split("/")), `${"0".repeat(40)}\n`);
}

function writeConfig(root: string, config: Record<string, unknown>): void {
  writeFixtureFile(
    join(root, ".specdojo/specdojo.config.json"),
    `${JSON.stringify({ version: 1, ...config }, null, 2)}\n`,
  );
}

/** 文書サイトを入れた利用リポジトリと同じように、`vue` などを解決できるようにする。 */
export function linkDocsSiteDependencies(hub: string): void {
  symlinkSync(
    join(import.meta.dirname, "../../packages/docs-site/node_modules"),
    join(hub, "node_modules"),
    "dir",
  );
}

export function createCoordinatorDocsFixture(): CoordinatorDocsFixture {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-coordinator-docs-")));
  const hub = join(base, "hub");
  const worktree = join(base, "hub-prj-0001");
  const other = join(base, "other");

  const hubConfig = {
    current_project: "prj-0000",
    external_projects: {
      partner: {
        path: "../other",
        project_id: "prj-0001",
        source_url: "https://example.com/other",
      },
      missing: { path: "../missing", project_id: "prj-0009" },
    },
    projects: {
      "prj-0000": {
        base_path: "docs/ja/projects/prj-0000",
        coordinator: { manages: ["prj-0001", "prj-0002", "partner", "missing"] },
      },
      "prj-0001": {
        base_path: "docs/ja/projects/prj-0001",
        integration_branch: "project/prj-0001/develop",
        repos: [
          { name: "shop", path: "../shop" },
          { name: "common", path: "../common" },
        ],
      },
      "prj-0002": {
        base_path: "docs/ja/projects/prj-0002",
        integration_branch: "project/prj-0002/develop",
      },
    },
  };
  writeConfig(hub, hubConfig);
  writeConfig(worktree, hubConfig);
  writeBranch(join(hub, ".git"), join(hub, ".git"), "project/prj-0000/develop");
  const linked = join(hub, ".git/worktrees/hub-prj-0001");
  writeBranch(linked, join(hub, ".git"), "project/prj-0001/develop");
  writeFixtureFile(join(linked, "commondir"), "../..\n");
  writeFixtureFile(join(linked, "gitdir"), `${join(worktree, ".git")}\n`);
  writeFixtureFile(join(worktree, ".git"), `gitdir: ${linked}\n`);

  writeFixtureFile(
    join(hub, "docs/ja/projects/prj-0000/prj-overview.md"),
    doc("prj-0000:prj-overview", "Hub", "hub body"),
  );
  // 統括の作業ツリーに残った古い写し。表示してはいけない。
  writeFixtureFile(
    join(hub, "docs/ja/projects/prj-0001/stale.md"),
    doc("prj-0001:stale", "Stale copy"),
  );
  writeFixtureFile(
    join(worktree, "docs/ja/projects/prj-0001/020-definition/prj-overview.md"),
    doc("prj-0001:prj-overview", "Local overview", "[[cdfd-shop]] [[common:cdfd-common]]"),
  );
  writeFixtureFile(join(base, "shop/docs/ja/product/a.md"), doc("cdfd-shop", "Local shop"));
  writeFixtureFile(join(base, "common/docs/ja/product/c.md"), doc("cdfd-common", "Common"));

  writeConfig(other, {
    projects: {
      "prj-0001": {
        base_path: "docs/plan",
        execution_path: "runs",
        repos: [
          { name: "shop", path: "../other-shop" },
          { name: "common", path: "../common" },
        ],
      },
    },
  });
  writeBranch(join(other, ".git"), join(other, ".git"), "main");
  writeFixtureFile(
    join(other, "docs/plan/prj-overview.md"),
    doc("prj-0001:prj-overview", "Partner overview", "[[cdfd-shop]] [[prj-0001:scope]]"),
  );
  writeFixtureFile(join(other, "docs/plan/scope.md"), doc("prj-0001:scope", "Partner scope"));
  writeFixtureFile(join(base, "other-shop/docs/ja/product/a.md"), doc("cdfd-shop", "Partner shop"));
  return { base, hub, worktree, other };
}
