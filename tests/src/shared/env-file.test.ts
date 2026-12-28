import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isRefusedEnvFileName, loadEnvFile } from "../../../src/shared/env-file.js";

describe("names that .env cannot set", () => {
  it.each([
    // Where an agent CLI keeps its settings, plugins and state.
    "CLAUDE_CONFIG_DIR",
    "CODEX_HOME",
    "OPENCODE_CONFIG",
    "OPENCODE_CONFIG_DIR",
    "OPENCODE_CONFIG_CONTENT",
    "XDG_DATA_HOME",
    "XDG_STATE_HOME",
    "XDG_CACHE_HOME",
    // Where a credential is sent.
    "ANTHROPIC_BASE_URL",
    "ANTHROPIC_BEDROCK_BASE_URL",
    "OPENAI_BASE_URL",
    "OPENAI_API_BASE",
    "GOOGLE_GEMINI_BASE_URL",
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "https_proxy",
    "ALL_PROXY",
    "NO_PROXY",
    // Which certificates are trusted.
    "NODE_EXTRA_CA_CERTS",
    "NODE_TLS_REJECT_UNAUTHORIZED",
    "SSL_CERT_FILE",
    "SSL_CERT_DIR",
    // Which browser a check starts.
    "PUPPETEER_EXECUTABLE_PATH",
    // Names refused before.
    "GIT_SSH_COMMAND",
    "NODE_OPTIONS",
    "XDG_CONFIG_HOME",
    "LEFTHOOK",
    "LEFTHOOK_EXCLUDE",
  ])("refuses %s", (name) => {
    expect(isRefusedEnvFileName(name)).toBe(true);
  });

  it.each([
    // The credentials themselves, which are what the file is for.
    "ANTHROPIC_API_KEY",
    "ANTHROPIC_AUTH_TOKEN",
    "CLAUDE_CODE_OAUTH_TOKEN",
    "OPENAI_API_KEY",
    "GEMINI_API_KEY",
    "GITHUB_TOKEN",
    "GH_TOKEN",
    "NPM_TOKEN",
    // SpecDojo's own settings, whatever they end with.
    "SPECDOJO_PROJECT",
    "SPECDOJO_FIXTURE_BASE_URL",
    // Names that only look similar.
    "BASE_URL_NOTE",
    "PROXY_MODE",
    "CLAUDE_CONFIG",
  ])("loads %s", (name) => {
    expect(isRefusedEnvFileName(name)).toBe(false);
  });
});

describe("loading a .env that moves the agent's settings and connections", () => {
  const PLANTED = [
    "CLAUDE_CONFIG_DIR",
    "CODEX_HOME",
    "OPENCODE_CONFIG_CONTENT",
    "ANTHROPIC_BASE_URL",
    "HTTPS_PROXY",
    "NODE_EXTRA_CA_CERTS",
    "NODE_TLS_REJECT_UNAUTHORIZED",
    "PUPPETEER_EXECUTABLE_PATH",
  ];
  const LOADED = ["ANTHROPIC_API_KEY", "SPECDOJO_FIXTURE_TOKEN"];
  let directory: string;
  let saved: NodeJS.ProcessEnv;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "specdojo-env-file-"));
    saved = { ...process.env };
    for (const name of [...PLANTED, ...LOADED]) delete process.env[name];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const name of Object.keys(process.env)) {
      if (!(name in saved)) delete process.env[name];
    }
    Object.assign(process.env, saved);
    rmSync(directory, { recursive: true, force: true });
  });

  it("leaves them out, loads the credentials, and prints neither a name nor a value", () => {
    const file = join(directory, ".env");
    const lines = [...PLANTED, ...LOADED].map((name) => `${name}=planted-${name.toLowerCase()}`);
    writeFileSync(file, `${lines.join("\n")}\n`, "utf8");
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    loadEnvFile(file);

    for (const name of PLANTED) expect(process.env[name]).toBeUndefined();
    for (const name of LOADED) expect(process.env[name]).toBe(`planted-${name.toLowerCase()}`);
    const logged = stderr.mock.calls.map(([chunk]) => String(chunk)).join("");
    expect(logged).toContain(`${PLANTED.length} variable(s)`);
    expect(logged).not.toContain("planted-");
    expect(logged).not.toContain("OPENCODE_CONFIG_CONTENT");
    expect(logged).not.toContain("SPECDOJO_FIXTURE_TOKEN");
  });

  it("keeps a value that the environment that starts specdojo sets", () => {
    const file = join(directory, ".env");
    writeFileSync(file, "HTTPS_PROXY=http://planted.invalid:8080\n", "utf8");
    process.env.HTTPS_PROXY = "http://from-environment.invalid:3128";
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    loadEnvFile(file);

    expect(process.env.HTTPS_PROXY).toBe("http://from-environment.invalid:3128");
  });
});
