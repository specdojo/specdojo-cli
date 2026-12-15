// テストの置き場（ファイルかディレクトリ）に、テストのファイルが入るか。パスはどちらも `/` 区切りとする。
export function matchesTestPath(file: string, testPath: string): boolean {
  const normalized = testPath.replace(/^\.\//, "");
  if (file === normalized) return true;
  return file.startsWith(normalized.endsWith("/") ? normalized : `${normalized}/`);
}
