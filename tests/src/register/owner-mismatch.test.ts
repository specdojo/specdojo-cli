import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Command } from "commander";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { registerRegisterCommands } from "../../../src/register/register.js";
import {
  readRegisterEventsFromContent,
  registerEventFilePath,
} from "../../../src/register/events.js";

// question / decision を decided にする記帳で、--by の主体が担当のロールを持たないときの警告（PJR-S3ZM）。

const REGISTER_REL = "docs/prj-0001/controls/project-register";
const ID = "PJR-AB12";

function human(nickname: string, roles: string): string[] {
  return [
    `  - nickname: ${nickname}`,
    `    display_name: ${nickname}`,
    `    roles: [${roles}]`,
    "    type: human",
  ];
}

function agent(nickname: string, roles: string): string[] {
  return [
    `  - nickname: ${nickname}`,
    `    display_name: ${nickname}`,
    `    roles: [${roles}]`,
    "    type: agent",
    "    provider: codex",
    "    capabilities: []",
    "    proficiency: normal",
    "    priority: 1",
  ];
}

describe("register decision by an actor without the owner's role", () => {
  const originalCwd = process.cwd();
  let root: string;
  let stderr: ReturnType<typeof vi.spyOn>;

  function write(path: string, lines: string[]): void {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, `${lines.join("\n")}\n`, "utf8");
  }

  function writeConfig(opts: { members?: boolean; locale?: string } = {}): void {
    write(".specdojo/specdojo.config.json", [
      JSON.stringify({
        version: 1,
        current_project: "prj-0001",
        ...(opts.locale ? { output_locale: opts.locale } : {}),
        projects: {
          "prj-0001": {
            base_path: "docs/prj-0001",
            project_register_path: "controls/project-register",
            execution_path: "execution",
            ...(opts.members === false ? {} : { members_path: "pm-members.yaml" }),
            run: { register_date_timezone: "UTC" },
          },
        },
      }),
    ]);
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-owner-mismatch-"));
    writeConfig();
    write("docs/prj-0001/pm-members.yaml", [
      "id: prj-0001:pm-members",
      "type: project",
      "status: ready",
      "title: Test members",
      "rulebook: specdojo:pm-members-rulebook",
      "version: 1",
      "project_id: prj-0001",
      "members:",
      ...human("po", "PO, PM"),
      ...human("collab-a", "BA, DEV"),
      ...human("guest", ""),
    ]);
    write(".specdojo/agent-members.yaml", [
      "version: 1",
      "members:",
      ...agent("codex", "DEV, QA"),
      ...agent("po-helper", "PO"),
      "aliases:",
      "  - nickname: legacy-codex",
      "    alias_of: codex",
    ]);
    for (const locale of ["ja", "en"]) {
      cpSync(
        join(originalCwd, `docs/${locale}/specdojo/templates`),
        join(root, `docs/${locale}/specdojo/templates`),
        { recursive: true },
      );
    }
    process.chdir(root);
    vi.stubEnv("SPECDOJO_ACTOR", "");
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    rmSync(root, { recursive: true, force: true });
    process.exitCode = undefined;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function register(...args: string[]): Promise<void> {
    const program = new Command().exitOverride();
    registerRegisterCommands(program);
    await program.parseAsync(["register", ...args], { from: "user" });
  }

  async function add(type: string, owner: string, ...rest: string[]): Promise<void> {
    await register(
      ...["add", "--type", type, "--id", ID, "--title", "topic", "--topic", "topic"],
      ...["--owner", owner, ...rest],
    );
  }

  async function close(...args: string[]): Promise<void> {
    await register("close", "--id", ID, ...args);
  }

  function warnings(): string {
    return stderr.mock.calls.map((call: unknown[]) => String(call[0])).join("");
  }

  function lastEvent(): { action: string; actor: string; to_status: string; reason: string } {
    const path = registerEventFilePath(join(root, REGISTER_REL), ID);
    return readRegisterEventsFromContent(readFileSync(path, "utf8"), path).at(-1)!;
  }

  it.each(["question", "decision"])(
    "warns on stderr and still records a %s as decided",
    async (type) => {
      await add(type, "PO");
      await close("--by", "collab-a", "--reason", "確認した");

      expect(warnings()).toBe(
        `WARN: ${ID} の担当のロールは PO ですが、--by の collab-a が持つロールは BA、DEV です。` +
          "記帳は止めません。意図した記帳なら --allow-owner-mismatch を付けると、警告を出さず、event の理由に残します。\n",
      );
      expect(process.exitCode).toBeUndefined();
      expect(lastEvent()).toMatchObject({
        action: "close",
        actor: "collab-a",
        to_status: "decided",
        reason: "確認した",
      });
    },
  );

  it("gives the same warning on --dry-run and writes nothing", async () => {
    await add("question", "PO");
    await close("--by", "collab-a", "--dry-run");

    expect(warnings()).toContain(`WARN: ${ID} の担当のロールは PO`);
    expect(process.exitCode).toBeUndefined();
    expect(lastEvent().action).toBe("add");
  });

  it("writes the warning in English when output_locale is en", async () => {
    writeConfig({ locale: "en" });
    await add("question", "PO");
    await close("--by", "collab-a");

    expect(warnings()).toBe(
      `WARN: The owner role of ${ID} is PO, but collab-a given by --by has the roles BA, DEV. ` +
        "The record is not stopped. If this is intended, add --allow-owner-mismatch to silence this warning and note it in the event reason.\n",
    );
  });

  it("silences the warning with --allow-owner-mismatch and keeps it in the event reason", async () => {
    await add("question", "PO");
    await close("--by", "collab-a", "--reason", "PO から委任", "--allow-owner-mismatch");

    expect(warnings()).toBe("");
    expect(lastEvent().reason).toBe("PO から委任 (--allow-owner-mismatch: owner PO)");
  });

  it("does not touch the reason when --allow-owner-mismatch was not needed", async () => {
    await add("question", "PO");
    await close("--by", "po", "--reason", "確認した", "--allow-owner-mismatch");

    expect(warnings()).toBe("");
    expect(lastEvent().reason).toBe("確認した");
  });

  it.each([
    ["an agent alias without the role", "legacy-codex", "--by の codex が持つロールは DEV、QA"],
    [
      "a reserved actor",
      "specdojo-orchestrator",
      "--by の specdojo-orchestrator が持つロールは なし",
    ],
    ["a person without roles", "guest", "--by の guest が持つロールは なし"],
  ])("warns for %s", async (_label, by, expected) => {
    await add("decision", "PO");
    await close("--by", by);

    expect(warnings()).toContain(expected);
    expect(lastEvent().to_status).toBe("decided");
  });

  it.each([
    ["the owner is a person", "po", ["--by", "collab-a"]],
    ["the owner is an agent", "codex", ["--by", "collab-a"]],
    ["the owner is _TODO_", "_TODO_", ["--by", "collab-a"]],
    ["the owner is -", "-", ["--by", "collab-a"]],
    ["no person in the roster has the owner role", "UX", ["--by", "collab-a"]],
    ["only an agent has the owner role", "QA", ["--by", "collab-a"]],
    ["--by is omitted", "PO", []],
    ["the actor has the role", "PO", ["--by", "po"]],
    ["the agent actor has the role", "PO", ["--by", "po-helper"]],
    ["the item is not set to decided", "PO", ["--by", "collab-a", "--status", "done"]],
  ])("does not warn when %s", async (_label, owner, args) => {
    await add("question", owner);
    await close(...args);

    expect(warnings()).toBe("");
    expect(lastEvent().action).toBe("close");
  });

  it("does not warn in a project without a members roster", async () => {
    writeConfig({ members: false });
    await add("question", "PO");
    await close("--by", "codex");

    expect(warnings()).toBe("");
    expect(lastEvent().action).toBe("close");
  });

  it.each(["reject", "defer"])("does not warn on %s", async (command) => {
    await add("decision", "PO");
    await register(command, "--id", ID, "--by", "collab-a");

    expect(warnings()).toBe("");
    expect(lastEvent().action).toBe(command);
  });

  it("does not warn when another item type is closed as decided", async () => {
    await add("risk", "PO");
    await close("--by", "collab-a", "--status", "decided");

    expect(warnings()).toBe("");
    expect(lastEvent().to_status).toBe("decided");
  });

  it("warns when an item is added as already decided", async () => {
    await add("decision", "PO", "--status", "decided", "--by", "collab-a", "--dry-run");
    expect(warnings()).toContain("の担当のロールは PO");

    stderr.mockClear();
    await add("decision", "PO", "--status", "decided", "--by", "collab-a");
    expect(warnings()).toContain(`WARN: ${ID} の担当のロールは PO`);
    expect(lastEvent()).toMatchObject({ to_status: "decided", reason: "item added" });
  });

  it("accepts --allow-owner-mismatch when an item is added as already decided", async () => {
    const by = ["--by", "collab-a", "--allow-owner-mismatch"];
    await add("decision", "PO", "--status", "decided", ...by);

    expect(warnings()).toBe("");
    expect(lastEvent().reason).toBe("item added (--allow-owner-mismatch: owner PO)");
  });

  it("does not warn when an undecided item is added", async () => {
    await add("decision", "PO", "--by", "collab-a");

    expect(warnings()).toBe("");
  });
});
