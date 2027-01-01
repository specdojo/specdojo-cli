import { afterEach, describe, expect, it, vi } from "vitest";
import { Command } from "commander";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { readRegisterInput } from "../../../src/register/input.js";
import {
  readRegisterEventsFromContent,
  registerEventFilePath,
  validateRegisterEventShape,
  type RegisterEventV1,
} from "../../../src/register/events.js";
import {
  formatRegisterTriageInput,
  registerItemOriginProjects,
  registerOriginLabelFromConfig,
} from "../../../src/register/inbox.js";
import { inboxDoctorChecks } from "../../../src/doctor/doctor.js";
import { resolveRegisterOriginProject } from "../../../src/register/cross-project.js";
import {
  buildExternalRegisterAddArgs,
  rewriteExternalRegisterItemRef,
} from "../../../src/register/external-project.js";
import { parseTriageCreated } from "../../../src/register/triage-command.js";
import { buildValidator, formatErrors } from "../../helpers/schema.js";

// project 間の受信箱（PJR-H9JD）: よそから来た未仕分けの項目の判定、仕分けの記録、二重の仕分けの拒否。

const REGISTER_REL = "docs/ja/projects/prj-0001/controls/project-register";

const CONFIG = {
  version: 1,
  current_project: "prj-0001",
  projects: {
    "prj-0001": {
      base_path: "docs/ja/projects/prj-0001",
      execution_path: "execution",
      project_register_path: "controls/project-register",
      run: { register_date_timezone: "UTC" },
    },
    "prj-0002": {
      base_path: "docs/ja/projects/prj-0002",
      execution_path: "execution",
      project_register_path: "controls/project-register",
    },
  },
};

type Fixture = { root: string; registerDir: string };

async function withRepo(
  fn: (fixture: Fixture) => Promise<void>,
  config: object = CONFIG,
): Promise<void> {
  const originalCwd = process.cwd();
  const root = mkdtempSync(join(tmpdir(), "specdojo-register-inbox-"));
  try {
    mkdirSync(join(root, ".specdojo"), { recursive: true });
    writeFileSync(join(root, ".specdojo/specdojo.config.json"), JSON.stringify(config), "utf8");
    writeFileSync(
      join(root, ".specdojo/agent-members.yaml"),
      [
        "version: 1",
        "members:",
        "  - nickname: triage-agent",
        "    display_name: Triage",
        "    roles: []",
        "    type: agent",
        "    provider: claude",
        "    capabilities: []",
        "    proficiency: normal",
        "    priority: 1",
        "",
      ].join("\n"),
      "utf8",
    );
    writeFileSync(join(root, ".specdojo/exec-defaults.yaml"), "version: 1\n", "utf8");
    const registerDir = join(root, REGISTER_REL);
    mkdirSync(registerDir, { recursive: true });
    cpSync(
      join(originalCwd, "docs/ja/specdojo/templates"),
      join(root, "docs/ja/specdojo/templates"),
      { recursive: true },
    );
    process.chdir(root);
    await fn({ root, registerDir });
  } finally {
    process.chdir(originalCwd);
    rmSync(root, { recursive: true, force: true });
  }
}

