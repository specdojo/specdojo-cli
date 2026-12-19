export type PackageManager = "npm" | "pnpm" | "yarn";

export interface DeclaredDependency {
  name: string;
  section: "dependencies" | "devDependencies";
  spec: string;
  form: "caret" | "tilde" | "exact" | "other";
}

export interface InstallTarget {
  dependency: DeclaredDependency;
  version: string;
  tarballPath?: string;
}

export interface Command {
  command: string;
  args: string[];
}

export const SPECDOJO_PACKAGE: string;
export const COMPANION_PACKAGES: readonly string[];
export function detectPackageManager(repoRoot: string): {
  manager: PackageManager;
  lockfile: string | undefined;
};
export function findDeclaredDependency(
  packageJson: unknown,
  name: string,
): DeclaredDependency | undefined;
export function buildInstallCommands(
  manager: PackageManager,
  targets: readonly InstallTarget[],
): Command[];
export function formatCommand(command: { command: string; args: readonly string[] }): string;
