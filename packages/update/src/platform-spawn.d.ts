export interface PlatformSpawn {
  command: string;
  args: string[];
  /** Spread into the spawn options. */
  options: { windowsVerbatimArguments?: true };
}

export function platformSpawn(
  command: string,
  args: readonly string[],
  options?: {
    platform?: NodeJS.Platform;
    env?: NodeJS.ProcessEnv;
    exists?: (path: string) => boolean;
  },
): PlatformSpawn;
