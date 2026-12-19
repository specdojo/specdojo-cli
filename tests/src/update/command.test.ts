import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerUpdateCommand } from "../../../src/commands/update.js";
import { runCommand } from "../../../src/update/system.js";
import { runUpdate } from "../../../src/update/run.js";

vi.mock("../../../src/update/system.js", () => ({ runCommand: vi.fn() }));
vi.mock("../../../src/update/run.js", () => ({ runUpdate: vi.fn() }));
vi.mock("../../../src/shared/specdojo-config.js", () => ({ specdojoRootDir: () => "/repo" }));

let previousExitCode: typeof process.exitCode;
beforeEach(() => {
  previousExitCode = process.exitCode;
  vi.mocked(runCommand).mockResolvedValue(0);
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
});
afterEach(() => {
  process.exitCode = previousExitCode;
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
async function invoke(args: string[]) {
  const program = new Command().exitOverride();
  registerUpdateCommand(program);
  await program.parseAsync(["update", ...args], { from: "user" });
}

describe("update delegation", () => {
  it.each(
    [
      [],
      ["--to", "../release with spaces.tgz", "--dry-run", "--yes"],
      ["--yes", "--to=next", "--done", "prj-0001:notice#1", "--done", "prj-0001:notice#2"],
      ["-y", "--future-option", "literal;$value"],
      ["--help"],
    ].map((args) => ({ args })),
  )("passes arguments unchanged: $args", async ({ args }) => {
    await invoke(args);
    expect(runCommand).toHaveBeenCalledWith(
      { command: "npx", args: ["--yes", "@specdojo/update@latest", ...args] },
      process.cwd(),
    );
    expect(runUpdate).not.toHaveBeenCalled();
  });
  it("reports a fetch failure with a manual command and exit code 1", async () => {
    vi.mocked(runCommand).mockResolvedValue(1);
    await invoke(["--to", "next", "--dry-run"]);
    expect(process.exitCode).toBe(1);
    expect(process.stderr.write).toHaveBeenCalledWith(
      expect.stringContaining(
        "Run manually: npx --yes @specdojo/update@latest --to next --dry-run",
      ),
    );
  });
  it("reports a launch failure", async () => {
    vi.mocked(runCommand).mockRejectedValue(new Error("offline"));
    await invoke([]);
    expect(process.exitCode).toBe(1);
    expect(process.stderr.write).toHaveBeenCalledWith(expect.stringContaining("offline"));
    expect(process.stderr.write).toHaveBeenCalledWith(expect.stringContaining("Run manually:"));
  });
  it("preserves the updater's stopped exit code", async () => {
    vi.mocked(runCommand).mockResolvedValue(2);
    await invoke([]);
    expect(process.exitCode).toBe(2);
    expect(process.stderr.write).not.toHaveBeenCalled();
  });
  it("runs files-only locally without launching npx", async () => {
    await invoke(["--files-only", "--dry-run", "--no-interactive", "--apply-unmodified"]);
    expect(runCommand).not.toHaveBeenCalled();
    expect(runUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        repoRoot: "/repo",
        filesOnly: true,
        dryRun: true,
        interactive: false,
        applyUnmodified: true,
      }),
      expect.any(Object),
    );
  });
});
