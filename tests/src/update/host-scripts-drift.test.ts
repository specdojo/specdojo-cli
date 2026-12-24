import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hashContent } from "../../../src/shared/distributed-files.js";
import { specdojoPackageRootDir } from "../../../src/shared/package-paths.js";
import {
  buildProviderScaffoldPlan,
  listProviderTemplates,
} from "../../../src/shared/provider-scaffold.js";
import { distributedFilesStatus } from "../../../src/update/distributed-status.js";
import { runUpdate, type UpdateDeps } from "../../../src/update/run.js";
import { writeFiles, writePackage } from "./update-fixture.js";

const LOCAL = ".specdojo/host/local-tmux.sh";
const DEVCONTAINER = ".specdojo/host/devcontainer-tmux.sh";

let dir: string;
let repoRoot: string;
let packageRoot: string;
let output: string;
let deps: UpdateDeps;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "specdojo-host-drift-"));
  repoRoot = path.join(dir, "repo");
  packageRoot = path.join(repoRoot, "node_modules/specdojo");
  await writeFiles(repoRoot, {
    "package.json": '{"devDependencies":{"specdojo":"0.9.1"}}\n',
  });
  await writePackage(packageRoot, "0.9.1", {
    "claude/agents/specdojo-orchestrator.md": "agent v1\n",
    "coordinator/README.md": "coordinator\n",
    "host/local-tmux.sh": "local v2\n",
    "devcontainer/remote-host/devcontainer-tmux.sh": "devcontainer v2\n",
  });
  output = "";
  deps = {
    write: (text) => {
      output += text;
    },
    ask: () => Promise.resolve(""),
    isInteractiveTerminal: false,
  };
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("scripts in .specdojo/host", () => {
  beforeEach(async () => {
    await writeFiles(repoRoot, {
      [LOCAL]: "local v1\n",
      [DEVCONTAINER]: "devcontainer v1 edited\n",
      ".specdojo/distributed-files.json": `${JSON.stringify({
        version: 1,
        files: {
          [LOCAL]: { sha256: hashContent("local v1\n"), specdojo_version: "0.9.0" },
          [DEVCONTAINER]: { sha256: hashContent("devcontainer v1\n"), specdojo_version: "0.9.0" },
        },
      })}\n`,
    });
  });

  it("are compared with the scripts that init and devcontainer host-script write", async () => {
    const status = await distributedFilesStatus(repoRoot, packageRoot);

    expect(
      status.candidates.map((item) => [
        item.entry.destinationRelPath,
        item.origin,
        item.nextContent,
      ]),
    ).toEqual([
      [DEVCONTAINER, "modified", "devcontainer v2\n"],
      [LOCAL, "stale", "local v2\n"],
    ]);
  });

  it("are updated without suggesting a scaffold command that does not exist", async () => {
    const outcome = await runUpdate(
      { repoRoot, dryRun: false, interactive: false, filesOnly: true, applyUnmodified: true },
      deps,
    );

    expect(outcome.applied).toEqual([LOCAL]);
    expect(await readFile(path.join(repoRoot, LOCAL), "utf8")).toBe("local v2\n");
    expect(output).toContain(DEVCONTAINER);
    expect(output).not.toContain("--provider host");
  });

  it("reports only the scripts that the repository uses", async () => {
    await rm(path.join(repoRoot, DEVCONTAINER));

    const status = await distributedFilesStatus(repoRoot, packageRoot);

    expect(status.candidates.map((item) => item.entry.destinationRelPath)).toEqual([LOCAL]);
  });
});

describe("provider template names", () => {
  it("lists only the providers of the package", async () => {
    expect(await listProviderTemplates(specdojoPackageRootDir())).toEqual([
      "antigravity",
      "claude",
      "codex",
      "copilot",
      "opencode",
    ]);
  });

  it.each(["host", "coordinator", "lefthook", "devcontainer", "notices", "routines"])(
    "rejects the template directory %s as a provider",
    async (provider) => {
      await expect(
        buildProviderScaffoldPlan({ packageRoot: specdojoPackageRootDir(), repoRoot, provider }),
      ).rejects.toThrow(`Unknown provider template: ${provider}. Available: antigravity, claude`);
    },
  );
});

describe("update --files-only without package.json next to the config", () => {
  it("explains where it looked and that both are needed in one directory", async () => {
    await rm(path.join(repoRoot, "package.json"));

    await expect(
      runUpdate({ repoRoot, dryRun: true, interactive: false, filesOnly: true }, deps),
    ).rejects.toThrow(/package\.json not found:[\s\S]*\.specdojo\/specdojo\.config\.json/u);
  });
});
