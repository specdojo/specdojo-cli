/**
 * Replaces a temporary directory with a label, and shows the path below it with `/` on every OS,
 * so that Windows compares with the same snapshots.
 */
export function maskRoot(text: string, root: string, label = "<root>"): string {
  const masked = text.replaceAll(root, label);
  if (process.platform !== "win32") return masked;
  return masked
    .split(label)
    .map((part, index) =>
      index === 0 ? part : part.replace(/^[^\s`"'|)]*/, (below) => below.replaceAll("\\", "/")),
    )
    .join(label);
}
