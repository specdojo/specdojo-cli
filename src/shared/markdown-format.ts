import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { format, getFileInfo, resolveConfig } from "prettier";

// 対象ファイルから上位へ辿り、最も近い .prettierignore を返す。Prettier CLI は cwd の
// .prettierignore を使うが、API の format は ignore を参照しないため、runner 側で探索する。
export function findPrettierIgnorePath(filePath: string): string | undefined {
  let directory = path.dirname(path.resolve(filePath));
  for (;;) {
    const candidate = path.join(directory, ".prettierignore");
    if (existsSync(candidate)) return candidate;
    const parent = path.dirname(directory);
    if (parent === directory) return undefined;
    directory = parent;
  }
}

// .prettierignore で除外されたファイル（exec の plan / result 履歴など）は、commit hook と
// 同様に runner の描画時にも整形しない。整形すると `_` を含む識別子と `_TODO_` の同居を
// 強調と解釈して本文を書き換える（PJR-19HX）。
export async function isPrettierIgnored(filePath: string): Promise<boolean> {
  const ignorePath = findPrettierIgnorePath(filePath);
  if (!ignorePath) return false;
  const info = await getFileInfo(path.resolve(filePath), { ignorePath });
  return info.ignored;
}

function normalizeTrailingNewline(source: string): string {
  return `${source.replace(/[\r\n]+$/u, "")}\n`;
}

// 書き出す文字列を、commit hook の prettier と同じ設定（.prettierrc と .prettierignore）で
// 整えて返す。parser は filePath の拡張子から決まるため、Markdown と YAML のどちらにも使える。
// ignore の対象は整えず、末尾改行だけを揃える（PJR-E338）。
export async function formatWithPrettier(source: string, filePath: string): Promise<string> {
  const normalized = normalizeTrailingNewline(source);
  try {
    if (await isPrettierIgnored(filePath)) return normalized;
    const config = await resolveConfig(filePath);
    const formatted = await format(normalized, {
      ...(config ?? {}),
      filepath: filePath,
    });
    return normalizeTrailingNewline(formatted);
  } catch (error) {
    const cause = error instanceof Error ? `: ${error.message}` : "";
    throw new Error(`Failed to format with Prettier: ${filePath}${cause}`, { cause: error });
  }
}

export async function formatMarkdownFile(filePath: string): Promise<void> {
  try {
    const source = await readFile(filePath, "utf8");
    // exec の plan / result は本文保護のため Prettier 対象外だが、runner が生成する
    // Markdown として末尾改行だけは同じ書き出し経路で必ず正規化する。
    const formatted = await formatWithPrettier(source, filePath);
    if (formatted !== source) await writeFile(filePath, formatted, "utf8");
  } catch (error) {
    const cause = error instanceof Error ? `: ${error.message}` : "";
    throw new Error(`Failed to format Markdown with Prettier: ${filePath}${cause}`);
  }
}
