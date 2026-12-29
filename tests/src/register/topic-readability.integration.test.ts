import { Command } from "commander";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { planRegisterItem, registerRegisterCommands } from "../../../src/register/register.js";

const REGISTER_REL = "docs/ja/projects/prj-0001/controls/project-register";
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const originalCwd = process.cwd();

let root = "";
let registerDir = "";
let output: string[] = [];

function write(path: string, content: string): void {
  writeFileSync(join(root, path), content, "utf8");
}

function denySecretNames(): void {
  mkdirSync(join(root, ".claude"), { recursive: true });
  write(".claude/settings.json", '{ "permissions": { "deny": ["Read(./**/*secret*)"] } }\n');
}

function denyKeyNames(): void {
  mkdirSync(join(root, ".claude"), { recursive: true });
  write(".claude/settings.json", '{ "permissions": { "deny": ["Read(./**/*key*)"] } }\n');
}

function agentMember(nickname: string, stage: string): string[] {
  const command = `node -e "require('node:fs').writeFileSync('agent-ran.txt','')"`;
  return [
    `  - nickname: ${nickname}`,
    `    display_name: ${nickname}`,
    "    roles: []",
    "    type: agent",
    "    provider: claude",
    `    stage_role: ${stage}`,
    "    capabilities: []",
    "    proficiency: normal",
    "    priority: 1",
    "    mode: edit",
    `    command: ${JSON.stringify(command)}`,
  ];
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-topic-readability-"));
  registerDir = join(root, REGISTER_REL);
  mkdirSync(registerDir, { recursive: true });
  mkdirSync(join(root, ".specdojo"), { recursive: true });
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      current_project: "prj-0001",
      projects: {
        "prj-0001": {
          base_path: "docs/ja/projects/prj-0001",
          schedule_path: "schedule",
          execution_path: "execution",
          project_register_path: "controls/project-register",
        },
      },
    }),
  );
  write(
    ".specdojo/agent-members.yaml",
    [
      "version: 1",
      "members:",
      ...agentMember("fake-executor", "executor"),
      ...agentMember("fake-reporter", "reporter"),
      "",
    ].join("\n"),
  );
  cpSync(
    join(originalCwd, "docs/ja/specdojo/templates"),
    join(root, "docs/ja/specdojo/templates"),
    { recursive: true },
  );
  for (const key of ENV_KEYS) delete process.env[key];
  process.chdir(root);
  output = [];
  for (const stream of [process.stdout, process.stderr]) {
    vi.spyOn(stream, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  process.chdir(originalCwd);
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
  rmSync(root, { recursive: true, force: true });
});

async function run(register: (program: Command) => void, args: string[]): Promise<void> {
  const program = new Command();
  program.exitOverride();
  register(program);
  await program.parseAsync(args, { from: "user" });
}

function add(...args: string[]): Promise<void> {
  return run(registerRegisterCommands, [
    "register",
    "add",
    "--type",
    "todo",
    "--id",
    "PJR-AB12",
    ...args,
  ]);
}

