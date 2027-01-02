import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { docsAppPort, OPEN_DOCS_APP_PORT } from "../../../src/devcontainer/host-port.js";
import { specdojoPackageRootDir } from "../../../src/shared/package-paths.js";

function executable(path: string, body: string): void {
  writeFileSync(path, `#!/bin/bash\n${body}\n`);
  chmodSync(path, 0o755);
}

const SS_HEADER = "State  Recv-Q Send-Q Local Address:Port Peer Address:Port";
const ss = (...ports: number[]) =>
  [SS_HEADER, ...ports.map((port) => `LISTEN 0      128    127.0.0.1:${port}  0.0.0.0:*`)].join(
    "\n",
  );

// 偽の docker・devcontainer・ss・netstat を PATH に置き、/bin/bash で起動するため、Windows では外す。
describe.skipIf(process.platform === "win32")("host script port of the docs site", () => {
  let root: string;
  let workspace: string;
  let bin: string;
  let script: string;
  let log: string;

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-host-script-port-")));
    workspace = join(root, "it's a workspace");
    bin = join(root, "bin");
    script = join(root, "host script.sh");
    log = join(root, "commands.log");
    mkdirSync(join(workspace, ".devcontainer"), { recursive: true });
    mkdirSync(bin);
    writeFileSync(log, "");
    // 実行する機械の netstat を使わないよう、固定の場所だけを一時領域へ移す。
    const source = readFileSync(
      join(specdojoPackageRootDir(), "templates/devcontainer/remote-host/devcontainer-tmux.sh"),
      "utf8",
    );
    expect(source).toContain("/usr/sbin/netstat");
    writeFileSync(script, source.replaceAll("/usr/sbin/netstat", join(root, "sbin-netstat")));
    for (const command of ["sed", "grep", "head"]) {
      const lookup = spawnSync("/bin/sh", ["-c", 'command -v "$1"', "lookup", command], {
        encoding: "utf8",
      });
      symlinkSync(lookup.stdout.trim(), join(bin, command));
    }
    executable(
      join(bin, "docker"),
      `printf 'docker %s\\n' "$*" >>"$COMMAND_LOG"
all=0
for arg in "$@"; do [ "$arg" != -a ] || all=1; done
case "$1" in
  ps)
    if [[ "$*" != *local_folder* ]]; then
      [ "\${LIST_FAILURE:-0}" = 0 ] || exit 1
      [ -z "\${ASSIGNED:-}" ] || printf 'other-1\\nother-2\\n'
    elif [ "$all" = 1 ]; then
      if [ -n "\${STOPPED:-}" ] || { [ -n "\${LEFT:-}" ] && [ -f "$CREATED" ]; }; then echo own-stopped; fi
    elif [ -n "\${RUNNING:-}" ] || { [ -z "\${LEFT:-}" ] && [ -f "$CREATED" ]; }; then
      echo own-running
    fi
    ;;
  start)
    if [ -n "\${START_ERROR:-}" ]; then printf '%s\\n' "$START_ERROR" >&2; exit 1; fi
    ;;
  inspect)
    if [[ "$*" == *PortBindings* ]]; then printf '%s\\n' "$ASSIGNED"
    else printf 'bind\\t%s\\t/workspaces/workspace\\n' "$WORKSPACE"; fi
    ;;
  port) [ -n "\${PUBLISHED:-}" ] || exit 1; printf '%s\\n' "$PUBLISHED" ;;
esac`,
    );
    executable(
      join(bin, "devcontainer"),
      `printf 'devcontainer port=%s\\n' "\${SPECDOJO_DOCS_PORT-unset}" >>"$COMMAND_LOG"
: >"$CREATED"
exit "\${UP_STATUS:-0}"`,
    );
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  function configure(appPort?: unknown): void {
    writeFileSync(
      join(workspace, ".devcontainer/devcontainer.json"),
      JSON.stringify({ remoteUser: "node", ...(appPort ? { appPort } : {}) }, null, 2),
    );
  }

  function listening(tool: "ss" | "netstat", output: string): void {
    writeFileSync(join(root, "listing"), `${output}\n`);
    executable(
      join(bin, tool),
      `while IFS= read -r line; do printf '%s\\n' "$line"; done <"${root}/listing"`,
    );
  }

  function run(extra: Record<string, string> = {}) {
    const result = spawnSync("/bin/bash", [script, workspace], {
      encoding: "utf8",
      env: {
        PATH: bin,
        HOME: root,
        SPECDOJO_NODE_BIN: bin,
        COMMAND_LOG: log,
        WORKSPACE: workspace,
        CREATED: join(root, "created"),
        ...extra,
      },
    });
    return { ...result, calls: readFileSync(log, "utf8") };
  }

  describe("when the port is left open", () => {
    beforeEach(() => configure([OPEN_DOCS_APP_PORT]));

    it("passes 5173 when it is free", () => {
      listening("ss", ss(22, 15173));
      const result = run();
      expect(result.status, result.stderr).toBe(0);
      expect(result.calls).toContain("devcontainer port=5173\n");
      expect(result.calls).toContain("tmux new-session");
    });

    it("skips ports that are listened on or assigned to a container, stopped ones included", () => {
      listening("ss", ss(5173));
      const result = run({ ASSIGNED: "5174\n5175" });
      expect(result.status, result.stderr).toBe(0);
      expect(result.calls).toContain("docker ps -a -q\n");
      expect(result.calls).toContain("devcontainer port=5176\n");
      expect(result.stderr).toContain("5176 (in use: 5173, 5174, 5175)");
    });

    it.each([
      [
        "macOS",
        [
          "Active Internet connections (including servers)",
          "Proto Recv-Q Send-Q  Local Address          Foreign Address        (state)",
          "tcp4       0      0  127.0.0.1.5173         *.*                    LISTEN",
          "tcp46      0      0  *.5174                 *.*                    LISTEN",
          "tcp4       0      0  127.0.0.1.5175         127.0.0.1.60000        ESTABLISHED",
        ],
      ],
      [
        "Linux",
        [
          "Proto Recv-Q Send-Q Local Address           Foreign Address         State",
          "tcp        0      0 0.0.0.0:5173            0.0.0.0:*               LISTEN",
          "tcp6       0      0 :::5174                 :::*                    LISTEN",
          "unix  2      [ ACC ]     STREAM     LISTENING     5175     /tmp/socket",
        ],
      ],
    ])("reads netstat of %s when ss is missing", (_, lines) => {
      listening("netstat", lines.join("\n"));
      const result = run();
      expect(result.status, result.stderr).toBe(0);
      expect(result.calls).toContain("devcontainer port=5175\n");
    });

    it("continues with 5173 and says so when no tool can list the ports", () => {
      const result = run({ ASSIGNED: "5180" });
      expect(result.status, result.stderr).toBe(0);
      expect(result.calls).toContain("devcontainer port=5173\n");
      expect(result.stderr).toContain("could not check which host ports are in use");
    });

    it("says so when the containers cannot be checked", () => {
      listening("ss", ss(5173));
      const result = run({ LIST_FAILURE: "1" });
      expect(result.status, result.stderr).toBe(0);
      expect(result.calls).toContain("devcontainer port=5174\n");
      expect(result.stderr).toContain("could not check the ports of all containers");
    });

    it("uses SPECDOJO_DOCS_PORT without choosing", () => {
      listening("ss", ss(5190));
      const result = run({ SPECDOJO_DOCS_PORT: "5190" });
      expect(result.status, result.stderr).toBe(0);
      expect(result.calls).toContain("devcontainer port=5190\n");
      expect(result.calls).not.toContain("docker ps -a -q\n");
    });

    it.each(["0", "65536", "051", "abc", "1234567"])("rejects SPECDOJO_DOCS_PORT=%s", (value) => {
      const result = run({ SPECDOJO_DOCS_PORT: value });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(`Invalid SPECDOJO_DOCS_PORT: ${value}`);
      expect(result.calls).not.toContain("devcontainer port=");
    });

    it("stops before creating the container when no port is free", () => {
      listening("ss", ss(...Array.from({ length: 27 }, (_, index) => 5173 + index)));
      const result = run();
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("No host port from 5173 to 5199 is free");
      expect(result.calls).not.toContain("devcontainer port=");
    });

    it("keeps the exit code of devcontainer up and explains the container left behind", () => {
      listening("ss", ss());
      const result = run({ UP_STATUS: "3", LEFT: "1" });
      expect(result.status).toBe(3);
      expect(result.stderr).toContain("devcontainer up failed");
      expect(result.stderr).toContain(`'${bin}/docker' rm own-stopped`);
      expect(result.calls).not.toMatch(/docker (rm|start|exec)/);
    });
  });

  it.each([
    ["a fixed number", [docsAppPort(5173)]],
    ["a fixed entry", [docsAppPort(5183)]],
    ["no docs site", undefined],
    ["the variable for another port", ["127.0.0.1:${localEnv:SPECDOJO_DOCS_PORT:4321}:4321"]],
  ])("does not choose a port for %s", (_, appPort) => {
    configure(appPort);
    listening("ss", ss(5173));
    const result = run();
    expect(result.status, result.stderr).toBe(0);
    expect(result.calls).toContain("devcontainer port=unset\n");
    expect(result.stderr).not.toContain("Host port of the docs site");
  });

  it("ignores a commented-out appPort", () => {
    writeFileSync(
      join(workspace, ".devcontainer/devcontainer.json"),
      `{\n  "remoteUser": "node",\n  // "appPort": ["${OPEN_DOCS_APP_PORT}"],\n  "appPort": [5173] // "${OPEN_DOCS_APP_PORT}"\n}\n`,
    );
    expect(run().calls).toContain("devcontainer port=unset\n");
  });

  describe("when a stopped container cannot start", () => {
    it.each([
      "Error response from daemon: Bind for 127.0.0.1:5173 failed: port is already allocated",
      "Error response from daemon: ports are not available: exposing port TCP 127.0.0.1:5173",
      "failed to bind host port 127.0.0.1:5173/tcp: address already in use",
    ])("shows the reason and how to recreate it, and removes nothing: %s", (message) => {
      configure([OPEN_DOCS_APP_PORT]);
      const result = run({ STOPPED: "1", START_ERROR: message });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(message);
      expect(result.stderr).toContain("uses a host port of this container");
      expect(result.stderr).toContain(`  '${bin}/docker' rm own-stopped\n`);
      expect(result.stderr).not.toContain("first ");
      expect(result.calls).not.toMatch(/docker (rm|exec)|^devcontainer/m);

      // 表示したコマンドは、空白や引用符を含むパスでもそのまま貼り付けて使える。
      const command = result.stderr.split("\n").find((line) => line.startsWith("  bash "))!;
      const words = spawnSync("/bin/bash", ["-c", `printf '%s\\n' ${command.trim()}`], {
        encoding: "utf8",
      });
      expect(words.stdout).toBe(`bash\n${script}\n${workspace}\n`);
    });

    it("tells to change a fixed port or SPECDOJO_DOCS_PORT first", () => {
      const env = { STOPPED: "1", START_ERROR: "port is already allocated" };
      configure([5173]);
      expect(run(env).stderr).toContain("first change the host port in appPort");
      configure([OPEN_DOCS_APP_PORT]);
      expect(run({ ...env, SPECDOJO_DOCS_PORT: "5190" }).stderr).toContain(
        "first set SPECDOJO_DOCS_PORT to a free port, or unset it; it is 5190",
      );
    });

    it("shows only the error of Docker for another reason", () => {
      configure([OPEN_DOCS_APP_PORT]);
      const result = run({ STOPPED: "1", START_ERROR: "no such image" });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("no such image");
      expect(result.stderr).not.toContain("docker' rm");
    });
  });

  describe("address of the docs site", () => {
    it("shows the port that Docker publishes before it attaches", () => {
      configure([5173]);
      const result = run({ RUNNING: "1", PUBLISHED: "127.0.0.1:5183" });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stderr).toContain("http://localhost:5183\n");
      expect(result.stderr).not.toContain("LocalForward");
      expect(result.calls.indexOf("docker port own-running 5173/tcp")).toBeLessThan(
        result.calls.indexOf("tmux new-session"),
      );
      expect(existsSync(join(root, "created"))).toBe(false);
    });

    it("shows the LocalForward line over SSH", () => {
      configure([OPEN_DOCS_APP_PORT]);
      const result = run({
        RUNNING: "1",
        PUBLISHED: "0.0.0.0:5183\n[::]:5183",
        SSH_CONNECTION: "192.0.2.1 50000 192.0.2.2 22",
      });
      expect(result.stderr).toContain("  LocalForward 5183 127.0.0.1:5183\n");
    });

    it("shows nothing when the docs site is not published", () => {
      configure();
      const result = run({ RUNNING: "1", SSH_CONNECTION: "x" });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stderr).toBe("");
    });
  });
});