async function runRegister(args: string[]): Promise<void> {
  const program = new Command();
  program.exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

function readEvents(registerDir: string, id: string): RegisterEventV1[] {
  const path = registerEventFilePath(registerDir, id);
  return readRegisterEventsFromContent(readFileSync(path, "utf8"), path);
}

function inboxView(registerDir: string): string {
  return readFileSync(join(registerDir, "generated", "pjr-inbox.md"), "utf8");
}

async function addItem(id: string, extra: string[] = []): Promise<void> {
  await runRegister([
    "add",
    "--type",
    "todo",
    "--id",
    id,
    "--topic",
    `item-${id.slice(4).toLowerCase()}`,
    "--title",
    `項目 ${id}`,
    "--owner",
    "DEV",
    "--by",
    "triage-agent",
    ...extra,
  ]);
}

function stderrText(spy: { mock: { calls: unknown[][] } }): string {
  return spy.mock.calls.map((call) => String(call[0])).join("");
}

describe("受信箱の判定", () => {
  const add = (origin?: string): RegisterEventV1 => ({
    v: 1,
    id: `reg_${"0".repeat(32)}`,
    ts: "2026-12-13T00:00:00Z",
    action: "add",
    actor: "SpecDojo",
    from_status: null,
    to_status: "open",
    reason: "item added",
    changes: [{ field: "status", from: "", to: "open" }],
    ...(origin ? { origin_project: origin } : {}),
  });

  it("add event の origin_project と、別の project の項目を指す derived_from を起票元にする", () => {
    expect(registerItemOriginProjects({}, [add("prj-0002")], "prj-0001")).toEqual(["prj-0002"]);
    expect(
      registerItemOriginProjects(
        { derivedFrom: ["prj-0003:PJR-AB12", "PJR-CD34", "track:pilot", "prj-0001:PJR-EF56"] },
        [add("prj-0002")],
        "prj-0001",
      ),
    ).toEqual(["prj-0002", "prj-0003"]);
  });

  it("受け手自身の project や記録の無い項目は、よそから来たとみなさない", () => {
    expect(registerItemOriginProjects({}, [add("prj-0001")], "prj-0001")).toEqual([]);
    expect(
      registerItemOriginProjects(
        { derivedFrom: ["PJR-AB12", "prj-0001:sf-task"] },
        [add()],
        "prj-0001",
      ),
    ).toEqual([]);
  });

  it("origin_repository があれば受け手と同じ ID の project も起票元にし、無い記録は今までどおり読む（PJR-ERGC）", () => {
    const sameId = { ...add("prj-0001"), origin_repository: "example-lessons-repo" };
    expect(registerItemOriginProjects({}, [sameId], "prj-0001")).toEqual([
      "prj-0001@example-lessons-repo",
    ]);
    // 受け手の external_projects の別名へ引ければ別名で出し、derived_from の別名と 1 つにまとめる。
    const label = (projectId: string, repository: string): string =>
      projectId === "prj-0001" && repository === "example-lessons-repo"
        ? "lessons"
        : `${projectId}@${repository}`;
    expect(
      registerItemOriginProjects(
        { derivedFrom: ["lessons:PJR-TDCD"] },
        [sameId],
        "prj-0001",
        label,
      ),
    ).toEqual(["lessons"]);
    expect(registerItemOriginProjects({}, [add("prj-0001")], "prj-0001", label)).toEqual([]);
  });

  it("受け手の external_projects から起票元の別名を引く", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-register-origin-label-"));
    try {
      const label = registerOriginLabelFromConfig(join(root, "receiver"), {
        external_projects: {
          lessons: { path: "../example-lessons-repo", project_id: "prj-0001" },
        },
      });
      expect(label("prj-0001", "example-lessons-repo")).toBe("lessons");
      expect(label("prj-0002", "example-lessons-repo")).toBe("prj-0002@example-lessons-repo");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("相手の設定の repository_name でも別名を引き、フォルダの名前の記録も引き続ける", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-register-origin-name-"));
    try {
      const writePeer = (directory: string, content: string): void => {
        mkdirSync(join(root, directory, ".specdojo"), { recursive: true });
        writeFileSync(join(root, directory, ".specdojo/specdojo.config.json"), content);
      };
      const named = (name: string): string =>
        JSON.stringify({ version: 1, repository_name: name, projects: {} });
      writePeer("folder-a", named("partner-a"));
      // ほかの相手のフォルダの名前と重なる repository_name より、フォルダの名前を優先する。
      writePeer("folder-b", named("folder-a"));
      writePeer("folder-c", named("a b"));
      writePeer("folder-d", "{");
      const label = registerOriginLabelFromConfig(join(root, "receiver"), {
        external_projects: {
          b: { path: "../folder-b", project_id: "prj-0001" },
          a: { path: "../folder-a", project_id: "prj-0001" },
          c: { path: "../folder-c", project_id: "prj-0001" },
          d: { path: "../folder-d", project_id: "prj-0001" },
        },
      });
      expect(label("prj-0001", "partner-a")).toBe("a");
      expect(label("prj-0001", "folder-a")).toBe("a");
      expect(label("prj-0001", "folder-b")).toBe("b");
      expect(label("prj-0001", "folder-c")).toBe("c");
      expect(label("prj-0001", "folder-d")).toBe("d");
      expect(label("prj-0002", "partner-a")).toBe("prj-0002@partner-a");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("origin_repository は origin_project と組でだけ許し、schema も同じに扱う", () => {
    const withRepository = { ...add("prj-0001"), origin_repository: "lessons-repo" };
    expect(validateRegisterEventShape(withRepository, "event")).toEqual([]);
    expect(
      validateRegisterEventShape({ ...add(), origin_repository: "lessons-repo" }, "event").join(
        "\n",
      ),
    ).toContain("origin_repository is allowed only with origin_project");
    expect(
      validateRegisterEventShape({ ...withRepository, origin_repository: "a b" }, "event").join(
        "\n",
      ),
    ).toContain("origin_repository must be a repository name");
    const validator = buildValidator("docs/specdojo/schemas/v1/register-events.schema.yaml");
    expect(validator([withRepository]), formatErrors(validator.errors)).toBe(true);
    expect(validator([{ ...add(), origin_repository: "lessons-repo" }])).toBe(false);
  });

  it("origin_project は add event だけに許す", () => {
    const triage = { ...add("prj-0002"), action: "triage" };
    expect(validateRegisterEventShape(triage, "event").join("\n")).toContain(
      "origin_project is allowed only on add events",
    );
    expect(validateRegisterEventShape(add("prj-0002"), "event")).toEqual([]);
  });

  it("event の schema も triage と add の origin_project を受け付け、add 以外の origin_project を拒む", () => {
    const validator = buildValidator("docs/specdojo/schemas/v1/register-events.schema.yaml");
    const triage: RegisterEventV1 = {
      ...add(),
      id: `reg_${"1".repeat(32)}`,
      action: "triage",
      from_status: "open",
      changes: [{ field: "input", from: "-", to: '["仕分け"]' }],
      previous_event_id: `reg_${"0".repeat(32)}`,
    };
    expect(validator([add("prj-0002"), triage]), formatErrors(validator.errors)).toBe(true);
    expect(validator([add(), { ...triage, origin_project: "prj-0002" }])).toBe(false);
  });

  it("仕分けの 1 行は優先度を案として書き、起票した項目を並べる", () => {
    expect(
      formatRegisterTriageInput({
        date: "2026-12-13",
        by: "triage-agent",
        currentPriority: "medium",
        priorityProposal: "high",
        note: "期限が近い",
        created: [{ id: "PJR-AB12", type: "question" }],
      }),
    ).toBe(
      "仕分け（2026-12-13、triage-agent）: 優先度の案は high（今は medium）。理由: 期限が近い。起票: PJR-AB12（question）",
    );
  });

  it("--created は question と handoff だけを受け付ける", () => {
    expect(parseTriageCreated(["PJR-AB12:question", "PJR-CD34:handoff"])).toEqual([
      { id: "PJR-AB12", type: "question" },
      { id: "PJR-CD34", type: "handoff" },
    ]);
    expect(() => parseTriageCreated(["PJR-AB12:todo"])).toThrow(/question or <PJR-ID>:handoff/u);
  });
});

describe("起票元の記録", () => {
  it("別の project への起票では、今の project を起票元として返す", async () => {
    await withRepo(
      async () => {
        expect(resolveRegisterOriginProject("prj-0001")).toBe("prj-0002");
        expect(resolveRegisterOriginProject("prj-0002")).toBeUndefined();
        expect(resolveRegisterOriginProject(undefined)).toBeUndefined();
      },
      { ...CONFIG, current_project: "prj-0002" },
    );
  });

  it("外部の project への起票は、相手が同じ ID でも起票元を返す（PJR-ERGC）", async () => {
    await withRepo(
      async () => {
        expect(resolveRegisterOriginProject("lessons")).toBe("prj-0001");
      },
      {
        ...CONFIG,
        external_projects: { lessons: { path: ".", project_id: "prj-0001" } },
      },
    );
  });

  it("相手にも同じ ID がある起票元の project への参照は、相手の別名へ書き換え、別名が無ければ止める", () => {
    const shadowed = new Map([
      ["prj-0001", "lessons"],
      ["prj-0003", undefined],
    ]);
    expect(rewriteExternalRegisterItemRef("prj-0001:PJR-AB12", "dojo", "prj-0001", shadowed)).toBe(
      "lessons:PJR-AB12",
    );
    // 呼び出し元の別名は相手の実 project ID へ、それ以外と ID だけの参照はそのまま渡す。
    expect(rewriteExternalRegisterItemRef("dojo:PJR-AB12", "dojo", "prj-0001", shadowed)).toBe(
      "prj-0001:PJR-AB12",
    );
    expect(rewriteExternalRegisterItemRef("prj-0002:PJR-AB12", "dojo", "prj-0001", shadowed)).toBe(
      "prj-0002:PJR-AB12",
    );
    expect(rewriteExternalRegisterItemRef("PJR-AB12", "dojo", "prj-0001", shadowed)).toBe(
      "PJR-AB12",
    );
    expect(() =>
      rewriteExternalRegisterItemRef("prj-0003:PJR-AB12", "dojo", "prj-0001", shadowed),
    ).toThrow(
      /Declare this repository in the target's external_projects \(project_id "prj-0003"\)/,
    );
  });

  it("外部の project への起票は --origin-project を相手に渡す", () => {
    const args = buildExternalRegisterAddArgs(
      "lp",
      { project_id: "prj-0002", path: "../lp" },
      {
        type: "todo",
        title: "t",
        description: "d",
        priority: "medium",
        status: "open",
        owner: "DEV",
        due: "_TODO_",
        completed: "-",
        conclusion: "-",
        originProject: "prj-0001",
      },
    );
    expect(
      args.slice(args.indexOf("--origin-project"), args.indexOf("--origin-project") + 2),
    ).toEqual(["--origin-project", "prj-0001"]);
  });
});

describe("doctor の受信箱の行（PJR-5425）", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  it("項目がある project だけ 1 行出し、無い・仕分け済みの project は出さない", async () => {
    await withRepo(async () => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      expect(inboxDoctorChecks(["prj-0001"])).toEqual([]);

      await addItem("PJR-AB12", ["--origin-project", "prj-0002"]);
      const checks = inboxDoctorChecks(["prj-0001"]);
      expect(checks).toHaveLength(1);
      expect(checks[0]).toMatchObject({ name: "inbox prj-0001", status: "warn" });
      expect(checks[0]?.detail).toContain("1 item(s)");
      expect(checks[0]?.hint).toContain("pjr-inbox.md");

      await runRegister(["triage", "--id", "PJR-AB12", "--note", "n", "--by", "triage-agent"]);
      expect(inboxDoctorChecks(["prj-0001"])).toEqual([]);
    });
  });
});

describe("register triage と受信箱の一覧", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  it("よそから来た項目だけを一覧に出し、仕分けを記録したら外し、二重の仕分けを拒否する", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      await addItem("PJR-AB12", ["--origin-project", "prj-0002"]);
      await addItem("PJR-CD34");
      await runRegister(["build"]);
      expect(process.exitCode).toBeUndefined();
      expect(readEvents(registerDir, "PJR-AB12")[0]?.origin_project).toBe("prj-0002");
      expect(readEvents(registerDir, "PJR-CD34")[0]?.origin_project).toBeUndefined();
      expect(inboxView(registerDir)).toContain("PJR-AB12");
      expect(inboxView(registerDir)).toContain("prj-0002");
      expect(inboxView(registerDir)).not.toContain("PJR-CD34");

      await runRegister([
        "triage",
        "--id",
        "PJR-AB12",
        "--priority-proposal",
        "high",
        "--note",
        "受け手の作業が止まっている",
        "--created",
        "PJR-EF56:question",
        "--by",
        "triage-agent",
      ]);
      expect(stderrText(stderr)).toBe("");
      const ticket = readFileSync(join(registerDir, "pjr-ab12-item-ab12.md"), "utf8");
      expect(readRegisterInput(ticket)?.at(-1)).toMatch(
        /^仕分け（\d{4}-\d{2}-\d{2}、triage-agent）: 優先度の案は high（今は medium）。理由: 受け手の作業が止まっている。起票: PJR-EF56（question）$/u,
      );
      // 優先度は案として書くだけで、priority と状態・autopilot は変えない。
      expect(ticket).toContain("priority: medium");
      expect(ticket).toContain("item_status: open");
      expect(ticket).not.toContain("autopilot");
      const events = readEvents(registerDir, "PJR-AB12");
      expect(events.map((event) => event.action)).toEqual(["add", "triage"]);
      expect(events[1]).toMatchObject({
        from_status: "open",
        to_status: "open",
        actor: "triage-agent",
      });
      expect(inboxView(registerDir)).not.toContain("PJR-AB12");

      await runRegister([
        "triage",
        "--id",
        "PJR-AB12",
        "--note",
        "もう一度",
        "--by",
        "triage-agent",
      ]);
      expect(process.exitCode).toBe(1);
      expect(stderrText(stderr)).toContain("PJR-AB12 is already triaged");
      expect(readEvents(registerDir, "PJR-AB12").map((event) => event.action)).toEqual([
        "add",
        "triage",
      ]);
    });
  });

  it("受信箱に無い項目（よそから来ていない・open でない）の仕分けを拒否する", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      await addItem("PJR-CD34");
      await addItem("PJR-GH78", ["--origin-project", "prj-0002", "--status", "in-progress"]);

      await runRegister(["triage", "--id", "PJR-CD34", "--note", "n", "--by", "triage-agent"]);
      expect(stderrText(stderr)).toContain("did not come from another project");
      await runRegister(["triage", "--id", "PJR-GH78", "--note", "n", "--by", "triage-agent"]);
      expect(stderrText(stderr)).toContain('status is "in-progress", not open');
      expect(readEvents(registerDir, "PJR-CD34").map((event) => event.action)).toEqual(["add"]);
      expect(readEvents(registerDir, "PJR-GH78").map((event) => event.action)).toEqual(["add"]);
    });
  });

  it("受け手自身の project を --origin-project に渡しても起票元として残さない", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      await addItem("PJR-CD34", ["--origin-project", "prj-0001"]);
      expect(readEvents(registerDir, "PJR-CD34")[0]?.origin_project).toBeUndefined();
    });
  });

  it("別のリポジトリの同じ ID の project からの起票は起票元を残して受信箱に載せる（PJR-ERGC）", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      await addItem("PJR-CD34", [
        "--origin-project",
        "prj-0001",
        "--origin-repository",
        "example-lessons-repo",
      ]);
      expect(stderrText(stderr)).toBe("");
      expect(readEvents(registerDir, "PJR-CD34")[0]).toMatchObject({
        origin_project: "prj-0001",
        origin_repository: "example-lessons-repo",
      });
      await runRegister(["build"]);
      expect(inboxView(registerDir)).toContain("PJR-CD34");
      expect(inboxView(registerDir)).toContain("prj-0001@example-lessons-repo");

      await addItem("PJR-EF56", ["--origin-repository", "example-lessons-repo"]);
      expect(process.exitCode).toBe(1);
      expect(stderrText(stderr)).toContain("--origin-repository requires --origin-project");
    });
  });
});
