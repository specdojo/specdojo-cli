import type { Command } from "./package-manager.js";
import type { Plan } from "./plan.js";

export interface UpdateOptions {
  repoRoot: string;
  /** Base of a relative --to path. Defaults to repoRoot. */
  cwd?: string;
  /** --to: a version, a dist-tag, or a tarball path. Defaults to latest. */
  to?: string;
  dryRun: boolean;
  yes: boolean;
  /** --done: ids of steps done by hand. */
  done?: string[];
}

export interface PackageSource {
  name: string;
  version: string;
  tarballPath?: string;
}

export interface UpdateDeps {
  write(text: string): void;
  ask(question: string): Promise<string>;
  /** Whether questions can be asked (stdin is a terminal). */
  interactive: boolean;
  resolveRegistryVersion(name: string, spec: string): Promise<string>;
  readTarballVersion(tarballPath: string): Promise<string>;
  /** Extracts the package under destinationDir and returns the package root. */
  materializePackage(source: PackageSource, destinationDir: string): Promise<string>;
  makeTempDir(): Promise<string>;
  removeDir(dir: string): Promise<void>;
  /** Runs a command without a shell and returns its exit code. */
  runCommand(command: Command, cwd: string): Promise<number>;
}

export interface UpdateOutcome {
  exitCode: number;
  plan: Plan;
  /** Ids of the steps that were run or confirmed. */
  completed: string[];
}

export const EXIT_OK: 0;
export const EXIT_FAILED: 1;
export const EXIT_STOPPED: 2;
export function installedVersion(repoRoot: string, name: string): string | undefined;
export function specdojoBinPath(repoRoot: string): string;
export function runUpdate(options: UpdateOptions, deps: UpdateDeps): Promise<UpdateOutcome>;
