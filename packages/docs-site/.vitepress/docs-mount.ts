import { existsSync, readdirSync } from "node:fs";
import * as path from "node:path";
import {
  copyIfChanged,
  isSkippedProductEntry,
  rewritePage,
  writeIfChanged,
} from "./product-repos.js";
import type { Warn } from "./product-repos.js";
import { createStagingSource } from "./staging-sources.js";
import type { StagingSource } from "./staging-sources.js";

// 利用リポジトリの外にある文書のフォルダを、閲覧用ツリーの決まった場所へ取り込む（統括の dev）。
// 管理する側のリポジトリは読むだけで、書き込まない。文書と画像だけを写し、実行の記録・trash/・
// ロック・認証情報のファイルは写さない。

export type DocsMount = {
  kind: "project" | "product";
  // 画面に出す名前。
  text: string;
  // 取り込むフォルダ（絶対パス）。
  sourceDir: string;
  // 閲覧用ツリーでの置き場所（"docs/ja/projects/<name>" など、区切りは "/"）。
  siteDir: string;
  // sourceDir から見た実行の記録のフォルダ（区切りは "/"）。この下は generated/ だけを写す。
  executionDirs: readonly string[];
  // index.md が無いときに置く入口のページ。写し終えた後に呼ぶ。
  renderIndexPage: (stagingRoot: string) => string;
};

const MOUNTED_EXTENSIONS = new Set([
  ".md",
  ".yaml",
  ".yml",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".svg",
  ".webp",
  ".avif",
]);
const SKIPPED_NAMES = new Set(["trash", "secrets", "credentials"]);
const CREDENTIAL_FILE = /^(?:secrets?|credentials?)\.ya?ml$/i;

// 写さないフォルダかその中か。監視からも外すため、フォルダのパスでも判定できるようにする。
export function isSkippedMountPath(
  relativePath: string,
  executionDirs: readonly string[],
): boolean {
  const normalized = relativePath.split(path.sep).join("/");
  if (
    normalized.split("/").some((name) => isSkippedProductEntry(name) || SKIPPED_NAMES.has(name))
  ) {
    return true;
  }
  return executionDirs.some((dir) => {
    if (!normalized.startsWith(`${dir}/`)) return false;
    const within = normalized.slice(dir.length + 1);
    return within !== "generated" && !within.startsWith("generated/");
  });
}

export function isMountedFile(relativePath: string, executionDirs: readonly string[]): boolean {
  return (
    MOUNTED_EXTENSIONS.has(path.extname(relativePath).toLowerCase()) &&
    !CREDENTIAL_FILE.test(path.basename(relativePath)) &&
    !isSkippedMountPath(relativePath, executionDirs)
  );
}

// シンボリックリンクはたどらない（withFileTypes はリンクを file でも directory でもないものとして返す）。
function listMountFiles(mount: DocsMount): string[] {
  const files: string[] = [];
  const visit = (relativeDir: string): void => {
    let entries;
    try {
      entries = readdirSync(path.join(mount.sourceDir, relativeDir), { withFileTypes: true });
    } catch (error) {
      // 走査の途中で消えたフォルダ（切り替え中の作業ツリーなど）は、無いものとして続ける。
      if (relativeDir !== "" && (error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries) {
      const relativePath = path.join(relativeDir, entry.name);
      if (entry.isDirectory()) {
        if (!isSkippedMountPath(relativePath, mount.executionDirs)) visit(relativePath);
      } else if (entry.isFile() && isMountedFile(relativePath, mount.executionDirs)) {
        files.push(relativePath);
      }
    }
  };
  visit("");
  return files.sort();
}

export function stageDocsMount(
  mount: DocsMount,
  stagingRoot: string,
  warn: Warn = console.warn,
): string[] {
  const siteDir = path.normalize(mount.siteDir);
  const files: string[] = [];
  for (const file of listMountFiles(mount)) {
    const relativePath = path.join(siteDir, file);
    try {
      copyIfChanged(path.join(mount.sourceDir, file), path.join(stagingRoot, relativePath));
      files.push(relativePath);
    } catch (error) {
      // 1 件の読めないファイルで、ほかの文書まで表示できなくしない。
      const { code, message } = error as NodeJS.ErrnoException;
      if (code !== "ENOENT") warn(`[coordinator] skip ${file} of ${mount.text}: ${message}`);
    }
  }
  const indexPath = path.join(siteDir, "index.md");
  if (!files.includes(indexPath)) {
    writeIfChanged(path.join(stagingRoot, indexPath), mount.renderIndexPage(stagingRoot));
    files.push(indexPath);
  }
  return files;
}

// dev の途中で、取り込む側に index.md が無いときの入口のページを、今の文書から作り直し、その内容を返す。
// previous は前に返した内容。
export function refreshMountIndexPage(
  mount: DocsMount,
  stagingRoot: string,
  previous: string | undefined,
): string | undefined {
  if (existsSync(path.join(mount.sourceDir, "index.md"))) return undefined;
  const content = mount.renderIndexPage(stagingRoot);
  const indexPath = path.join(stagingRoot, path.normalize(mount.siteDir), "index.md");
  rewritePage(indexPath, content, previous);
  return content;
}

export function createDocsMountSource(mount: DocsMount, stagingRoot: string): StagingSource {
  return createStagingSource({
    sourceDir: mount.sourceDir,
    destinationDir: path.join(stagingRoot, path.normalize(mount.siteDir)),
    accepts: (relativePath) => isMountedFile(relativePath, mount.executionDirs),
    fallback: (relativePath) =>
      relativePath === "index.md" ? mount.renderIndexPage(stagingRoot) : undefined,
  });
}

// 取り込まないフォルダ（件数の多い実行の記録など）を監視しないための、Vite の watch.ignored の判定。
export function createMountWatchIgnore(mounts: readonly DocsMount[]): (file: string) => boolean {
  const roots = mounts.map((mount) => ({ mount, prefix: mount.sourceDir + path.sep }));
  return (file) => {
    const normalized = path.normalize(file);
    const containing = roots.filter(({ prefix }) => normalized.startsWith(prefix));
    return (
      containing.length > 0 &&
      containing.every(({ mount, prefix }) =>
        isSkippedMountPath(normalized.slice(prefix.length), mount.executionDirs),
      )
    );
  };
}
