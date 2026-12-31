import { mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { Command } from "commander";
import { load } from "js-yaml";
import {
  evaluateRepositoryNotices,
  defaultNoticeSource,
  registerNoticeCommands,
} from "../../../src/notice/command.js";
import { noticeDoctorChecks } from "../../../src/doctor/doctor.js";
import { runInit } from "../../../src/init/init.js";
import { registerConfigCommands } from "../../../src/commands/config.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";
import { runOrchestratorBrief } from "../../../src/orchestrator/brief.js";

const originalCwd = process.cwd();
const dirs: string[] = [];
afterEach(() => {
  process.chdir(originalCwd);
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
  vi.restoreAllMocks();
});

it.each(["interactive", "yes", "project"])(
  "initializes an empty directory via %s",
  async (mode) => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-init-onboarding-"));
    dirs.push(dir);
    process.chdir(dir);
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    const question = vi
      .fn()
      .mockResolvedValueOnce("en")
      .mockResolvedValueOnce("codex")
      .mockResolvedValueOnce("alice");
    if (mode === "interactive") {
      await runInit({}, { prompter: { question, close() {} } });
    } else {
      await runInit(mode === "yes" ? { yes: true } : { project: "prj-1234" });
    }
    const config = loadConfig(dir).config!;
    const projectId = mode === "project" ? "prj-1234" : "prj-0001";
    if (mode === "interactive") {
      expect(question).toHaveBeenCalledTimes(3);
      expect(config.projects).toEqual({});
      expect(config.current_project).toBeUndefined();
      expect(loadConfig(dir).userNickname).toBe("alice");
      expect(existsSync(join(dir, "docs/ja/projects"))).toBe(false);
      // project が無くても、agent に実行を任せる設定はそろう。
      expect(existsSync(join(dir, ".specdojo/agent-members.yaml"))).toBe(true);
      expect(existsSync(join(dir, ".specdojo/exec-defaults.yaml"))).toBe(true);
      expect(existsSync(join(dir, ".agents/skills/specdojo-onboarding/SKILL.md"))).toBe(true);
      // package.json が無いので、npm の script ではなく同じ起動のコマンドを案内する。
      expect(output.join("")).toContain("Run npx specdojo orchestrator launch");
      expect(output.join("")).not.toContain("npm run orch:");
      expect(output.join("")).toContain(
        "\n  2. The orchestrator starts configuration from stage 0",
      );
      // 土台の commit は、project の設定と一緒に 1 回で済むよう、設定の後に案内する。
      expect(output.join("")).toMatch(/\n {2}3\. .*commit them on main together/u);
      const brief = JSON.parse(await runOrchestratorBrief({ format: "json" }));
      expect(brief.stage.number).toBe(0);
      expect(brief.cautions).not.toContainEqual(
        expect.objectContaining({ kind: "missing-nickname" }),
      );
      expect(brief.cautions).not.toContainEqual(
        expect.objectContaining({ kind: "missing-exec-settings" }),
      );
      const dryProgram = new Command();
      registerConfigCommands(dryProgram);
      const before = readFileSync(join(dir, ".specdojo/specdojo.config.json"), "utf8");
      await dryProgram.parseAsync(
        ["config", "init", "--project", projectId, "--name", "Example", "--dry-run"],
        { from: "user" },
      );
      expect(readFileSync(join(dir, ".specdojo/specdojo.config.json"), "utf8")).toBe(before);
      expect(existsSync(join(dir, "docs/ja/projects"))).toBe(false);
      const program = new Command();
      registerConfigCommands(program);
      await program.parseAsync(["config", "init", "--project", projectId, "--name", "Example"], {
        from: "user",
      });
      expect(loadConfig(dir).userNickname).toBe("alice");
      expect(JSON.parse(await runOrchestratorBrief({ format: "json" })).stage.number).toBe(1);
    }
    const finalConfig = loadConfig(dir).config!;
    expect(finalConfig.current_project).toBe(projectId);
    const base = join(dir, finalConfig.projects[projectId].base_path!);
    // The existing init writes the index under generated/; keep the batch output unchanged.
    expect(existsSync(join(base, "controls/project-register/generated/pjr-index.md"))).toBe(true);
    const roster = load(
      readFileSync(join(base, "030-project-management/pm-members.yaml"), "utf8"),
    ) as { members: Array<{ nickname: string }> };
    expect(roster.members[0].nickname).toBe(mode === "interactive" ? "alice" : "owner");
  },
);

it("keeps orchestrator-only dry runs free of writes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "specdojo-init-onboarding-dry-"));
  dirs.push(dir);
  process.chdir(dir);
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  await runInit(
    { dryRun: true },
    {
      prompter: {
        async question() {
          return "";
        },
        close() {},
      },
    },
  );
  expect(existsSync(join(dir, ".specdojo"))).toBe(false);
  expect(existsSync(join(dir, "package.json"))).toBe(false);
});

it("shows the modeline notice in brief, doctor and list only after a relative modeline is added", async () => {
  const dir = mkdtempSync(join(tmpdir(), "specdojo-init-modeline-"));
  dirs.push(dir);
  process.chdir(dir);
  const output: string[] = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  await runInit({ yes: true, provider: "claude" });
  const id = "yaml-modeline-schema-url-0-19";
  const base = join(dir, "docs/ja/projects/prj-0001");
  expect(existsSync(join(dir, "docs/specdojo/schemas/v1"))).toBe(false);
  // init itself writes published URL modelines.
  expect(readFileSync(join(base, "030-project-management/pm-members.yaml"), "utf8")).toContain(
    "$schema=https://docs.specdojo.org/schemas/v1/",
  );
  for (const relative of [false, true]) {
    if (relative)
      writeFileSync(
        join(base, "legacy.yaml"),
        "# yaml-language-server: $schema=../../specdojo/schemas/v1/notice.schema.yaml\nx: 1\n",
      );
    const brief = await runOrchestratorBrief({ format: "json" });
    expect(brief.includes(id)).toBe(relative);
    const checks = noticeDoctorChecks(evaluateRepositoryNotices(dir, defaultNoticeSource()));
    expect(checks.some(({ detail }) => detail.includes(id))).toBe(relative);
    output.length = 0;
    const program = new Command().exitOverride();
    registerNoticeCommands(program);
    await program.parseAsync(["notice", "list"], { from: "user" });
    expect(output.join("").includes(id)).toBe(relative);
  }
});
