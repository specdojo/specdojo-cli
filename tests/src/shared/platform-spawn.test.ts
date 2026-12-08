import { afterEach, beforeEach, describe, expect, it } from "vitest";
import path from "node:path";
import {
  binShimName,
  directoryLinkType,
  isWindowsShim,
  npmExecutable,
  platformSpawn,
  platformSpawnOptions,
  shellCommandSpawn,
  spawnInvocation,
  tsxCliPath,
} from "../../../src/shared/platform-spawn.js";

const originalPlatform = Object.getOwnPropertyDescriptor(process, "platform");

function setPlatform(value: NodeJS.Platform): void {
  Object.defineProperty(process, "platform", { value, configurable: true });
}

afterEach(() => {
  if (originalPlatform) Object.defineProperty(process, "platform", originalPlatform);
});

describe("platformSpawn on POSIX", () => {
  beforeEach(() => setPlatform("linux"));

  it("leaves the command and arguments as they are", () => {
    const actual = platformSpawn("npm", ["run", "test:unit"]);

    expect(actual).toEqual({ command: "npm", args: ["run", "test:unit"] });
    expect(platformSpawnOptions(actual)).toEqual({});
  });

  it("keeps environment-like metacharacters in argv rather than a shell command", () => {
    const args = ["/tmp/a & b", "$(echo injected)", "100%PATH%", 'a"b', "line\nbreak"];
    expect(platformSpawn("npm", args, { env: { ComSpec: "unused.exe" } })).toEqual({
      command: "npm",
      args,
    });
  });
});

describe("platformSpawn on Windows", () => {
  beforeEach(() => setPlatform("win32"));

  it("starts npm.cmd through cmd.exe so shell: false does not fail with EINVAL", () => {
    const actual = platformSpawn(npmExecutable(), ["run", "test:unit"], {
      env: { ComSpec: "C:\\Windows\\System32\\cmd.exe" },
    });

    expect(actual).toEqual({
      command: "C:\\Windows\\System32\\cmd.exe",
      args: ["/d", "/s", "/c", '"npm.cmd ^^^"run^^^" ^^^"test:unit^^^""'],
      windowsVerbatimArguments: true,
    });
    expect(platformSpawnOptions(actual)).toEqual({ windowsVerbatimArguments: true });
  });

  it("falls back to cmd.exe when ComSpec is not set", () => {
    const actual = platformSpawn("npm.cmd", ["ci"], { env: {} });

    expect(actual.command).toBe("cmd.exe");
  });

  it("passes a trusted COMSPEC path as the executable without joining it to argv", () => {
    const actual = platformSpawn("npm.cmd", ["ci"], {
      env: { COMSPEC: "C:\\Program Files\\Command Processor\\cmd.exe" },
    });

    expect(actual.command).toBe("C:\\Program Files\\Command Processor\\cmd.exe");
    expect(actual.args).toEqual(["/d", "/s", "/c", '"npm.cmd ^^^"ci^^^""']);
  });

  it("escapes spaces in the shim path and cmd.exe metacharacters in arguments", () => {
    const shim = "C:\\Program Files\\repo\\node_modules\\.bin\\specdojo.cmd";

    const actual = platformSpawn(shim, ["register", "add", "--title", 'a & b "c" 100%'], {
      env: { ComSpec: "cmd.exe" },
    });

    expect(actual.args.slice(0, 3)).toEqual(["/d", "/s", "/c"]);
    expect(actual.args[3]).toBe(
      '"C:\\Program^ Files\\repo\\node_modules\\.bin\\specdojo.cmd ^^^"register^^^" ^^^"add^^^" ' +
        '^^^"--title^^^" ^^^"a^^^ ^^^&^^^ b^^^ \\^^^"c\\^^^"^^^ 100^^^%^^^""',
    );
  });

  it("doubles trailing backslashes so the closing quote is not escaped", () => {
    const actual = platformSpawn("npm.cmd", ["C:\\dir\\"], { env: { ComSpec: "cmd.exe" } });

    expect(actual.args[3]).toBe('"npm.cmd ^^^"C:\\dir\\\\^^^""');
  });

  it("rejects an argument with a line break instead of cutting it at cmd.exe", () => {
    expect(() => platformSpawn("specdojo.cmd", ["--description", "line 1\nline 2"])).toThrow(
      /line break to specdojo\.cmd through cmd\.exe/,
    );
  });

  it("does not wrap node.exe or git", () => {
    expect(platformSpawn("C:\\node\\node.exe", ["cli.js"])).toEqual({
      command: "C:\\node\\node.exe",
      args: ["cli.js"],
    });
    expect(platformSpawn("git", ["status"])).toEqual({ command: "git", args: ["status"] });
  });

  it("returns spread-ready options from spawnInvocation", () => {
    const actual = spawnInvocation("npx", ["tsx", "src/specdojo.ts"]);

    expect(actual.options).toEqual({ windowsVerbatimArguments: true });
    expect(actual.args.at(-1)).toBe('"npx ^^^"tsx^^^" ^^^"src/specdojo.ts^^^""');
  });

  it("uses the .cmd shim names and the tsx package entry", () => {
    expect(npmExecutable()).toBe("npm.cmd");
    expect(binShimName("markdownlint")).toBe("markdownlint.cmd");
    expect(tsxCliPath("root")).toBe(path.join("root", "node_modules", "tsx", "dist", "cli.mjs"));
    expect(directoryLinkType()).toBe("junction");
  });
});

describe("shellCommandSpawn", () => {
  it("runs a job step with /bin/sh -eu on POSIX", () => {
    expect(shellCommandSpawn('echo "a" && echo b', { platform: "linux" })).toEqual({
      command: "/bin/sh",
      args: ["-eu", "-c", 'echo "a" && echo b'],
    });
  });

  it("keeps the step's double quotes for cmd.exe on Windows", () => {
    const actual = shellCommandSpawn('"C:\\node.exe" "cli.js" exec refresh', {
      platform: "win32",
      env: { ComSpec: "C:\\Windows\\System32\\cmd.exe" },
    });

    expect(actual).toEqual({
      command: "C:\\Windows\\System32\\cmd.exe",
      args: ["/d", "/s", "/c", '""C:\\node.exe" "cli.js" exec refresh"'],
      windowsVerbatimArguments: true,
    });
  });
});

describe("isWindowsShim", () => {
  it("treats .cmd / .bat and bare npm-installed CLI names as shims", () => {
    expect(isWindowsShim("C:\\repo\\node_modules\\.bin\\markdownlint.CMD")).toBe(true);
    expect(isWindowsShim("tool.bat")).toBe(true);
    expect(isWindowsShim("claude")).toBe(true);
    expect(isWindowsShim("node.exe")).toBe(false);
    expect(isWindowsShim("tar")).toBe(false);
  });
});

describe("POSIX defaults", () => {
  it("keeps the POSIX names and directory symlinks", () => {
    expect(npmExecutable("darwin")).toBe("npm");
    expect(binShimName("specdojo", "linux")).toBe("specdojo");
    expect(tsxCliPath("root", "linux")).toBe(path.join("root", "node_modules", ".bin", "tsx"));
    expect(directoryLinkType("linux")).toBe("dir");
  });
});
