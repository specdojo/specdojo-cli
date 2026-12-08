import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// このモジュールは開発時は src/shared/、npm 配布時は dist/shared/ にある。
// どちらの場合もモジュール位置から 2 階層上が SpecDojo package のルートになる。
//
// SPECDOJO_PACKAGE_ROOT は参照先の package を明示的に差し替える。利用リポジトリに kata を
// 持たない構成では、モジュール位置から求めた package が自動で参照されるため、単体テストの
// 一時ディレクトリが開発リポジトリの kata へ解決されてしまう。テストと検証では、この変数へ
// 一時ディレクトリを指定して解決範囲を閉じる。
function moduleRelativePackageRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
}

// 実行中の CLI 自身の package root。CLI が書く記録の schema など、kata ではなく CLI の版に
// 結び付く配布物はここから読む（SPECDOJO_PACKAGE_ROOT の差し替えを受けない）。
export function specdojoCliPackageRootDir(): string {
  return moduleRelativePackageRoot();
}

export function specdojoPackageRootDir(): string {
  const override = process.env.SPECDOJO_PACKAGE_ROOT;
  if (override && override.trim() !== "") return path.resolve(override);
  return moduleRelativePackageRoot();
}

// 配布物の Kata は、利用リポジトリに同じパスの eject が無いときだけ package 側へ解決される。
// SpecDojo 自身のリポジトリでは package root と repository root が一致するため、配布物とみなさない。
// `targetPath` は repository root からの相対パスか絶対パス。
export function isBundledPackagePath(
  repoRoot: string,
  targetPath: string,
  packageRoot: string = specdojoPackageRootDir(),
): boolean {
  const resolvedPackageRoot = path.resolve(packageRoot);
  if (resolvedPackageRoot === path.resolve(repoRoot)) return false;
  const fromPackage = path.relative(resolvedPackageRoot, path.resolve(repoRoot, targetPath));
  return fromPackage !== "" && !fromPackage.startsWith("..") && !path.isAbsolute(fromPackage);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// CLI が報告する版。`package.json` を唯一の出所とし、`npm version` の更新へ自動で追従する。
// SPECDOJO_PACKAGE_ROOT は kata の参照先を差し替えるための変数であり、実行中の CLI 自身の
// 版とは無関係なため、ここでは参照しない。
export function specdojoPackageVersion(): string {
  const packageJsonPath = path.join(moduleRelativePackageRoot(), "package.json");
  const parsed: unknown = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  if (isRecord(parsed) && typeof parsed.version === "string" && parsed.version !== "") {
    return parsed.version;
  }
  throw new Error(`version を読み取れません: ${packageJsonPath}`);
}
