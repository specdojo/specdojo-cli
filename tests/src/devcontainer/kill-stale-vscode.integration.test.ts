import { spawn, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const script = resolve("templates/devcontainer/kill-stale-vscode.sh");

// These are real process trees. Only socket state, age, and the orphan's PPID
// are supplied by adapters; no signal command is mocked. Restrict ps to fixture
// PIDs so the cleanup script cannot target the developer's VS Code processes.
describe.skipIf(process.platform !== "linux")("VS Code cleanup process safety", () => {
  it.each([false, true])(
    "protects terminal trees unless explicitly included: %s",
    async (include) => {
      const root = mkdtempSync(join(tmpdir(), "specdojo-vscode-processes-"));
      const processes: number[] = [];
      try {
        const serverDir = (commit: string) => join(root, ".vscode-server/bin", commit, "out");
        const oldDir = serverDir("a".repeat(40));
        const newDir = serverDir("b".repeat(40));
        const agent = join(root, ".vscode-server/extensions/claude/claude.js");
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
    const shell = spawn('/bin/bash', ['-c', 'echo $$; sleep 600 & echo $!; wait'], { stdio: ['ignore', 'pipe', 'inherit'] });
    const output = await new Promise(resolve => {
      let text = '';
      shell.stdout.on('data', data => { text += data; if (text.trim().split('\\n').length === 2) resolve(text); });
    });
    pids.push(...output.trim().split('\\n').map(Number));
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
        const [server, extension, extensionAgent, pty, shell, sleeper] = await start(
          join(oldDir, "server-main.js"),
        );
        const [newest] = await start(join(newDir, "server-main.js"), ["--newest"]);
        const [orphan] = await start(agent);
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
  if (pid === ${orphan}) fields[1] = '1';
  console.log(fields.join(' '));
}
`,
        );
        executable(
          "ss",
          '#!/bin/bash\n[ "${SOCKET_MODE:-}" != unavailable ] || exit 1\nif [ "${SOCKET_MODE:-}" = connected ]; then echo "users:((node,pid=$CONNECTED_PID,fd=5),(node,pid=$ORPHAN_PID,fd=6))"; fi\nexit 0\n',
        );
        const run = (args: string[], socketMode = "idle") =>
          spawnSync("/bin/bash", [script, ...args], {
            encoding: "utf8",
            env: {
              ...process.env,
              PATH: `${bin}:/usr/bin:/bin`,
              SOCKET_MODE: socketMode,
              CONNECTED_PID: String(sleeper),
              ORPHAN_PID: String(orphan),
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
        const dryRun = run(include ? ["--include-terminals", "--dry-run"] : ["--dry-run"]);
        expect(dryRun.status, dryRun.stderr).toBe(0);
        expect(dryRun.stdout.includes("[protected]")).toBe(!include);
        expect(processes.every(alive)).toBe(true);
        const result = run(include ? ["--include-terminals"] : []);
        expect(result.status, result.stderr).toBe(0);
        expect(alive(server)).toBe(false);
        expect(alive(extension)).toBe(false);
        expect(alive(newest)).toBe(true);
        for (const pid of [extensionAgent, pty, shell, sleeper, orphan])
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
    },
  );
});
