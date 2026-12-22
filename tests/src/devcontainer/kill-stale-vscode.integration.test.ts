import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// uutils の coreutils（Ubuntu 26.04 など）の sleep は、別の名前で起動すると動かない。名前を変えて
// 眠らせるプロセスは node で作る。
const NODE_SLEEP = "setTimeout(() => {}, 600000)";

const script = resolve("templates/devcontainer/kill-stale-vscode.sh");

// These are real process trees. Only socket state, age, and the orphan's PPID
// are supplied by adapters; no signal command is mocked. Restrict ps to fixture
// PIDs so the cleanup script cannot target the developer's VS Code processes.
describe.skipIf(process.platform !== "linux")("VS Code cleanup process safety", () => {
  it.each([
    { include: false, terminal: "busy" },
    { include: true, terminal: "busy" },
    { include: false, terminal: "idle" },
    { include: false, terminal: "tmux" },
  ])("protects terminal trees and active servers: %j", async ({ include, terminal }) => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-vscode-processes-"));
    const processes: number[] = [];
    try {
      const serverDir = (commit: string) => join(root, ".vscode-server/bin", commit, "out");
      const oldDir = serverDir("a".repeat(40));
      const newDir = serverDir("b".repeat(40));
      const agent = join(root, ".vscode-server/extensions/claude/claude.js");
      const languageServer = join(root, ".vscode-server/extensions/language/server.js");
      const fixture = `
const { spawn } = require('node:child_process');
const { join, dirname } = require('node:path');
async function start(file, args) {
  const child = spawn(process.execPath, [file, ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
  return new Promise(resolve => child.stdout.once('data', data => resolve(JSON.parse(data))));
}
(async () => {
  let pids = [process.pid];
  if (process.argv[1].endsWith('server-main.js') && !process.argv.includes('--newest')) {
    pids.push(...await start(join(dirname(process.argv[1]), 'bootstrap-fork'), ['--type=extensionHost']));
    pids.push(...await start(join(dirname(process.argv[1]), 'bootstrap-fork'), ['--type=ptyHost']));
  } else if (process.argv.includes('--type=extensionHost')) {
    pids.push(...await start(${JSON.stringify(agent)}, []));
  } else if (process.argv.includes('--type=ptyHost')) {
    const terminal = ${JSON.stringify(terminal)};
    const command = terminal === 'idle' ? 'echo $$; read -r line' :
      terminal === 'tmux' ? 'echo $$; bash -c \\'exec -a tmux "$0" -e "$1"\\' "$NODE_BIN" "$NODE_SLEEP" & echo $!; wait' :
      'echo $$; sleep 600 & echo $!; wait';
    const env = { ...process.env, NODE_BIN: process.execPath, NODE_SLEEP: ${JSON.stringify(NODE_SLEEP)} };
    const shell = spawn('/bin/bash', ['-c', command], { stdio: ['pipe', 'pipe', 'inherit'], env });
    const output = await new Promise(resolve => {
      let text = '';
      shell.stdout.on('data', data => { text += data; if (text.trim().split('\\n').length === (terminal === 'idle' ? 1 : 2)) resolve(text); });
    });
    const terminalPids = output.trim().split('\\n').map(Number);
    if (terminal === 'tmux') {
      const { readFileSync } = require('node:fs');
      while (!readFileSync('/proc/' + terminalPids[1] + '/cmdline', 'utf8').startsWith('tmux')) {
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
    pids.push(...terminalPids);
  } else if (process.argv[1] === ${JSON.stringify(agent)}) {
    pids.push(spawn('/bin/sleep', ['600'], { stdio: 'ignore' }).pid);
  }
  process.stdout.write(JSON.stringify(pids) + '\\n');
  setInterval(() => {}, 1000);
})();
`;
      for (const file of [
        join(oldDir, "server-main.js"),
        join(oldDir, "bootstrap-fork"),
        join(newDir, "server-main.js"),
        agent,
        languageServer,
      ]) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, fixture);
      }
      const start = async (file: string, args: string[] = []) => {
        const child = spawn(process.execPath, [file, ...args], {
          stdio: ["ignore", "pipe", "inherit"],
        });
        processes.push(child.pid!);
        const pids = await new Promise<number[]>((resolve, reject) => {
          child.once("error", reject);
          child.stdout!.once("data", (data: Buffer) => resolve(JSON.parse(data.toString())));
        });
        processes.push(...pids.filter((pid) => pid !== child.pid));
        return pids;
      };
      const [server, extension, extensionAgent, extensionAgentChild, pty, shell, sleeper] =
        await start(join(oldDir, "server-main.js"));
      const [newest] = await start(join(newDir, "server-main.js"), ["--newest"]);
      const [orphan, orphanChild] = await start(agent);
      const [orphanLanguage] = await start(languageServer);
      const nativeAgents: number[] = [];
      const nodeAgents: number[] = [];
      for (const name of ["claude", "codex", "agy", "copilot", "opencode"]) {
        const path = join(root, ".vscode-server/extensions/native", name);
        mkdirSync(dirname(path), { recursive: true });
        symlinkSync(process.execPath, path);
        const child = spawn(path, ["-e", NODE_SLEEP], { stdio: "ignore" });
        processes.push(child.pid!);
        nativeAgents.push(child.pid!);
        const entrypoint = join(root, ".vscode-server/extensions/node", name);
        mkdirSync(dirname(entrypoint), { recursive: true });
        writeFileSync(entrypoint, fixture);
        nodeAgents.push(...(await start(entrypoint)));
      }
      const orphans = [orphan, orphanLanguage, ...nativeAgents, ...nodeAgents];
      const bin = join(root, "bin");
      mkdirSync(bin);
      const executable = (name: string, body: string) => {
        const path = join(bin, name);
        writeFileSync(path, body);
        chmodSync(path, 0o755);
      };
      executable(
        "ps",
        `#!${process.execPath}
const { execFileSync } = require('node:child_process');
const pids = ${JSON.stringify(processes)};
const rows = execFileSync('/bin/ps', process.argv.slice(2), { encoding: 'utf8' });
for (const row of rows.trim().split('\\n')) {
  const fields = row.trim().split(/\\s+/);
  const pid = Number(fields[0]);
  if (!pids.includes(pid)) continue;
  fields[2] = pid === ${newest} ? '100' : '900';
  if (${JSON.stringify(orphans)}.includes(pid)) fields[1] = '1';
  console.log(fields.join(' '));
}
`,
      );
      executable(
        "ss",
        '#!/bin/bash\n[ "${SOCKET_MODE:-}" != unavailable ] || exit 1\nif [ "${SOCKET_MODE:-}" = connected ]; then for pid in $CONNECTED_PIDS; do echo "users:((node,pid=$pid,fd=5))"; done; fi\nexit 0\n',
      );
      const run = (args: string[], socketMode = "idle") =>
        spawnSync("/bin/bash", [script, ...args], {
          encoding: "utf8",
          env: {
            ...process.env,
            PATH: `${bin}:/usr/bin:/bin`,
            SOCKET_MODE: socketMode,
            CONNECTED_PIDS: [sleeper ?? shell, ...orphans].join(" "),
          },
        });
      const alive = (pid: number) => {
        try {
          return !readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].startsWith("Z");
        } catch {
          return false;
        }
      };
      for (const mode of ["connected", "unavailable"]) {
        const result = run(["--include-terminals"], mode);
        expect(result.status, result.stderr).toBe(0);
        expect(processes.every(alive)).toBe(true);
        expect(result.stdout).toContain("no stale processes");
      }
      const listed = run(["--list"]);
      expect(listed.status, listed.stderr).toBe(0);
      expect(listed.stdout).toContain(join(oldDir, "server-main.js"));
      expect(processes.every(alive)).toBe(true);
      const dryRun = run(include ? ["--include-terminals", "--dry-run"] : ["--dry-run"]);
      expect(dryRun.status, dryRun.stderr).toBe(0);
      expect(dryRun.stdout.includes("[protected]")).toBe(!include);
      if (!include && terminal === "busy") {
        expect(dryRun.stdout).toMatch(new RegExp(`${server}\\s+.*\\[protected\\]`));
      }
      expect(processes.every(alive)).toBe(true);
      const result = run(include ? ["--include-terminals"] : []);
      expect(result.status, result.stderr).toBe(0);
      expect(alive(server)).toBe(!include && terminal === "busy");
      expect(alive(orphanLanguage)).toBe(false);
      expect(alive(extension)).toBe(false);
      expect(alive(newest)).toBe(true);
      for (const pid of [
        extensionAgent,
        extensionAgentChild,
        pty,
        shell,
        sleeper,
        orphan,
        orphanChild,
        ...nativeAgents,
        ...nodeAgents,
      ].filter((pid): pid is number => pid !== undefined))
        expect(alive(pid), `pid=${pid}`).toBe(!include);
    } finally {
      for (const pid of processes) {
        try {
          process.kill(pid, "SIGKILL");
        } catch {
          /* already stopped */
        }
      }
      rmSync(root, { recursive: true, force: true });
    }
  });
});
