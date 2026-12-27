import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  restoreStagedRegisterTicketResponse,
  stageRegisterTicketResponse,
} from "../../../src/exec/run/register-sync.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

// PJR-SQKP（PJR-N12P の F3）: 個票の対応結果を退避した直後に runner が落ちても、executor からの再開で
// 前の対応結果を失わないことを確かめる。

const PROJECT = "sample";
const REGISTER = "docs/sample/controls/project-register";
const SOURCE = process.cwd();

let root: string;
let ticket: string;

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: root, env: gitEnvironment(), encoding: "utf8" }).trim();
}

const pendingPath = (extension: string): string =>
  join(root, ".git", `specdojo-ticket-response.${extension}`);
const read = (): string => readFileSync(ticket, "utf8");
const append = (text: string): void => writeFileSync(ticket, `${read().trimEnd()}\n\n${text}\n`);
const stage = (): string | undefined => stageRegisterTicketResponse(PROJECT, root, ticket);

beforeEach(async () => {
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  root = mkdtempSync(join(tmpdir(), "specdojo-ticket-recovery-"));
  const config = (sync: boolean): void =>
    writeFileSync(
      join(root, ".specdojo", "specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: PROJECT,
        projects: {
          [PROJECT]: {
            base_path: "docs/sample",
            project_register_path: "controls/project-register",
            execution_path: "execution",
            ...(sync ? { sync: { enabled: true } } : {}),
          },
        },
      }),
    );
  mkdirSync(join(root, ".specdojo"));
  config(false);
  cpSync(resolve(SOURCE, "docs/ja/specdojo/templates"), join(root, "docs/ja/specdojo/templates"), {
    recursive: true,
  });
  writeFileSync(join(root, ".gitignore"), "**/generated/\n");
  mkdirSync(join(root, REGISTER), { recursive: true });
  git("init", "-q", "-b", "develop");
  // 専用ブランチの remote の名前だけが要る。このテストは送受信をしない。
  git("remote", "add", "origin", join(root, "unused.git"));
  process.chdir(root);
  const program = new Command().exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(
    ["register", "add", "--project", PROJECT, "--id", "PJR-AB12", "--type", "todo"].concat(
      ["--title", "Recovery", "--topic", "recovery"],
      ["--registered", "2026-11-23T00:00:00Z"],
    ),
    { from: "user" },
  );
  const name = readdirSync(join(root, REGISTER)).find((file) => file.startsWith("pjr-ab12"));
  ticket = join(root, REGISTER, name!);
  config(true);
  git("add", "-A");
  git("commit", "-q", "-m", "init");
});

afterEach(() => {
  process.chdir(SOURCE);
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("ticket response set aside before a crash (PJR-SQKP)", () => {
  it("puts the response back when the runner died right after setting it aside", () => {
    append("前の対応結果。");
    const edited = read();
    expect(stage()).toBe(pendingPath("json"));
    // ここで runner が落ちた。個票は HEAD に戻っていて、executor の再開では前の結果が見えない。
    expect(read()).not.toContain("前の対応結果。");

    restoreStagedRegisterTicketResponse(root);

    expect(read()).toBe(edited);
    expect(existsSync(pendingPath("json"))).toBe(false);
  });

  it("puts it back on a ticket that advanced in the meantime", () => {
    append("前の対応結果。");
    stage();
    writeFileSync(ticket, read().replace("# ", "# 更新した "));
    git("commit", "-qam", "ticket advances");

    restoreStagedRegisterTicketResponse(root);

    expect(read()).toContain("# 更新した ");
    expect(read()).toContain("前の対応結果。");
  });

  it("combines an earlier response with a new edit after HEAD advanced", () => {
    append("前の対応結果。");
    stage();
    writeFileSync(ticket, read().replace("# ", "# 更新した "));
    git("commit", "-qam", "ticket advances");
    writeFileSync(ticket, read().replace("# 更新した ", "# 直した "));

    expect(stage()).toBe(pendingPath("json"));

    const { edited } = JSON.parse(readFileSync(pendingPath("json"), "utf8")) as { edited: string };
    expect(edited).toContain("# 直した ");
    expect(edited).toContain("前の対応結果。");
  });

  it.each([
    ["restoring", () => restoreStagedRegisterTicketResponse(root)],
    ["staging", () => stage()],
  ])("keeps both sides and names them when they conflict while %s", (_name, act) => {
    append("前の対応結果。");
    stage();
    append("別に書いた対応結果。");
    const current = read();

    let message = "";
    try {
      act();
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain("both are kept");
    expect(message).toContain(ticket);
    expect(message).toContain(pendingPath("md"));
    expect(message).toContain(pendingPath("json"));
    expect(read()).toBe(current);
    expect(readFileSync(pendingPath("md"), "utf8")).toContain("前の対応結果。");
    expect(existsSync(pendingPath("json"))).toBe(true);
  });
});
