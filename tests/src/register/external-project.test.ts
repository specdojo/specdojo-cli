import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveCrossProjectMutationTarget } from "../../../src/register/cross-project.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { load } from "../../../src/shared/yaml.js";
import {
  buildExternalRegisterAddArgs,
  delegateExternalRegisterAdd,
  supportsExternalRegister,
  type ExternalRegisterAddOptions,
} from "../../../src/register/external-project.js";
import {
  binShimName,
  platformSpawn,
  platformSpawnOptions,
} from "../../../src/shared/platform-spawn.js";

/**
 * The arguments the target specdojo receives. On Windows the specdojo.cmd shim is started as
 * `cmd.exe /d /s /c "<command line>"`, so split that line back into the quoted arguments
 * (undoing the two levels of `^` escaping and the MSVCRT escaping of `"` and trailing `\` by platformSpawn).
 */
function spawnedArguments(args: readonly string[]): string[] {
  if (args.length !== 4 || args[0] !== "/d" || args[1] !== "/s" || args[2] !== "/c") {
    return [...args];
  }
  const line = args[3].slice(1, -1).replace(/\^(.)/g, "$1").replace(/\^(.)/g, "$1");
  return [...line.matchAll(/"((?:\\.|[^"\\])*)"/g)].map((match) =>
    match[1]
      .replace(/(\\+)$/, (slashes) => slashes.slice(slashes.length / 2))
      .replace(/(\\*)\\"/g, (_all, slashes: string) => `${slashes.slice(slashes.length / 2)}"`),
  );
}

const baseOptions: ExternalRegisterAddOptions = {
  project: "customer",
  type: "todo",
  title: "外部へ起票する",
  description: "説明",
  priority: "high",
  difficulty: "hard",
  status: "open",
  owner: "DEV",
  registered: "2026-10-22T01:02:03Z",
  due: "2026-11-01",
  completed: "-",
  conclusion: "-",
  approach: "deliverable-edit",
  target: ["target-doc"],
  source: ["docs/examples/*.md"],
  from: ["customer:PJR-SRC1", "prj-other:PJR-SRC2"],
  id: "PJR-NEW1",
  topic: "external-item",
  by: "SpecDojo",
  reason: "test",
  force: true,
  dryRun: true,
  commit: true,
  message: ["docs: add external item"],
};

describe("buildExternalRegisterAddArgs", () => {
  it("builds batch arguments without individual flags and preserves message placeholders", () => {
    const args = buildExternalRegisterAddArgs(
      "customer",
      { path: "../target", project_id: "target" },
      {
        ...baseOptions,
        batch: "/tmp/items.yaml",
        message: ["Refs: {id}"],
      },
    );
    expect(args).toContain("--batch");
    expect(args).not.toContain("--type");
    expect(args).toContain("--commit");
    expect(args).toContain("Refs: {id}");
  });

  it("rejects missing required single item fields", () => {
    expect(() =>
      buildExternalRegisterAddArgs(
        "customer",
        { path: "../target", project_id: "target" },
        { ...baseOptions, type: "" },
      ),
    ).toThrow("--type and --title");
  });
  it("外部への起票でも入力を反復オプションとして渡す", () => {
    const args = buildExternalRegisterAddArgs(
      "customer",
      { path: "../target", project_id: "prj-target" },
      { ...baseOptions, input: ["前提一", "前提二"] },
    );
    expect(args.filter((arg) => arg === "--input")).toHaveLength(2);
    expect(args).toContain("前提一");
    expect(args).toContain("前提二");
  });

  it("forwards an epic's track to the target CLI", () => {
    const args = buildExternalRegisterAddArgs(
      "customer",
      { path: "../target", project_id: "prj-target" },
      {
        ...baseOptions,
        type: "epic",
        track: "business",
        domain: ["business", "data-flow"],
        startOn: "2026-11-06",
      },
    );
    const start = args.indexOf("--track");
    expect(args.slice(start, start + 2)).toEqual(["--track", "business"]);
    expect(args.filter((arg) => arg === "--domain")).toHaveLength(2);
    expect(args).toContain("data-flow");
    const planned = args.indexOf("--start-on");
    expect(args.slice(planned, planned + 2)).toEqual(["--start-on", "2026-11-06"]);
  });

  it("forwards dependency IDs and rewrites the external project alias", () => {
    const args = buildExternalRegisterAddArgs(
      "customer",
      { path: "../target", project_id: "prj-target" },
      { ...baseOptions, dependsOn: ["customer:PJR-AB12", "PJR-CD34"] },
    );
    const start = args.indexOf("--depends-on");
    expect(args.slice(start, start + 4)).toEqual([
      "--depends-on",
      "prj-target:PJR-AB12",
      "--depends-on",
      "PJR-CD34",
    ]);
  });

  it("forwards add options and rewrites the selected alias in --from", () => {
    expect(
      buildExternalRegisterAddArgs(
        "customer",
        { path: "../target", project_id: "prj-target" },
        baseOptions,
      ),
    ).toEqual([
      "register",
      "add",
      "--project",
      "prj-target",
      "--type",
      "todo",
      "--title",
      "外部へ起票する",
      "--description",
      "説明",
      "--priority",
      "high",
      "--status",
      "open",
      "--owner",
      "DEV",
      "--due",
      "2026-11-01",
      "--completed",
      "-",
      "--conclusion",
      "-",
      "--difficulty",
      "hard",
      "--registered",
      "2026-10-22T01:02:03Z",
      "--approach",
      "deliverable-edit",
      "--target",
      "target-doc",
      "--source",
      "docs/examples/*.md",
      "--from",
      "prj-target:PJR-SRC1",
      "--from",
      "prj-other:PJR-SRC2",
      "--id",
      "PJR-NEW1",
      "--topic",
      "external-item",
      "--by",
      "SpecDojo",
      "--reason",
      "test",
      "--force",
      "--dry-run",
      "--commit",
      "--message",
      "docs: add external item",
    ]);
  });

  // PJR-QTZ7: `-m` の各値が段落として相手へ渡され、カンマ連結で 1 行の件名にならない。
  it("forwards each -m value as a separate --message paragraph (PJR-QTZ7)", () => {
    const args = buildExternalRegisterAddArgs(
      "customer",
      { path: "../target", project_id: "prj-target" },
      {
        ...baseOptions,
        message: [
          "docs(register PJR-NEW1): 起票",
          "本文の段落。\n\nCo-Authored-By: Example <noreply@example.com>",
        ],
      },
    );
    const flags = args.filter((arg) => arg === "--message");
    expect(flags).toHaveLength(2);
    expect(args).toContain("--message");
    expect(args).not.toContain(",");
    expect(args[args.indexOf("--message") + 1]).toBe("docs(register PJR-NEW1): 起票");
    expect(args[args.indexOf("--message", args.indexOf("--message") + 1) + 1]).toBe(
      "本文の段落。\n\nCo-Authored-By: Example <noreply@example.com>",
    );
  });

  it("omits --message when every value is blank so the target uses its default", () => {
    const args = buildExternalRegisterAddArgs(
      "customer",
      { path: "../target", project_id: "prj-target" },
      { ...baseOptions, message: ["  ", ""] },
    );
    expect(args.filter((arg) => arg === "--message")).toHaveLength(0);
  });
});

describe("external SpecDojo version", () => {
  it("accepts W93C and newer versions only", () => {
    expect(supportsExternalRegister("0.4.1")).toBe(false);
    expect(supportsExternalRegister("0.4.2")).toBe(true);
    expect(supportsExternalRegister("specdojo 1.0.0")).toBe(true);
    expect(supportsExternalRegister("unknown")).toBe(false);
  });
});

describe("delegateExternalRegisterAdd preconditions", () => {
  const originalCwd = process.cwd();
  let fixtureRoot: string;

  afterEach(() => {
    process.chdir(originalCwd);
    if (fixtureRoot) rmSync(fixtureRoot, { recursive: true, force: true });
    fixtureRoot = "";
    process.exitCode = undefined;
  });

  function createFixture(installTargetCli = true): string {
    fixtureRoot = mkdtempSync(join(tmpdir(), "specdojo-external-register-unit-"));
    const source = join(fixtureRoot, "source");
    const target = join(fixtureRoot, "target");
    mkdirSync(join(source, ".specdojo"), { recursive: true });
    mkdirSync(join(target, "node_modules/.bin"), { recursive: true });
    if (installTargetCli) {
      writeFileSync(
        join(
          target,
          "node_modules/.bin",
          process.platform === "win32" ? "specdojo.cmd" : "specdojo",
        ),
        "test",
      );
    }
    writeFileSync(
      join(source, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: { source: {} },
        external_projects: { customer: { path: "../target", project_id: "target" } },
      }),
    );
    process.chdir(source);
    return source;
  }

  function createSelfRepository(build = true): string {
    createFixture(false);
    const target = join(fixtureRoot, "target");
    writeFileSync(join(target, "package.json"), JSON.stringify({ name: "specdojo" }));
    if (build) {
      mkdirSync(join(target, "dist"));
      writeFileSync(join(target, "dist/specdojo.js"), "test");
    }
    return target;
  }

  function successfulRun(version = "0.4.5") {
    return vi.fn(() => ({
      status: 0,
      signal: null,
      output: [null, `${version}\n`, ""],
      pid: 1,
      stdout: `${version}\n`,
      stderr: "",
    }));
  }

  it("validates and forwards every batch item with rewritten references, then removes the temporary file", () => {
    const source = createFixture();
    writeFileSync(
      join(source, "items.yaml"),
      "items:\n  - type: todo\n    title: first\n    from: [customer:PJR-AB12]\n    depends_on: [customer:PJR-CD34, other:PJR-EF56]\n    sections:\n      入力: text\n  - type: issue\n    title: second\n",
    );
    let file = "";
    let data: unknown;
    const run = vi.fn((_command: string, spawnArgs: readonly string[]) => {
      const args = spawnedArguments(spawnArgs);
      if (args.includes("--batch")) {
        file = args[args.indexOf("--batch") + 1];
        data = load(readFileSync(file, "utf8"));
        expect(args).toContain("Refs: {id}");
      }
      return {
        status: 0,
        signal: null,
        output: [null, "0.12.0", ""],
        pid: 1,
        stdout: "0.12.0",
        stderr: "",
      };
    });
    expect(
      delegateExternalRegisterAdd(
        { ...baseOptions, batch: "items.yaml", message: ["Refs: {id}"] },
        run,
      ),
    ).toBe(true);
    expect(data).toEqual({
      items: [
        {
          type: "todo",
          title: "first",
          from: ["target:PJR-AB12"],
          depends_on: ["target:PJR-CD34", "other:PJR-EF56"],
          sections: { 入力: "text" },
        },
        { type: "issue", title: "second" },
      ],
    });
    expect(existsSync(file)).toBe(false);
  });

  it("rejects an invalid batch before launching the target and rejects old target versions", () => {
    const source = createFixture();
    writeFileSync(join(source, "items.yaml"), "items:\n  - title: missing type\n");
    const run = successfulRun("0.11.0");
    expect(() => delegateExternalRegisterAdd({ ...baseOptions, batch: "items.yaml" }, run)).toThrow(
      "required property 'type'",
    );
    expect(run).not.toHaveBeenCalled();
    writeFileSync(join(source, "items.yaml"), "items:\n  - type: todo\n    title: valid\n");
    expect(() => delegateExternalRegisterAdd({ ...baseOptions, batch: "items.yaml" }, run)).toThrow(
      "0.12.0 or newer",
    );
    expect(run).toHaveBeenCalledTimes(1);
  });

  describe("--section (PJR-EN3C)", () => {
    const lastArgs = (run: ReturnType<typeof successfulRun>): string[] =>
      spawnedArguments((run.mock.calls.at(-1) as unknown as [string, string[]])[1]);

    it("forwards the pairs in order with absolute paths and leaves the other arguments unchanged", () => {
      const source = createFixture();
      writeFileSync(join(source, "criteria.md"), "- done\n");
      writeFileSync(join(source, "work.md"), "### Notes\n\ntext\n");
      const options = {
        ...baseOptions,
        dependsOn: ["customer:PJR-AB12"],
        message: ["Refs: {id}"],
      };
      const plainRun = successfulRun("0.10.0");
      expect(delegateExternalRegisterAdd(options, plainRun)).toBe(true);
      const run = successfulRun("0.10.0");
      expect(
        delegateExternalRegisterAdd(
          {
            ...options,
            section: ["完了条件", "作業内容"],
            sectionFile: ["criteria.md", join(source, "work.md")],
          },
          run,
        ),
      ).toBe(true);

      const args = lastArgs(run);
      const start = args.indexOf("--section");
      // process.cwd() may be the real path of a symlinked temporary directory.
      expect(args.slice(start, start + 8)).toEqual([
        "--section",
        "完了条件",
        "--section-file",
        join(process.cwd(), "criteria.md"),
        "--section",
        "作業内容",
        "--section-file",
        join(source, "work.md"),
      ]);
      expect([...args.slice(0, start), ...args.slice(start + 8)]).toEqual(lastArgs(plainRun));
      expect(args).toContain("target:PJR-AB12");
      expect(args).toContain("Refs: {id}");
    });

    it.each([
      {
        label: "unpaired options",
        section: ["完了条件", "作業内容"],
        sectionFile: ["criteria.md"],
        message: "specified together in pairs",
      },
      {
        label: "an unreadable file",
        section: ["完了条件"],
        sectionFile: ["missing.md"],
        message: "Cannot read section file: missing.md",
      },
      {
        label: "a file with a section heading",
        section: ["完了条件"],
        sectionFile: ["heading.md"],
        message: "must not contain",
      },
    ])("rejects $label before launching the target", ({ section, sectionFile, message }) => {
      const source = createFixture();
      writeFileSync(join(source, "criteria.md"), "- done\n");
      writeFileSync(join(source, "heading.md"), "## Other\n");
      const run = successfulRun("0.10.0");
      expect(() =>
        delegateExternalRegisterAdd({ ...baseOptions, section, sectionFile }, run),
      ).toThrow(message);
      expect(run).not.toHaveBeenCalled();
    });

    it("stops after version inspection when the target is older than 0.10.0", () => {
      const source = createFixture();
      writeFileSync(join(source, "criteria.md"), "- done\n");
      const run = successfulRun("0.9.2");
      expect(() =>
        delegateExternalRegisterAdd(
          { ...baseOptions, section: ["完了条件"], sectionFile: ["criteria.md"] },
          run,
        ),
      ).toThrow("0.10.0 or newer is required for --section");
      expect(run).toHaveBeenCalledTimes(1);
    });

    it("propagates the target's failure when its template has no such section", () => {
      const source = createFixture();
      writeFileSync(join(source, "criteria.md"), "- done\n");
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      const reply = (status: number, stdout: string, stderrText: string) => ({
        status,
        signal: null,
        output: [null, stdout, stderrText],
        pid: 1,
        stdout,
        stderr: stderrText,
      });
      const run = vi
        .fn()
        .mockReturnValueOnce(reply(0, "0.10.0\n", ""))
        .mockReturnValueOnce(
          reply(1, "", 'Section "無い章" not found in ticket\n'),
        ) as unknown as Parameters<typeof delegateExternalRegisterAdd>[1];
      expect(
        delegateExternalRegisterAdd(
          { ...baseOptions, section: ["無い章"], sectionFile: ["criteria.md"] },
          run,
        ),
      ).toBe(true);
      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.flat().join("")).toContain('Section "無い章" not found');
      stderr.mockRestore();
    });
  });

  describe("no option is dropped silently (PJR-9212)", () => {
    const lastArgs = (run: ReturnType<typeof successfulRun>): string[] =>
      spawnedArguments((run.mock.calls.at(-1) as unknown as [string, string[]])[1]);

    /** Options the real `register add` parses from the command line, without running its action. */
    function parseAdd(args: readonly string[]): {
      flags: string[];
      opts: ExternalRegisterAddOptions;
    } {
      const program = new Command();
      program.exitOverride();
      registerRegisterCommands(program);
      const add = program.commands
        .find((command) => command.name() === "register")!
        .commands.find((command) => command.name() === "add")!;
      add.action(() => {});
      program.parse(["register", "add", ...args], { from: "user" });
      return {
        flags: add.options.map((option) => option.long!),
        opts: add.opts<ExternalRegisterAddOptions>(),
      };
    }

    // `register add` の全ての指定と、相手の CLI が受け取る引数。指定を足したら、外部の project への
    // 起票での扱い（渡す・エラーにする）を決めてここに足す。
    const forwarded: Record<string, { given: string[]; received?: string[] }> = {
      "--project": { given: [], received: ["--project", "target"] },
      "--batch": { given: ["--batch", "items.yaml"], received: ["--batch"] },
      "--type": { given: ["--type", "issue"] },
      "--track": { given: ["--track", "business"] },
      "--domain": { given: ["--domain", "one", "--domain", "two"] },
      "--title": { given: ["--title", "別の題"] },
      "--input": { given: ["--input", "前提一", "--input", "前提二"] },
      "--description": { given: ["--description", "説明"] },
      "--priority": { given: ["--priority", "high"] },
      "--difficulty": { given: ["--difficulty", "hard"] },
      "--status": { given: ["--status", "waiting"] },
      "--owner": { given: ["--owner", "DEV"] },
      "--registered": { given: ["--registered", "2026-10-22T01:02:03Z"] },
      "--due": { given: ["--due", "2026-11-01"] },
      "--start-on": { given: ["--start-on", "2026-11-06"] },
      "--completed": { given: ["--completed", "2026-10-23T01:02:03Z"] },
      "--conclusion": { given: ["--conclusion", "結論"] },
      "--target-path": { given: ["--target-path", "docs/new.md"] },
      "--target-rulebook": { given: ["--target-rulebook", "specdojo:bps-rulebook"] },
      "--approach": { given: ["--approach", "freeform"] },
      "--target": { given: ["--target", "doc-a", "--target", "doc-b"] },
      "--source": { given: ["--source", "docs/examples/*.md"] },
      "--from": {
        given: ["--from", "customer:PJR-AB12"],
        received: ["--from", "target:PJR-AB12"],
      },
      "--depends-on": {
        given: ["--depends-on", "customer:PJR-AB12"],
        received: ["--depends-on", "target:PJR-AB12"],
      },
      "--commit-type": { given: ["--commit-type", "fix"] },
      "--commit-scope": { given: ["--commit-scope", "register"] },
      "--read-only": { given: ["--read-only"] },
      "--id": { given: ["--id", "PJR-AB12"] },
      "--topic": { given: ["--topic", "external-item"] },
      "--section": {
        given: ["--section", "完了条件", "--section-file", "criteria.md"],
        received: ["--section", "完了条件", "--section-file"],
      },
      "--section-file": {
        given: ["--section", "完了条件", "--section-file", "criteria.md"],
        received: ["--section", "完了条件", "--section-file"],
      },
      "--by": { given: ["--by", "indie"] },
      "--reason": { given: ["--reason", "理由"] },
      "--allow-owner-mismatch": { given: ["--allow-owner-mismatch"] },
      "--origin-project": { given: ["--origin-project", "source"] },
      "--origin-repository": {
        given: ["--origin-project", "source", "--origin-repository", "elsewhere"],
      },
      "--force": { given: ["--force"] },
      "--dry-run": { given: ["--dry-run"] },
      "--commit": { given: [], received: ["--commit"] },
      "--message": { given: ["--message", "件名", "--message", "本文"] },
    };

    it("decides how every register add option is handled", () => {
      expect(Object.keys(forwarded).sort()).toEqual(parseAdd([]).flags.sort());
    });

    it.each(Object.entries(forwarded))("forwards %s", (_flag, { given, received }) => {
      const source = createFixture();
      writeFileSync(join(source, "criteria.md"), "- done\n");
      writeFileSync(join(source, "items.yaml"), "items:\n  - type: todo\n    title: first\n");
      // The reply stands for both the version and the help that lists the probed options.
      const run = successfulRun("0.23.0 --origin-repository --allow-owner-mismatch");
      const base = ["--project", "customer", "--type", "todo", "--title", "題", "--commit"];

      expect(delegateExternalRegisterAdd(parseAdd([...base, ...given]).opts, run)).toBe(true);
      expect(lastArgs(run).join("\n")).toContain((received ?? given).join("\n"));
    });

    it.each([
      ["--target-path", { targetPath: "docs/new.md" }, "0.4.6", "0.4.7"],
      ["--target-rulebook", { targetRulebook: "none" }, "0.4.6", "0.4.7"],
      ["--commit-type", { commitType: "fix" }, "0.5.0", "0.6.0"],
      ["--commit-scope", { commitScope: "register" }, "0.5.0", "0.6.0"],
      ["--read-only", { readOnly: true }, "0.22.1", "0.23.0"],
    ])("requires a target version that knows %s", (flag, options, old, minimum) => {
      createFixture();
      const oldRun = successfulRun(old);
      expect(() => delegateExternalRegisterAdd({ ...baseOptions, ...options }, oldRun)).toThrow(
        `External project customer uses SpecDojo ${old}; ${minimum} or newer is required for ${flag}.`,
      );
      expect(oldRun).toHaveBeenCalledTimes(1);

      const currentRun = successfulRun(minimum);
      expect(delegateExternalRegisterAdd({ ...baseOptions, ...options }, currentRun)).toBe(true);
      expect(lastArgs(currentRun)).toContain(flag);
    });

    it("lists every unsupported option at once", () => {
      createFixture();
      expect(() =>
        delegateExternalRegisterAdd(
          { ...baseOptions, targetPath: "docs/new.md", commitType: "fix" },
          successfulRun("0.4.6"),
        ),
      ).toThrow(
        "0.4.7 or newer is required for --target-path; 0.6.0 or newer is required for --commit-type.",
      );
    });

    it("rejects --origin-repository without an origin project before launching the target", () => {
      createFixture();
      const run = successfulRun("0.21.0");
      expect(() =>
        delegateExternalRegisterAdd({ ...baseOptions, originRepository: "elsewhere" }, run),
      ).toThrow("--origin-repository requires --origin-project");
      expect(run).not.toHaveBeenCalled();
    });

    it("keeps an explicit --origin-repository when the alias points at the same repository", () => {
      const source = createFixture();
      writeFileSync(
        join(source, ".specdojo/specdojo.config.json"),
        JSON.stringify({
          version: 1,
          projects: { source: {} },
          external_projects: { customer: { path: ".", project_id: "source" } },
        }),
      );
      mkdirSync(join(source, "node_modules/.bin"), { recursive: true });
      writeFileSync(join(source, "node_modules/.bin", binShimName("specdojo")), "test");
      const options = { ...baseOptions, originProject: "source" };
      const run = successfulRun("0.21.0 --origin-repository");

      expect(delegateExternalRegisterAdd(options, run)).toBe(true);
      expect(lastArgs(run)).not.toContain("--origin-project");
      expect(delegateExternalRegisterAdd({ ...options, originRepository: "elsewhere" }, run)).toBe(
        true,
      );
      expect(lastArgs(run).join("\n")).toContain(
        ["--origin-project", "source", "--origin-repository", "elsewhere"].join("\n"),
      );
    });
  });

  describe("the name recorded as the origin repository", () => {
    function add(
      settings: object,
      options: Partial<ExternalRegisterAddOptions> = {},
      version = "0.23.0 --origin-repository",
    ): { args: string[]; stderr: string } {
      const source = createFixture();
      const configPath = join(source, ".specdojo/specdojo.config.json");
      const config = JSON.parse(readFileSync(configPath, "utf8")) as object;
      writeFileSync(configPath, JSON.stringify({ ...config, ...settings }));
      const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      const run = successfulRun(version);
      try {
        delegateExternalRegisterAdd({ ...baseOptions, originProject: "origin", ...options }, run);
        return {
          args: spawnedArguments((run.mock.calls.at(-1) as unknown as [string, string[]])[1]),
          stderr: write.mock.calls.flat().join(""),
        };
      } finally {
        write.mockRestore();
      }
    }
    const recorded = (args: string[]): string | undefined =>
      args.includes("--origin-repository")
        ? args[args.indexOf("--origin-repository") + 1]
        : undefined;

    it.each([true, false])("uses repository_name and shows only it (dryRun: %s)", (dryRun) => {
      const { args, stderr } = add({ repository_name: "partner-a" }, { dryRun });
      expect(recorded(args)).toBe("partner-a");
      // The directory of the filing repository is named "source".
      expect(args).not.toContain("source");
      expect(stderr).toBe("起票元のリポジトリの名前として partner-a を記録します。\n");
    });

    it("falls back to the directory name and tells how to change it", () => {
      const { args, stderr } = add({});
      expect(recorded(args)).toBe("source");
      expect(stderr).toContain("source（フォルダの名前）");
      expect(stderr).toContain("repository_name");
      expect(stderr.trimEnd().split("\n")).toHaveLength(1);
    });

    it("prefers an explicit --origin-repository", () => {
      const { args, stderr } = add(
        { repository_name: "partner-a" },
        { originRepository: "elsewhere" },
      );
      expect(recorded(args)).toBe("elsewhere");
      expect(stderr).toBe("起票元のリポジトリの名前として elsewhere を記録します。\n");
    });

    it("follows output_locale", () => {
      expect(add({ output_locale: "en", repository_name: "partner-a" }).stderr).toBe(
        "Recording partner-a as the name of the origin repository.\n",
      );
    });

    it("does not announce a name that the target cannot record", () => {
      const { args, stderr } = add({ repository_name: "partner-a" }, {}, "0.17.0");
      expect(recorded(args)).toBeUndefined();
      expect(stderr).not.toContain("partner-a");
    });
  });

  it("passes --allow-owner-mismatch only to a target that knows it (PJR-S3ZM)", () => {
    createFixture();
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const options = { ...baseOptions, allowOwnerMismatch: true };
    const lastArgs = (run: ReturnType<typeof successfulRun>): string[] =>
      spawnedArguments((run.mock.calls.at(-1) as unknown as [string, string[]])[1]);

    const oldRun = successfulRun("0.19.0");
    expect(delegateExternalRegisterAdd(options, oldRun)).toBe(true);
    expect(lastArgs(oldRun)).not.toContain("--allow-owner-mismatch");
    expect(stderr.mock.calls.flat().join("")).toContain("does not know --allow-owner-mismatch");

    stderr.mockClear();
    const newRun = successfulRun("0.20.0 --allow-owner-mismatch");
    expect(delegateExternalRegisterAdd(options, newRun)).toBe(true);
    expect(lastArgs(newRun)).toContain("--allow-owner-mismatch");
    expect(stderr).not.toHaveBeenCalled();
    stderr.mockRestore();
  });

  it("rejects a missing external repository with alias, project id and both paths before spawning", () => {
    createFixture();
    const target = join(fixtureRoot, "target");
    rmSync(target, { recursive: true });
    const run = successfulRun();

    expect(() => delegateExternalRegisterAdd(baseOptions, run)).toThrow(
      `external_projects.customer.path "../target" does not exist ` +
        `(project_id "target", resolved to ${target})`,
    );
    expect(run).not.toHaveBeenCalled();
    expect(() =>
      resolveCrossProjectMutationTarget("update", { project: "customer", commit: true }),
    ).toThrow(
      `external_projects.customer.path "../target" does not exist ` +
        `(project_id "target", resolved to ${target})`,
    );
  });

  it("keeps local register add available when an unrelated external repository is missing", () => {
    createFixture();
    rmSync(join(fixtureRoot, "target"), { recursive: true });
    const run = successfulRun();

    expect(delegateExternalRegisterAdd({ ...baseOptions, project: "source" }, run)).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it("requires a sync-capable target CLI when the external project enables sync", () => {
    const source = createFixture();
    const target = join(source, "../target");
    mkdirSync(join(target, ".specdojo"), { recursive: true });
    writeFileSync(
      join(target, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: { target: { sync: { enabled: true } } },
      }),
    );
    const oldRun = successfulRun("0.9.2");
    expect(() => delegateExternalRegisterAdd(baseOptions, oldRun)).toThrow("0.10.0 or newer");
    expect(oldRun).toHaveBeenCalledTimes(1);
    const currentRun = successfulRun("0.10.0");
    expect(delegateExternalRegisterAdd(baseOptions, currentRun)).toBe(true);
    expect(currentRun).toHaveBeenCalledTimes(2);
  });

  it("stops with the migration guidance when the external project still sets register_sync", () => {
    const source = createFixture();
    const target = join(source, "../target");
    mkdirSync(join(target, ".specdojo"), { recursive: true });
    writeFileSync(
      join(target, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: { target: { register_sync: { enabled: true } } },
      }),
    );
    const run = successfulRun("0.10.0");
    expect(() => delegateExternalRegisterAdd(baseOptions, run)).toThrow(
      "projects.target.register_sync was removed in specdojo 0.19.0",
    );
  });

  it("uses Node and the self repository's dist entrypoint for version inspection and add", () => {
    const target = createSelfRepository();
    const run = successfulRun();

    expect(delegateExternalRegisterAdd(baseOptions, run)).toBe(true);
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls).toEqual([
      [
        process.execPath,
        [join(target, "dist/specdojo.js"), "--version"],
        { cwd: target, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      ],
      [
        process.execPath,
        [
          join(target, "dist/specdojo.js"),
          ...buildExternalRegisterAddArgs(
            "customer",
            { path: "../target", project_id: "target" },
            baseOptions,
          ),
        ],
        { cwd: target, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      ],
    ]);
  });

  it("prefers an installed CLI over the self repository fallback", () => {
    const source = createFixture();
    const target = join(fixtureRoot, "target");
    // No dist entrypoint: the fallback would fail if selected.
    writeFileSync(join(target, "package.json"), JSON.stringify({ name: "specdojo" }));
    const run = successfulRun();

    expect(delegateExternalRegisterAdd(baseOptions, run)).toBe(true);
    // On Windows the specdojo.cmd shim is started through cmd.exe.
    const invocation = platformSpawn(join(target, "node_modules/.bin", binShimName("specdojo")), [
      "--version",
    ]);
    expect(run.mock.calls[0]).toEqual([
      invocation.command,
      invocation.args,
      {
        cwd: join(source, "../target"),
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        ...platformSpawnOptions(invocation),
      },
    ]);
  });

  it("asks to build an unbuilt self repository before invoking any CLI", () => {
    createSelfRepository(false);
    const run = successfulRun();

    expect(() => delegateExternalRegisterAdd(baseOptions, run)).toThrow("Run npm run build");
    expect(run).not.toHaveBeenCalled();
  });

  it.each(["0.4.1", "unknown"])("still rejects self repository version %s", (version) => {
    createSelfRepository();
    const run = successfulRun(version);

    expect(() => delegateExternalRegisterAdd(baseOptions, run)).toThrow("0.4.2 or newer");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("still requires 0.4.5 for --source when using the self repository", () => {
    createSelfRepository();
    const run = successfulRun("0.4.4");

    expect(() => delegateExternalRegisterAdd(baseOptions, run)).toThrow(
      "0.4.5 or newer is required for --source",
    );
    expect(run).toHaveBeenCalledTimes(1);
  });

  it.each([{}, { name: "another-package" }, null])(
    "does not run dist from an unrelated repository with package metadata %j",
    (pkg) => {
      const target = createSelfRepository();
      writeFileSync(join(target, "package.json"), JSON.stringify(pkg));
      const run = successfulRun();

      expect(() => delegateExternalRegisterAdd(baseOptions, run)).toThrow(
        "does not have SpecDojo installed",
      );
      expect(run).not.toHaveBeenCalled();
    },
  );

  it("stops before invoking the target CLI when --commit is absent", () => {
    createFixture();
    const run = vi.fn() as unknown as Parameters<typeof delegateExternalRegisterAdd>[1];

    expect(() => delegateExternalRegisterAdd({ ...baseOptions, commit: false }, run)).toThrow(
      "requires --commit",
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("stops after version inspection when the target CLI is older than 0.4.2", () => {
    createFixture();
    const run = vi.fn(() => ({
      status: 0,
      signal: null,
      output: [null, "0.4.1\n", ""],
      pid: 1,
      stdout: "0.4.1\n",
      stderr: "",
    })) as unknown as Parameters<typeof delegateExternalRegisterAdd>[1];

    expect(() => delegateExternalRegisterAdd(baseOptions, run)).toThrow(
      "0.4.2 or newer is required",
    );
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("stops after version inspection when --source is sent to a target older than 0.4.5", () => {
    createFixture();
    const run = vi.fn(() => ({
      status: 0,
      signal: null,
      output: [null, "0.4.4\n", ""],
      pid: 1,
      stdout: "0.4.4\n",
      stderr: "",
    })) as unknown as Parameters<typeof delegateExternalRegisterAdd>[1];

    expect(() => delegateExternalRegisterAdd(baseOptions, run)).toThrow(
      "0.4.5 or newer is required for --source",
    );
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("inherits target output and propagates a failed target exit code", () => {
    createFixture();
    const runMock = vi
      .fn()
      .mockReturnValueOnce({
        status: 0,
        signal: null,
        output: [null, "0.4.5\n", ""],
        pid: 1,
        stdout: "0.4.5\n",
        stderr: "",
      })
      .mockReturnValueOnce({
        status: 23,
        signal: null,
        output: [null, null, null],
        pid: 2,
        stdout: null,
        stderr: null,
      });
    const run = runMock as unknown as Parameters<typeof delegateExternalRegisterAdd>[1];

    expect(delegateExternalRegisterAdd(baseOptions, run)).toBe(true);
    expect(process.exitCode).toBe(23);
    expect(runMock).toHaveBeenCalledTimes(2);
    expect(runMock.mock.calls[1]?.[2]).toMatchObject({
      stdio: ["ignore", "pipe", "pipe"],
    });
  });
});
