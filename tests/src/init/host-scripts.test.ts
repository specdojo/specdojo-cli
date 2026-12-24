import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDevcontainerHostScript } from "../../../src/devcontainer/host-script.js";
import {
  DEVCONTAINER_TMUX_SCRIPT,
  LOCAL_TMUX_SCRIPT,
  writeLocalTmuxScript,
} from "../../../src/init/environment.js";
import { runInit } from "../../../src/init/init.js";
import { hashContent, readDistributedFiles } from "../../../src/shared/distributed-files.js";

const packageRoot = process.cwd();
const EDITED = "#!/usr/bin/env bash\necho edited\n";

let repoRoot: string;
let output: string[];

beforeEach(() => {
  repoRoot = realpathSync(mkdtempSync(path.join(tmpdir(), "specdojo-host-scripts-")));
  mkdirSync(path.join(repoRoot, ".git"));
  output = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  process.chdir(packageRoot);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  rmSync(repoRoot, { recursive: true, force: true });
});

function edit(relPath: string): void {
  const filePath = path.join(repoRoot, relPath);
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, EDITED, "utf8");
}

function read(relPath: string): string {
  return readFileSync(path.join(repoRoot, relPath), "utf8");
}

describe("host scripts written by init", () => {
  it.each([
    { flags: { tmux: true }, script: LOCAL_TMUX_SCRIPT },
    { flags: { devcontainer: true }, script: DEVCONTAINER_TMUX_SCRIPT },
  ])("keeps an edited $script when init runs again", async ({ flags, script }) => {
    process.chdir(repoRoot);
    const options = { yes: true, provider: "none", kataLocale: "en", ...flags };
    await runInit(options);
    edit(script);
    output.length = 0;

    await runInit({ ...options, dryRun: true });
    await runInit(options);

    expect(read(script)).toBe(EDITED);
    expect(output.join("")).toContain(`[dry-run] skipped: ${script} already exists`);
    expect(output.join("")).toContain(`Skipped (already exists): ${script}`);
  });

  it("records the written scripts so that update can tell whether they were edited", async () => {
    await writeLocalTmuxScript({ packageRoot, repoRoot });
    await runDevcontainerHostScript({ packageRoot, repoRoot });

    const { files } = readDistributedFiles(repoRoot);
    for (const script of [LOCAL_TMUX_SCRIPT, DEVCONTAINER_TMUX_SCRIPT]) {
      expect(files[script]?.sha256).toBe(hashContent(read(script)));
    }
  });

  it("refreshes the script when devcontainer host-script is run explicitly", async () => {
    edit(DEVCONTAINER_TMUX_SCRIPT);

    await runDevcontainerHostScript({ packageRoot, repoRoot });

    expect(read(DEVCONTAINER_TMUX_SCRIPT)).not.toBe(EDITED);
  });
});

// 偽の tmux を実行ビットと shebang で PATH に置くため、Windows では外す。
describe.skipIf(process.platform === "win32")("local-tmux.sh session name", () => {
  // tmux は `-t name` を前方一致で探し、`-t =name` だけを完全一致として扱う。
  const FAKE_TMUX = `#!/bin/bash
printf '%s\\n' "$*" >>"$COMMAND_LOG"
if [ "$1" = "has-session" ]; then
  case "$3" in
    =*) [ "$3" = "=app-two" ] ;;
    *) case "app-two" in "$3"*) exit 0 ;; *) exit 1 ;; esac ;;
  esac
fi
`;

  function runLocalTmux(env: Record<string, string>): string[] {
    const log = path.join(repoRoot, "commands.log");
    const bin = path.join(repoRoot, "bin");
    mkdirSync(bin);
    writeFileSync(path.join(bin, "tmux"), FAKE_TMUX, "utf8");
    chmodSync(path.join(bin, "tmux"), 0o755);
    const result = spawnSync(
      "/bin/bash",
      [path.join(packageRoot, "templates/host/local-tmux.sh"), "app"],
      { env: { PATH: `${bin}:/usr/bin:/bin`, COMMAND_LOG: log, ...env }, encoding: "utf8" },
    );
    expect(result.status, result.stderr).toBe(0);
    return readFileSync(log, "utf8").trim().split("\n");
  }

  it("creates its own session when only a session with a longer name exists", () => {
    const calls = runLocalTmux({});

    expect(calls.some((call) => call.startsWith("new-session -d -s app "))).toBe(true);
    expect(calls.at(-1)).toBe("attach-session -t =app");
  });

  it("switches to the session with the exact name inside tmux", () => {
    expect(runLocalTmux({ TMUX: "/tmp/tmux-1/default,1,0" }).at(-1)).toBe("switch-client -t =app");
  });
});
