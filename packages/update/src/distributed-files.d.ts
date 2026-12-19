export interface DistributedFiles {
  version: 1;
  files: Record<string, { sha256: string; specdojo_version: string }>;
}

export const DISTRIBUTED_FILES_PATH: string;
export function hashContent(content: string | Buffer): string;
export function readDistributedFiles(repoRoot: string): DistributedFiles;
export function serializeDistributedFiles(record: DistributedFiles): string;
export function recordDistributedFiles(
  repoRoot: string,
  relPaths: readonly string[],
  specdojoVersion: string,
): Promise<boolean>;
