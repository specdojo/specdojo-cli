import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chooseHostPort,
  hostPortEnvironment,
  parseHostPort,
  publishedDocsHostPort,
  reservedPortsFromInspect,
  type HostPortEnvironment,
} from "../../../src/devcontainer/host-port.js";
import { runDevcontainerScaffold } from "../../../src/devcontainer/scaffold.js";
import { collectGeneratedDriftCandidates } from "../../../src/update/generated-drift.js";

const PACKAGE_ROOT = resolve(process.cwd());
let root: string;
let repo: string;
let stdout: string[];

function machine(
  listening: number[] = [],
  options: { reserved?: number[]; insideContainer?: boolean } = {},
): HostPortEnvironment {
  return {
    insideContainer: () => options.insideContainer ?? false,
    reservedPorts: async () => new Set(options.reserved ?? []),
    isListening: async (port) => listening.includes(port),
  };
}

async function scaffold(
  environment: HostPortEnvironment,
  options: { hostPort?: number; force?: boolean; dryRun?: boolean } = {},
): Promise<void> {
  await runDevcontainerScaffold({
    packageRoot: PACKAGE_ROOT,
    repoRoot: repo,
    providers: [],
    editors: [],
    ollama: false,
    cron: false,
    tmux: false,
    force: options.force ?? false,
    dryRun: options.dryRun ?? false,
    hostPort: options.hostPort,
    hostPortEnvironment: environment,
    timeZone: null,
  });
}

const read = (file: string): string => readFileSync(join(repo, ".devcontainer", file), "utf8");
const json = () => JSON.parse(read("devcontainer.json"));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-host-port-"));
  repo = join(root, "repo");
  mkdirSync(repo);
  stdout = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    stdout.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("host port of the Dev Container", () => {
  it("keeps 5173 when it is free", async () => {
    await scaffold(machine());

    expect(json().appPort).toEqual([5173]);
    expect(stdout.join("")).toContain("5173 (it is not in use)");
  });

  it("chooses the next free port and keeps 5173 inside the container", async () => {
    await scaffold(machine([5173], { reserved: [5174] }));

    expect(json().appPort).toEqual(["127.0.0.1:5175:5173"]);
    expect(json().portsAttributes).toEqual({
      "5173": { label: "SpecDojo docs (host port 5175)" },
    });
    expect(read("remote-host/ssh-config.sample")).toContain("LocalForward 5175 127.0.0.1:5175");
    expect(stdout.join("")).toContain("5175 (in use: 5173, 5174)");
  });

  it("uses the specified port and warns when it is in use", async () => {
    await scaffold(machine([6000]), { hostPort: 6000 });

    expect(json().appPort).toEqual(["127.0.0.1:6000:5173"]);
    expect(stdout.join("")).toContain("Warning: the specified host port 6000");
  });

  it("keeps the port of the existing file on --force", async () => {
    await scaffold(machine(), { hostPort: 5183 });
    await scaffold(machine([5183]), { force: true });

    expect(json().appPort).toEqual(["127.0.0.1:5183:5173"]);
    expect(stdout.join("")).toContain("kept from the current devcontainer.json");
  });

  it("does not probe the ports inside a container", async () => {
    await scaffold(machine([5173], { insideContainer: true }));

    expect(json().appPort).toEqual([5173]);
    expect(stdout.join("")).toContain("cannot be checked from inside a container");
  });

  it("reports the port on --dry-run without writing", async () => {
    await scaffold(machine([5173]), { dryRun: true });

    expect(stdout.join("")).toContain("5174 (in use: 5173)");
    expect(() => json()).toThrow();
  });

  it("guides to --host-port when no port is free", async () => {
    const all = Array.from({ length: 27 }, (_, index) => 5173 + index);

    await expect(chooseHostPort(repo, undefined, machine(all))).resolves.toEqual({
      port: 5173,
      reason: "noneFree",
    });
  });

  it("lets update see no difference in the port", async () => {
    await scaffold(machine([5173]));

    const drift = await collectGeneratedDriftCandidates({
      repoRoot: repo,
      nextRoot: PACKAGE_ROOT,
    });
    const paths = drift.candidates.map((candidate) => candidate.entry.destinationRelPath);

    expect(paths).not.toContain(".devcontainer/devcontainer.json");
    expect(paths).not.toContain(".devcontainer/remote-host/ssh-config.sample");
  });
});

describe("host port helpers", () => {
  it("rejects values that are not a port", () => {
    expect(parseHostPort("5183", "--host-port")).toBe(5183);
    for (const value of ["", "0", "65536", "51.3", "abc"]) {
      expect(() => parseHostPort(value, "--host-port")).toThrow("Invalid --host-port");
    }
  });

  it("reads the host port of the docs site from appPort", () => {
    expect(publishedDocsHostPort({ appPort: [4321, "127.0.0.1:5183:5173"] })).toBe(5183);
    expect(publishedDocsHostPort({ appPort: "5180:5173" })).toBe(5180);
    expect(publishedDocsHostPort({ appPort: [5173] })).toBe(5173);
    expect(publishedDocsHostPort({ appPort: [4321] })).toBeUndefined();
  });

  it("collects the ports of containers of other folders", () => {
    const bindings = (ip: string, port: number) =>
      JSON.stringify({ "5173/tcp": [{ HostIp: ip, HostPort: String(port) }] });
    const output = [
      `/other\t${bindings("127.0.0.1", 5173)}`,
      `${repo}\t${bindings("127.0.0.1", 5174)}`,
      `\t${bindings("", 5175)}`,
      `/remote\t${bindings("192.0.2.1", 5176)}`,
      "/none\tnull",
    ].join("\n");

    expect([...reservedPortsFromInspect(output, repo)]).toEqual([5173, 5175]);
  });

  it("finds a port that is listened on", async () => {
    const server = createServer();
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    try {
      await expect(hostPortEnvironment.isListening(port)).resolves.toBe(true);
    } finally {
      await new Promise<void>((done) => server.close(() => done()));
    }
  });
});
