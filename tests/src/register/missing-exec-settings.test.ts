import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Command } from "commander";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerRegisterCommands } from "../../../src/register/register.js";

// todo の起票で、agent の名簿か実行の設定が無いことを 1 行で知らせる（PJR-Q29S）。

const REGISTER = "docs/sample/controls/project-register";
const ROSTER = ".specdojo/agent-members.yaml";
const DEFAULTS = ".specdojo/exec-defaults.yaml";
const COMMAND = "npx specdojo init --exec --provider <name> --project sample";

describe("register add without the settings for running agents", () => {
  const originalCwd = process.cwd();
  let root: string;
  let stderr: string[];

  function writeConfig(extra: object = {}, run: object = {}): void {
    writeFileSync(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "sample",
        ...extra,
        projects: {
          sample: {
            base_path: "docs/sample",
            project_register_path: "controls/project-register",
            execution_path: "execution",
            run,
          },
        },
      }),
    );
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-missing-exec-settings-"));
    mkdirSync(join(root, ".specdojo"));
    mkdirSync(join(root, REGISTER), { recursive: true });
    writeConfig();
    for (const locale of ["ja", "en"]) {
      const templates = `docs/${locale}/specdojo/templates`;
      cpSync(join(originalCwd, templates), join(root, templates), { recursive: true });
    }
    process.chdir(root);
    stderr = [];
    vi.stubEnv("SPECDOJO_PROJECT", "");
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      stderr.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    process.chdir(originalCwd);
    rmSync(root, { recursive: true, force: true });
    process.exitCode = undefined;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function add(...args: string[]): Promise<string> {
    stderr.length = 0;
    const program = new Command().exitOverride();
    registerRegisterCommands(program);
    await program.parseAsync(["register", "add", ...args], { from: "user" });
    return stderr.join("");
  }

  const item = (type: string): string[] => ["--type", type, "--title", "topic", "--topic", "topic"];
  const tickets = (): number =>
    readdirSync(join(root, REGISTER)).filter((name) => name.endsWith(".md")).length;

  it("names the missing files and the command in one line, and keeps the filing successful", async () => {
    expect(await add(...item("todo"))).toBe(
      `agent で実行するための設定がありません: ${DEFAULTS}, ${ROSTER}。agent に任せる前に \`${COMMAND}\` で用意してください。\n`,
    );
    expect(process.exitCode).toBeUndefined();
    expect(tickets()).toBe(1);
  });

  it("names only the file that is missing, and nothing when both exist", async () => {
    writeFileSync(join(root, ROSTER), "version: 1\nmembers: []\n");
    const notice = await add(...item("todo"));
    expect(notice).toContain(DEFAULTS);
    expect(notice).not.toContain(ROSTER);
    writeFileSync(join(root, DEFAULTS), "version: 1\n");
    expect(await add(...item("todo"))).toBe("");
  });

  it("follows the configured path and the output locale", async () => {
    writeFileSync(join(root, ROSTER), "version: 1\nmembers: []\n");
    writeConfig({ output_locale: "en" }, { exec_defaults: ".specdojo/exec-sample.yaml" });
    expect(await add(...item("todo"))).toBe(
      `Settings for running agents are missing: .specdojo/exec-sample.yaml. Before leaving work to an agent, create them with \`${COMMAND}\`.\n`,
    );
  });

  it.each(["issue", "question", "decision"])("stays silent for %s", async (type) => {
    expect(await add(...item(type))).toBe("");
    expect(tickets()).toBe(1);
  });

  it("stays silent for a dry run, a failed filing and a filing from another repository", async () => {
    expect(await add(...item("todo"), "--dry-run")).toBe("");
    const origin = ["--origin-project", "other", "--origin-repository", "other-repo"];
    expect(await add(...item("todo"), ...origin)).toBe("");
    expect(tickets()).toBe(1);
    const failed = await add(...item("todo"), "--priority", "unknown");
    expect(process.exitCode).toBe(1);
    expect(failed).not.toContain("init --exec");
  });

  it("shows one line for a batch that has a todo", async () => {
    const batch = join(root, "items.yaml");
    const writeBatch = (...types: string[]): void => {
      const items = types.map((type, index) => ({ type, title: `item ${index}`, topic: "item" }));
      writeFileSync(batch, JSON.stringify({ items }));
    };
    writeBatch("issue", "question");
    expect(await add("--batch", batch)).toBe("");
    writeBatch("todo", "issue", "todo");
    expect((await add("--batch", batch)).match(/init --exec/gu)).toHaveLength(1);
    expect(tickets()).toBe(5);
  });
});
