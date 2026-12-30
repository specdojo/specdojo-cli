// 文書サイトの Dev Container の公開ポート。コンテナの中は 5173 のままにし、ホスト側の番号だけを選ぶ。
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createConnection, createServer } from "node:net";
import * as path from "node:path";
import { parse } from "jsonc-parser";

/** Port that the docs site listens on inside the container. */
export const CONTAINER_DOCS_PORT = 5173;
/** Last host port that is tried when none is given. */
export const LAST_HOST_PORT_CANDIDATE = 5199;

/** How the host port was decided. */
export type HostPortDecision =
  | { port: number; reason: "specified"; inUse: boolean }
  | { port: number; reason: "existing" | "free" | "insideContainer" | "noneFree" }
  | { port: number; reason: "busy"; busy: number[] };

/** What the choice asks the machine. Tests replace it so that they do not depend on the host. */
export interface HostPortEnvironment {
  insideContainer(): boolean;
  /** Host ports that Docker containers of other folders publish, running or stopped. */
  reservedPorts(repoRoot: string): Promise<ReadonlySet<number>>;
  isListening(port: number): Promise<boolean>;
}

/** `--host-port` などの値を番号にする。 */
export function parseHostPort(value: string, option: string): number {
  const port = /^[0-9]+$/.test(value.trim()) ? Number(value.trim()) : NaN;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid ${option}: ${JSON.stringify(value)}. Use a port from 1 to 65535.`);
  }
  return port;
}

/** The `appPort` entry for the host port. A number is already published on 127.0.0.1 only. */
export function docsAppPort(hostPort: number): number | string {
  return hostPort === CONTAINER_DOCS_PORT
    ? CONTAINER_DOCS_PORT
    : `127.0.0.1:${hostPort}:${CONTAINER_DOCS_PORT}`;
}

/** Host port that a parsed devcontainer.json publishes for the docs site, if it publishes it. */
export function publishedDocsHostPort(devcontainer: unknown): number | undefined {
  if (!devcontainer || typeof devcontainer !== "object") return undefined;
  const appPort = (devcontainer as { appPort?: unknown }).appPort;
  for (const entry of Array.isArray(appPort) ? appPort : [appPort]) {
    if (entry === CONTAINER_DOCS_PORT) return CONTAINER_DOCS_PORT;
    if (typeof entry !== "string") continue;
    const parts = entry
      .trim()
      .replace(/\/(tcp|udp)$/, "")
      .split(":");
    if (Number(parts.at(-1)) !== CONTAINER_DOCS_PORT) continue;
    const host = parts.length === 1 ? CONTAINER_DOCS_PORT : Number(parts.at(-2));
    if (Number.isInteger(host) && host > 0 && host <= 65535) return host;
  }
  return undefined;
}

async function existingHostPort(repoRoot: string): Promise<number | undefined> {
  const file = path.join(repoRoot, ".devcontainer", "devcontainer.json");
  if (!existsSync(file)) return undefined;
  return publishedDocsHostPort(
    parse(await readFile(file, "utf8"), [], { allowTrailingComma: true }),
  );
}

/**
 * The given port, else the port of the existing devcontainer.json, else the first port from 5173
 * that nothing on the host uses. Inside a container the host cannot be seen, so it stays 5173.
 */
export async function chooseHostPort(
  repoRoot: string,
  specified: number | undefined,
  environment: HostPortEnvironment = hostPortEnvironment,
): Promise<HostPortDecision> {
  const existing = await existingHostPort(repoRoot);
  if (specified === undefined && existing !== undefined) {
    return { port: existing, reason: "existing" };
  }
  if (environment.insideContainer()) {
    return specified === undefined
      ? { port: CONTAINER_DOCS_PORT, reason: "insideContainer" }
      : { port: specified, reason: "specified", inUse: false };
  }
  const reserved = await environment.reservedPorts(repoRoot);
  const used = async (port: number) => reserved.has(port) || (await environment.isListening(port));
  if (specified !== undefined) {
    // この repository のコンテナが今の番号を使っているのは、重なりではない。
    const inUse = specified !== existing && (await used(specified));
    return { port: specified, reason: "specified", inUse };
  }
  const busy: number[] = [];
  for (let port = CONTAINER_DOCS_PORT; port <= LAST_HOST_PORT_CANDIDATE; port += 1) {
    if (!(await used(port))) {
      return busy.length === 0 ? { port, reason: "free" } : { port, reason: "busy", busy };
    }
    busy.push(port);
  }
  return { port: CONTAINER_DOCS_PORT, reason: "noneFree" };
}

function connects(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    const finish = (result: boolean) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(500, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

function cannotListen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", (error: NodeJS.ErrnoException) => resolve(error.code === "EADDRINUSE"));
    server.listen({ host: "127.0.0.1", port }, () => server.close(() => resolve(false)));
  });
}

function docker(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("docker", args, { encoding: "utf8", timeout: 5000 }, (error, stdout) =>
      error ? reject(error) : resolve(stdout),
    );
  });
}

/** Ports in the output of `docker inspect` with one `<local folder>\t<PortBindings JSON>` per line. */
export function reservedPortsFromInspect(output: string, repoRoot: string): Set<number> {
  const ports = new Set<number>();
  for (const line of output.split(/\r?\n/)) {
    const [folder, json] = line.split("\t");
    if (!json || (folder && path.resolve(folder) === path.resolve(repoRoot))) continue;
    const bindings = JSON.parse(json) as Record<
      string,
      Array<{ HostIp?: string; HostPort?: string }> | null
    > | null;
    for (const binding of Object.values(bindings ?? {}).flatMap((value) => value ?? [])) {
      if (!["", "0.0.0.0", "127.0.0.1", undefined].includes(binding.HostIp)) continue;
      const port = Number(binding.HostPort);
      if (port > 0) ports.add(port);
    }
  }
  return ports;
}

export const hostPortEnvironment: HostPortEnvironment = {
  insideContainer: () =>
    existsSync("/.dockerenv") ||
    !!process.env.REMOTE_CONTAINERS ||
    !!process.env.CODESPACES ||
    !!process.env.DEVCONTAINER,
  async reservedPorts(repoRoot) {
    // docker が無い・動いていないときは、待ち受けの確認だけで選ぶ。
    try {
      const ids = (await docker(["ps", "-aq"])).split(/\s+/).filter(Boolean);
      if (ids.length === 0) return new Set();
      const format =
        '{{index .Config.Labels "devcontainer.local_folder"}}\t{{json .HostConfig.PortBindings}}';
      return reservedPortsFromInspect(
        await docker(["inspect", "--format", format, ...ids]),
        repoRoot,
      );
    } catch {
      return new Set();
    }
  },
  async isListening(port) {
    return (await connects(port)) || (await cannotListen(port));
  },
};