describe("agent が読めない名前の個票", () => {
  it("register add は明示された topic を理由と直し方を示して拒む", async () => {
    denySecretNames();
    await add("--title", "項目", "--topic", "default-secrets");

    expect(process.exitCode).toBe(1);
    expect(output.join("")).toContain('rule "./**/*secret*" in .claude/settings.json');
    expect(output.join("")).toContain("Choose a --topic");
    expect(existsSync(join(registerDir, "pjr-ab12-default-secrets.md"))).toBe(false);
  });

  it("register add がタイトルから導く topic は読める名前になる", async () => {
    denySecretNames();
    await add("--title", "Ignore default secrets");

    expect(process.exitCode).toBeUndefined();
    expect(existsSync(join(registerDir, "pjr-ab12-ignore-default.md"))).toBe(true);
    expect(output.join("")).toContain('derived topic "ignore-default"');
  });

  it("register update --topic は読めない名前への改名を拒む", async () => {
    denySecretNames();
    await add("--title", "項目", "--topic", "item-one");
    await run(registerRegisterCommands, [
      "register",
      "update",
      "--id",
      "PJR-AB12",
      "--topic",
      "my-secret",
    ]);

    expect(process.exitCode).toBe(1);
    expect(output.join("")).toContain('Invalid topic: "my-secret"');
    expect(existsSync(join(registerDir, "pjr-ab12-item-one.md"))).toBe(true);
  });

  it("exec run --register は agent の起動と状態の変更の前に止まる", async () => {
    await add("--title", "項目", "--topic", "default-secrets");
    const ticket = join(registerDir, "pjr-ab12-default-secrets.md");
    const before = readFileSync(ticket, "utf8");
    denySecretNames();

    await run(registerExecCommands, ["exec", "run", "--register", "PJR-AB12", "--in-place"]);

    expect(process.exitCode).toBe(1);
    expect(output.join("")).toContain("Cannot run PJR-AB12: agents cannot read the ticket");
    expect(output.join("")).toContain("register update --project prj-0001 --id PJR-AB12 --topic");
    expect(existsSync(join(root, "agent-ran.txt"))).toBe(false);
    expect(readFileSync(ticket, "utf8")).toBe(before);
  });

  it("register add は採番後のファイル名が読み取りの拒否に当たるとき、当たらない ID を引き直す", async () => {
    denyKeyNames();
    const candidates = ["PJR-KEY1", "PJR-AB12"];
    let index = 0;

    await run(
      (program) =>
        registerRegisterCommands(program, {
          planRegisterItem: (opts) =>
            planRegisterItem({ ...opts, nextCandidate: () => candidates[index++] ?? "" }),
        }),
      ["register", "add", "--type", "todo", "--title", "項目", "--topic", "item-one"],
    );

    expect(process.exitCode).toBeUndefined();
    expect(existsSync(join(registerDir, "pjr-key1-item-one.md"))).toBe(false);
    expect(existsSync(join(registerDir, "pjr-ab12-item-one.md"))).toBe(true);
    expect(output.join("")).not.toContain("Warning: agents cannot read the ticket");
  });

  it("register add は引き直しても読み取りの拒否に当たるとき、止めずに原因の規則を示して警告する", async () => {
    denyKeyNames();
    const candidates = ["PJR-KEY1", "PJR-KEY2"];
    let index = 0;

    await run(
      (program) =>
        registerRegisterCommands(program, {
          planRegisterItem: (opts) =>
            planRegisterItem({
              ...opts,
              nextCandidate: () => candidates[index++] ?? "",
              maxAttempts: 4,
            }),
        }),
      ["register", "add", "--type", "todo", "--title", "項目", "--topic", "item-one"],
    );

    expect(process.exitCode).toBeUndefined();
    expect(existsSync(join(registerDir, "pjr-key1-item-one.md"))).toBe(true);
    expect(output.join("")).toContain("Warning: agents cannot read the ticket");
    expect(output.join("")).toContain('rule "./**/*key*" in .claude/settings.json');
  });

  it("register add は --id を明示したとき引き直さず、止めずに原因の規則を示して警告する", async () => {
    denyKeyNames();
    let draws = 0;

    await run(
      (program) =>
        registerRegisterCommands(program, {
          planRegisterItem: (opts) =>
            planRegisterItem({
              ...opts,
              nextCandidate: () => {
                draws += 1;
                return "PJR-AB12";
              },
            }),
        }),
      [
        "register",
        "add",
        "--type",
        "todo",
        "--id",
        "PJR-KEY1",
        "--title",
        "項目",
        "--topic",
        "item-one",
      ],
    );

    expect(process.exitCode).toBeUndefined();
    expect(draws).toBe(0);
    expect(existsSync(join(registerDir, "pjr-key1-item-one.md"))).toBe(true);
    expect(existsSync(join(registerDir, "pjr-ab12-item-one.md"))).toBe(false);
    expect(output.join("")).toContain("Warning: agents cannot read the ticket");
    expect(output.join("")).toContain('rule "./**/*key*" in .claude/settings.json');
    expect(output.join("")).toContain("register renumber --id PJR-KEY1");
  });
});
