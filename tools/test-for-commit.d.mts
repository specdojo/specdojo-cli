export type TestSelection =
  | { mode: "full"; reason: string }
  | { mode: "documents"; kinds: string[]; selected: string[]; total: number };

export const PATH_ROUTING_DECLARATIONS: Readonly<Record<string, readonly string[]>>;

export function classifyChanges(
  changedPaths: readonly string[],
): { mode: "full"; reason: string } | { mode: "documents"; kinds: string[] };

export function documentKindsByTest(
  root: string,
  tests: readonly string[],
): Map<string, Set<string>>;

export function selectTests(root: string, changedPaths: readonly string[]): Promise<TestSelection>;

export interface RunTestsForCommitOptions {
  root?: string;
  list?: boolean;
  readStagedPaths?: (root: string) => string[];
  select?: (root: string, changedPaths: readonly string[]) => Promise<TestSelection>;
  run?: (root: string, files: readonly string[]) => number;
  write?: (message: string) => void;
}

export function runTestsForCommit(options?: RunTestsForCommitOptions): Promise<number>;
