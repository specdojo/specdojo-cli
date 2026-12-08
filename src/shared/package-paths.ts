import { existsSync, readFileSync, realpathSync } from "node:fs";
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

function realpathOrSelf(target: string): string {
  try {
    return realpathSync(target);
  } catch {
    return path.resolve(target);
  }
}

function insideRelative(root: string, target: string): string | undefined {
  const rel = path.relative(root, target);
  if (rel === "" || rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    return undefined;
  }
  return rel.split(path.sep).join("/");
}

function insideOrSame(root: string, target: string): string | undefined {
  return path.resolve(root) === path.resolve(target) ? "" : insideRelative(root, target);
}

// `specdojo:<path>` は SpecDojo のパッケージの中のパス（パッケージのルートからの相対）を表す。
// 導入のしかた（npm・pnpm・npm link・npx・global）で変わる置き場所を記録に残さないために使い、
// agent・reporter へ渡すときに `openableSpecdojoPackagePath` で開けるパスへ直す。
export const SPECDOJO_PACKAGE_REF_PREFIX = "specdojo:";

/**
 * `specdojo:<path>` for a file inside the SpecDojo package, or undefined when the file is outside
 * it or the package is the repository itself (SpecDojo's own repository keeps `docs/...`).
 */
export function specdojoPackageRef(
  repoRoot: string,
  absolutePath: string,
  packageRoot: string = specdojoPackageRootDir(),
): string | undefined {
  if (realpathOrSelf(packageRoot) === realpathOrSelf(repoRoot)) return undefined;
  const inside =
    insideRelative(path.resolve(packageRoot), path.resolve(absolutePath)) ??
    insideRelative(realpathOrSelf(packageRoot), realpathOrSelf(absolutePath));
  return inside ? `${SPECDOJO_PACKAGE_REF_PREFIX}${inside}` : undefined;
}

/**
 * The path an agent working in `repoRoot` can open for `specdojo:<packagePath>`. A package reached
 * through `<repoRoot>/node_modules/specdojo` (a real directory, or an npm link / pnpm symlink) is
 * written from that link; another package inside the repository is repository-relative; a package
 * outside the repository (npx, global install) is absolute.
 */
export function openableSpecdojoPackagePath(
  packagePath: string,
  repoRoot: string,
  packageRoot: string = specdojoPackageRootDir(),
): string {
  const join = (base: string): string => (base ? `${base}/${packagePath}` : packagePath);
  const linked = path.join(repoRoot, "node_modules", "specdojo");
  if (existsSync(linked) && realpathOrSelf(linked) === realpathOrSelf(packageRoot)) {
    return join("node_modules/specdojo");
  }
  const inside =
    insideOrSame(path.resolve(repoRoot), path.resolve(packageRoot)) ??
    insideOrSame(realpathOrSelf(repoRoot), realpathOrSelf(packageRoot));
  if (inside !== undefined) return join(inside);
  return join(path.resolve(packageRoot).replaceAll("\\", "/"));
}

// 規約の写しなど渡す文面の中の `specdojo:docs/...` を直す（schema 検査のコマンド例のように
// コードの一部に置かれることもある）。`[[specdojo:<id>]]` の wikilink や `specdojo:<id>` の
// 例示は `docs/` で始まらないため対象外。
const PACKAGE_REF = /(^|[^A-Za-z0-9._/:-])specdojo:(docs\/[^\s`)\]]+)/gmu;

export function renderSpecdojoPackageRefs(
  text: string,
  repoRoot: string,
  packageRoot: string = specdojoPackageRootDir(),
): string {
  return text.replace(
    PACKAGE_REF,
    (_match, before: string, packagePath: string) =>
      `${before}${openableSpecdojoPackagePath(packagePath, repoRoot, packageRoot)}`,
  );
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
