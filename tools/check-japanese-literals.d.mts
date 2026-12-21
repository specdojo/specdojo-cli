export interface JapaneseLiteral {
  filePath: string;
  line: number;
  text: string;
}

export interface ExemptPath {
  path: string;
  reason: string;
}

export const MIGRATED_PATHS: readonly string[];
export const EXEMPT_PATHS: readonly ExemptPath[];

export function findJapaneseLiterals(sourceText: string, filePath: string): JapaneseLiteral[];

export function collectJapaneseLiterals(options?: {
  repositoryRoot?: string;
  exemptPaths?: readonly ExemptPath[];
}): JapaneseLiteral[];

export function findReturnedLiterals(
  literals: readonly JapaneseLiteral[],
  migratedPaths?: readonly string[],
): JapaneseLiteral[];

export function countByDirectory(literals: readonly JapaneseLiteral[]): [string, number][];
