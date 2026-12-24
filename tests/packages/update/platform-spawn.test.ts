import { describe, expect, it } from "vitest";
import { platformSpawn } from "../../../packages/update/src/platform-spawn.js";
import { platformSpawn as cliPlatformSpawn } from "../../../src/shared/platform-spawn.js";

const NPM = "C:\\Program Files\\nodejs\\npm.cmd";
const ENV = { Path: 'C:\\Windows;"C:\\Program Files\\nodejs"', ComSpec: "C:\\Windows\\cmd.exe" };

describe("platformSpawn of @specdojo/update", () => {
  it("keeps the command unchanged on POSIX", () => {
    expect(platformSpawn("npm", ["view", "specdojo@^0.19.0"], { platform: "linux" })).toEqual({
      command: "npm",
      args: ["view", "specdojo@^0.19.0"],
      options: {},
    });
  });

  it("keeps the ^ of a version range and the metacharacters of --to on Windows", () => {
    const actual = platformSpawn("npm", ["install", "specdojo@^0.19.0", "a & b%PATH%"], {
      platform: "win32",
      env: ENV,
      exists: (file) => file === NPM,
    });

    expect(actual.command).toBe("C:\\Windows\\cmd.exe");
    expect(actual.options).toEqual({ windowsVerbatimArguments: true });
    // cmd.exe が 1 段、shim の `%*` がもう 1 段外して `^` が 1 つ残る。
    expect(actual.args.at(-1)).toContain('^^^"specdojo@^^^^0.19.0^^^"');
    expect(actual.args.at(-1)).toContain("^^^&");
  });

  it("escapes exactly like the CLI", () => {
    const args = ["specdojo@^0.19.0", 'a "b" \\', "C:\\dir\\", "100%"];
    const options = { platform: "win32" as const, env: ENV };
    const { options: _options, ...actual } = platformSpawn("npm", args, {
      ...options,
      exists: (file) => file === NPM,
    });
    const { windowsVerbatimArguments: _verbatim, ...expected } = cliPlatformSpawn(
      NPM,
      args,
      options,
    );
    expect(actual).toEqual(expected);
  });

  it("starts a standalone pnpm.exe directly", () => {
    const pnpm = "C:\\pnpm\\pnpm.exe";
    expect(
      platformSpawn("pnpm", ["add", "specdojo@^0.19.0"], {
        platform: "win32",
        env: { PATH: "C:\\pnpm" },
        exists: (file) => file === pnpm,
      }),
    ).toEqual({ command: pnpm, args: ["add", "specdojo@^0.19.0"], options: {} });
  });
});
