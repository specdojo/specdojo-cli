import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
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

const alive = (pid: number) => {
  try {
    return !readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].startsWith("Z");
  } catch {
    return false;
  }
};

// A signaled process can stay visible for a moment on a busy machine, so poll until all are gone.
const expectStopped = async (pids: number[], message: string) => {
  const deadline = Date.now() + 10_000;
  while (pids.some(alive) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  expect(pids.filter(alive), message).toEqual([]);
};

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
      const guarded = [
        extensionAgent,
        extensionAgentChild,
        pty,
        shell,
        sleeper,
        orphan,
        orphanChild,
        ...nativeAgents,
        ...nodeAgents,
      ].filter((pid): pid is number => pid !== undefined);
      const serverSurvives = !include && terminal === "busy";
      const stopped = [orphanLanguage, extension];
      if (!serverSurvives) stopped.push(server);
      if (include) stopped.push(...guarded);
      await expectStopped(stopped, result.stdout);
      // Check survivors only after the targets are gone, so a wrong signal has had time to act.
      expect(alive(newest)).toBe(true);
      expect(alive(server)).toBe(serverSurvives);
      if (!include) {
        for (const pid of guarded) expect(alive(pid), `pid=${pid}`).toBe(true);
      }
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

  // Reusing a PID on demand needs root, so the cat adapter changes the start time that the script
  // reads from /proc/<pid>/stat. Call 1 is the listing, 2 is before SIGTERM, 3 is before SIGKILL.
  // ss is called twice per check, so calls 3 and later are the recheck before SIGTERM.
  it.each([
    { change: "server connected", survivors: ["server"], untouched: ["server"] },
    { change: "new child connected", survivors: ["server"], untouched: ["server"] },
    { change: "replaced before SIGTERM", survivors: ["stubborn"], untouched: ["stubborn"] },
    { change: "replaced before SIGKILL", survivors: ["stubborn"], untouched: [] },
    {
      change: "sockets unavailable",
      survivors: ["server", "stubborn", "other"],
      untouched: ["server", "stubborn", "other"],
    },
    {
      change: "start times unavailable",
      survivors: ["server", "stubborn", "other"],
      untouched: ["server", "stubborn", "other"],
    },
  ])("rechecks processes before signaling: $change", async ({ change, survivors, untouched }) => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-vscode-recheck-"));
    const processes: Record<string, number> = {};
    try {
      const start = async (name: string, path: string) => {
        const file = join(root, ".vscode-server", path);
        mkdirSync(dirname(file), { recursive: true });
        // Every process ignores SIGTERM but records it, so SIGKILL is what stops it.
        writeFileSync(
          file,
          `process.on('SIGTERM', () => require('node:fs').writeFileSync(${JSON.stringify(join(root, "term-"))} + process.argv[2], ''));
process.stdout.write('ready');
setInterval(() => {}, 1000);
`,
        );
        const child = spawn(process.execPath, [file, name], {
          stdio: ["ignore", "pipe", "inherit"],
        });
        processes[name] = child.pid!;
        await new Promise((resolve, reject) => {
          child.once("error", reject);
          child.stdout!.once("data", resolve);
        });
      };
      await start("server", `bin/${"a".repeat(40)}/out/server-main.js`);
      await start("newest", `bin/${"b".repeat(40)}/out/server-main.js`);
      await start("newChild", `bin/${"a".repeat(40)}/out/bootstrap-fork`);
      await start("stubborn", "extensions/language/stubborn.js");
      await start("other", "extensions/language/other.js");
      const { server, newest, newChild, stubborn, other } = processes;

      const bin = join(root, "bin");
      mkdirSync(bin);
      const executable = (name: string, body: string) => {
        const path = join(bin, name);
        writeFileSync(
          path,
          `#!${process.execPath}
const { spawnSync } = require('node:child_process');
const { appendFileSync, readFileSync } = require('node:fs');
const change = ${JSON.stringify(change)};
const log = ${JSON.stringify(join(root, `calls-${name}`))};
appendFileSync(log, '.');
const call = readFileSync(log, 'utf8').length;
const real = () => spawnSync('/bin/${name}', process.argv.slice(2), { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout;
${body}`,
        );
        chmodSync(path, 0o755);
      };
      const parents = { [server]: 2, [newest]: 2, [newChild]: server, [stubborn]: 1, [other]: 1 };
      executable(
        "ps",
        `const parents = ${JSON.stringify(parents)};
for (const row of real().trim().split('\\n')) {
  const fields = row.trim().split(/\\s+/);
  if (!(fields[0] in parents) || (call === 1 && fields[0] === '${newChild}')) continue;
  fields[1] = parents[fields[0]];
  fields[2] = fields[0] === '${newest}' ? '100' : '900';
  console.log(fields.join(' '));
}
`,
      );
      executable(
        "ss",
        `if (call > 2) {
  if (change === 'sockets unavailable') process.exit(1);
  if (change === 'server connected') console.log('users:((node,pid=${server},fd=5))');
  if (change === 'new child connected') console.log('users:((node,pid=${newChild},fd=5))');
}
`,
      );
      executable(
        "cat",
        `const from = { 'replaced before SIGTERM': 2, 'replaced before SIGKILL': 3 }[change] ?? Infinity;
if (change === 'start times unavailable' && call > 1) process.exit(1);
process.stdout.write(real().split('\\n').map(line => {
  if (call < from || !line.startsWith('${stubborn} (')) return line;
  const end = line.lastIndexOf(') ') + 2;
  const fields = line.slice(end).split(' ');
  fields[19] = String(Number(fields[19]) + 1);
  return line.slice(0, end) + fields.join(' ');
}).join('\\n'));
`,
      );

      const result = spawnSync("/bin/bash", [script], {
        encoding: "utf8",
        env: { ...process.env, PATH: `${bin}:/usr/bin:/bin` },
      });
      expect(result.status, result.stderr).toBe(0);
      const candidates = ["server", "stubborn", "other"];
      await expectStopped(
        candidates.filter((name) => !survivors.includes(name)).map((name) => processes[name]),
        `${JSON.stringify(processes)}: ${result.stdout}`,
      );
      expect(alive(newest)).toBe(true);
      for (const name of candidates) {
        expect(alive(processes[name]), `${name}: ${result.stdout}`).toBe(survivors.includes(name));
        expect(existsSync(join(root, `term-${name}`)), name).toBe(!untouched.includes(name));
      }
    } finally {
      for (const pid of Object.values(processes)) {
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
