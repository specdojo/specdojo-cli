import { isAbsolute, join, relative, resolve, sep } from "node:path";

// grade --worktree は作業ディレクトリを worktree へ移して走る。記録（結果・完了条件）の path、
// schema の行、完了条件のファイル名のハッシュは、記録を書き戻す先（元の作業ツリー）から数える
// 必要があり、worktree の場所から数えると深さがずれて別ファイルになる（PJR-SNAT）。
type GradeRecordRoot = { worktree: string; origin: string };

let recordRoot: GradeRecordRoot | undefined;

export function setGradeRecordRoot(root: GradeRecordRoot | undefined): void {
  recordRoot = root && { worktree: resolve(root.worktree), origin: resolve(root.origin) };
}

// worktree の内側にあるパスを、元の作業ツリーでの同じ位置へ写す。外側のパス（プロダクト
// リポジトリなど）は実体が同じなのでそのまま返す。
export function toRecordPath(path: string): string {
  if (!recordRoot) return path;
  const absolute = resolve(path);
  const inside = relative(recordRoot.worktree, absolute);
  if (inside === "") return recordRoot.origin;
  if (inside === ".." || inside.startsWith(`..${sep}`) || resolve(inside) === inside)
    return absolute;
  return join(recordRoot.origin, inside);
}

// rootDir が worktree の根なら元の作業ツリーの根に読み替える。それ以外の根は変えない。
export function toRecordRoot(rootDir: string): string {
  if (recordRoot && resolve(rootDir) === recordRoot.worktree) return recordRoot.origin;
  return rootDir;
}

// toRecordPath の逆。記録に残した相対パスを、rootDir から実際に開ける絶対パスへ戻す。worktree の
// 中の文書は worktree の側を指し、外側の文書（プロダクトリポジトリなど）は実体を指す（PJR-QQRN）。
export function resolveRecordPath(path: string, rootDir: string): string {
  if (!recordRoot || resolve(rootDir) !== recordRoot.worktree || isAbsolute(path))
    return resolve(rootDir, path);
  const recorded = resolve(recordRoot.origin, path);
  const inside = relative(recordRoot.origin, recorded);
  if (inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return recorded;
  return join(recordRoot.worktree, inside);
}
