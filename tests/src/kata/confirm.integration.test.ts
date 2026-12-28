import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProgram } from "../../../src/commands/cli-program.js";
import { buildDashboardMarkdown, resolveDashboardPaths } from "../../../src/dashboard/dashboard.js";
import { discoverGradeTargets } from "../../../src/grade/target-discovery.js";
import { ejectKata } from "../../../src/kata/command.js";
import type { KataConfirmRecord } from "../../../src/kata/confirm.js";
import type * as RegisterCore from "../../../src/register/core.js";
import { AGENT_ROLE_ENV } from "../../../src/shared/agent-role.js";
import { gitOutput } from "../../../src/shared/git.js";
import { gradeContentHash } from "../../../src/shared/grade-result.js";
import {
  EXECUTION,
  FIXTURE_KATA,
  gradeResultYaml,
  kataMarkdown,
  writeFixtureFile,
  writeKataConfirmFixture,
} from "../../helpers/kata-confirm-fixture.js";

// `kata confirm` は、型がプロダクトのリポジトリにある構成の使い捨ての Git リポジトリで、CLI の入口から動かす。

/** 型のファイルを書く直前に呼ぶ。途中で落ちたときの状態を見るために使う。 */
const writing = vi.hoisted(() => ({ before: undefined as ((path: string) => void) | undefined }));
vi.mock("../../../src/register/core.js", async (original) => {
  const actual = await original<typeof RegisterCore>();
  return {
    ...actual,
    atomicWriteFile: (path: string, content: string | Buffer) => {
      writing.before?.(path);
      return actual.atomicWriteFile(path, content);
    },
  };
});

const originalCwd = process.cwd();
const APPROVAL = ["--by", "alice", "--ref", "PJR-AB12"];
const KATA = "docs/ja/specdojo";
let parent: string;
let project: string;
let core: string;

function changedFiles(root: string): string[] {
  return gitOutput(root, ["status", "--short", "--untracked-files=all"])
    .split("\n")
    .filter(Boolean)
    .map((line) => line.slice(3))
    .sort();
}

function readCore(path: string): string {
  return readFileSync(join(core, path), "utf8");
}

async function confirm(
  ...args: string[]
): Promise<{ output: string; errors: string; exitCode: number }> {
  let output = "";
  let errors = "";
  const capture = (chunk: string | Uint8Array): boolean => {
    output += String(chunk);
    return true;
  };
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation(capture);
  const stderr = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    errors += String(chunk);
    return capture(chunk);
  });
  const exit = vi.spyOn(process, "exit").mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
  process.exitCode = undefined;
  try {
    await createProgram().parseAsync(["kata", "confirm", ...args], { from: "user" });
    return { output, errors, exitCode: Number(process.exitCode ?? 0) };
  } catch (error) {
    const code = /^exit (\d+)$/.exec(error instanceof Error ? error.message : "")?.[1];
    if (code === undefined) throw error;
    return { output, errors, exitCode: Number(code) };
  } finally {
    process.exitCode = undefined;
    for (const spy of [stdout, stderr, exit]) spy.mockRestore();
  }
}

function setConfig(values: Record<string, unknown>): void {
  const path = ".specdojo/specdojo.config.json";
  const config = JSON.parse(readFileSync(join(project, path), "utf8")) as object;
  writeFixtureFile(project, path, JSON.stringify({ ...config, ...values }));
}

function records(): KataConfirmRecord[] {
  const directory = join(project, EXECUTION, "kata/confirmations");
  return readdirSync(directory).map(
    (name) => JSON.parse(readFileSync(join(directory, name), "utf8")) as KataConfirmRecord,
  );
}

beforeEach(() => {
  parent = realpathSync(mkdtempSync(join(tmpdir(), "kata-confirm-")));
  ({ project, core } = writeKataConfirmFixture(parent));
  for (const root of [project, core]) {
    gitOutput(root, ["init"]);
    gitOutput(root, ["add", "-A"]);
    gitOutput(root, ["commit", "-m", "initial"]);
  }
  process.chdir(project);
});

afterEach(() => {
  writing.before = undefined;
  process.chdir(originalCwd);
  vi.unstubAllEnvs();
  rmSync(parent, { recursive: true, force: true });
});

describe("kata confirm", () => {
  it("reuses grades and preserves the grade summary after a human confirms the kata", async () => {
    const paths = Object.keys(FIXTURE_KATA)
      .filter((path) => path.includes("widget"))
      .map((path) => `core:${KATA}/${path}`);
    for (const path of paths) {
      const id = /id: (specdojo:[a-z-]+)/.exec(readCore(path.slice("core:".length)))![1]!;
      writeFixtureFile(
        project,
        `${EXECUTION}/grade/results/core/${id.replace(":", ".")}.yaml`,
        gradeResultYaml(id, readCore(path.slice("core:".length))).replace(
          "path: ignored.md",
          `path: ${path}`,
        ),
      );
    }
    const selection = (filters = {}) =>
      discoverGradeTargets({ target: "kata", project: "test", paths, ...filters }, project);
    const summary = () =>
      buildDashboardMarkdown(resolveDashboardPaths({ project: "test" }))
        .split(/^## /m)
        .find((part) => part.startsWith("6. "));
    const before = selection();
    const beforeSummary = summary();
    expect(beforeSummary).toContain("pass=5");
    expect(selection({ changedOnly: true })).toEqual([]);
    const stored = new Map(
      paths.map((path) => {
        const id = /id: (specdojo:[a-z-]+)/.exec(readCore(path.slice("core:".length)))![1]!;
        const file = `${EXECUTION}/grade/results/core/${id.replace(":", ".")}.yaml`;
        return [file, readFileSync(join(project, file), "utf8")];
      }),
    );

    expect((await confirm("widget", ...APPROVAL)).exitCode).toBe(0);

    expect(selection()).toEqual(before);
    expect(selection({ changedOnly: true })).toEqual([]);
    expect(selection({ unreviewed: true })).toEqual([]);
    expect(summary()).toEqual(beforeSummary);
    for (const [file, content] of stored)
      expect(readFileSync(join(project, file), "utf8")).toBe(content);
  });

  it("promotes the draft documents of a declared repository and records who, when, why and what", async () => {
    const { output, exitCode } = await confirm("widget", ...APPROVAL);

    expect(output).toContain("Confirmed 4 file(s) by alice (test:PJR-AB12).");
    expect(exitCode).toBe(0);
    expect(output).toContain(`SKIP\twidget\tcore:${KATA}/samples/widget-extra-sample.md`);
    const confirmed = [
      "rulebooks/widget-rulebook.md",
      "recipes/widget-recipe.md",
      "samples/widget-sample.yaml",
      "templates/widget-template.md",
    ];
    // 自分の status だけが変わり、雛形が作る文書や項目の status はそのまま残る。
    for (const path of confirmed) {
      expect(readCore(`${KATA}/${path}`)).toBe(
        FIXTURE_KATA[path]!.replace("status: draft", "status: ready"),
      );
    }

    const [record, ...others] = records();
    expect(others).toEqual([]);
    expect(record).toMatchObject({
      version: 1,
      project: "test",
      confirmed_by: "alice",
      ref: "test:PJR-AB12",
      kata: ["widget"],
      warnings: [],
    });
    expect(record!.confirmed_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(record!.files.map((file) => file.path)).toEqual(
      confirmed.map((path) => `core:${KATA}/${path}`),
    );
    expect(record!.files[0]).toEqual({
      kata: "widget",
      kind: "rulebook",
      id: "specdojo:widget-rulebook",
      path: `core:${KATA}/rulebooks/widget-rulebook.md`,
      previous_content_hash: gradeContentHash(FIXTURE_KATA["rulebooks/widget-rulebook.md"]!),
      content_hash: gradeContentHash(readCore(`${KATA}/rulebooks/widget-rulebook.md`)),
    });
    expect(changedFiles(project)).toEqual([`${EXECUTION}/kata/confirmations/${record!.id}.json`]);

    const again = await confirm("widget", ...APPROVAL);
    expect(again).toMatchObject({ exitCode: 0 });
    expect(again.output).toContain("Nothing to confirm.");
    expect(records()).toHaveLength(1);
  });

  it("leaves the status of translations and moves only the hash of the up-to-date ones", async () => {
    const before = readCore("docs/en/specdojo/recipes/widget-recipe.md");
    expect((await confirm("widget", ...APPROVAL)).exitCode).toBe(0);

    const rulebook = readCore("docs/en/specdojo/rulebooks/widget-rulebook.md");
    expect(rulebook).toContain("status: draft");
    expect(rulebook).toContain(
      `source_hash: ${gradeContentHash(readCore(`${KATA}/rulebooks/widget-rulebook.md`))}`,
    );
    expect(readCore("docs/en/specdojo/samples/widget-sample.yaml")).toBe(
      FIXTURE_KATA["samples/widget-sample.yaml"],
    );
    expect(readCore("docs/en/translated-from.yaml")).toContain(
      `source_hash: ${gradeContentHash(readCore(`${KATA}/samples/widget-sample.yaml`))}`,
    );
    expect(readCore("docs/en/specdojo/recipes/widget-recipe.md")).toBe(before);
  });

  it("writes nothing when one of the kata has a reason to stop, and lists every reason", async () => {
    const names = ["widget", "marked", "old", "missing", "hidden", "misnamed", "nothing"];
    const { output, exitCode } = await confirm(...names, ...APPROVAL);

    expect(exitCode).toBe(1);
    const stops = output.split("\n").filter((line) => line.startsWith("STOP\t"));
    expect(stops).toEqual([
      expect.stringMatching(
        /^STOP\tmissing\t.*declares recipe specdojo:missing-recipe, but no such/,
      ),
      expect.stringMatching(
        /^STOP\thidden\t.*hidden-recipe\.md\texists, but .*recipe: not-needed$/,
      ),
      expect.stringMatching(/^STOP\tnothing\t-\tno rulebook with this name/),
      expect.stringMatching(
        /^STOP\tmarked\t.*marked-rulebook\.md\t.*\(line 12: _TODO_:, line 14: _UNDECIDED_:\)$/,
      ),
      // 型そのものの未決は rulebook だけで見る。sample の _UNDECIDED_ と template の _TODO_ は止めない。
      expect.stringMatching(/^STOP\tmarked\t.*marked-sample\.md\t.*\(line 10: _CONTEXT_:\)$/),
      expect.stringMatching(/^STOP\tmarked\t.*marked-template\.yaml\t.*\(line 4: _CONTEXT_:\)$/),
      expect.stringMatching(/^STOP\told\t.*status is deprecated/),
      expect.stringMatching(/^STOP\tmisnamed\t.*its own id is specdojo:another-recipe$/),
    ]);
    expect(output).toContain(`HELD\twidget\tcore:${KATA}/rulebooks/widget-rulebook.md`);
    expect(output).toContain("Nothing was confirmed: 8 reason(s) to stop.");
    expect([...changedFiles(project), ...changedFiles(core)]).toEqual([]);
  });

  it("lists the files with --dry-run and writes nothing", async () => {
    const { output, exitCode } = await confirm("widget", ...APPROVAL, "--dry-run");

    expect(exitCode).toBe(0);
    expect(output).toContain(
      `DRY-RUN\twidget\tcore:${KATA}/templates/widget-template.md\tdraft -> ready`,
    );
    expect(output).toContain("Would confirm 4 file(s) by alice (test:PJR-AB12).");
    expect([...changedFiles(project), ...changedFiles(core)]).toEqual([]);
  });

  it("warns about the grade and an undecided declaration without stopping", async () => {
    const { output, exitCode } = await confirm("graded", ...APPROVAL);

    expect(exitCode).toBe(0);
    expect(output).toContain("the last grade is needs-work (score 70, 2026-12-01T00:00:00.000Z)");
    expect(output).toContain("changed after the last grade");
    expect(output).toContain("recipe is undecided");
    expect(records()[0]!.warnings).toHaveLength(3);
  });

  it.each([
    ["an agent in the roster", ["--by", "robot", "--ref", "PJR-AB12"], "not a human"],
    ["the orchestrator", ["--by", "specdojo-orchestrator", "--ref", "PJR-AB12"], "not a human"],
    ["an unknown person", ["--by", "bob", "--ref", "PJR-AB12"], "not a human"],
    ["an unknown item", ["--by", "alice", "--ref", "PJR-ZZ99"], "is not in the register"],
    ["a rejected item", ["--by", "alice", "--ref", "PJR-CD34"], "is rejected"],
    ["another project", ["--by", "alice", "--ref", "x:PJR-AB12"], "must be a register item"],
    ["text without an item", ["--by", "alice", "--ref", "review"], "must be a register item"],
    ["no basis", ["--by", "alice"], "required option '--ref <id>' not specified"],
  ])("refuses %s", async (_, args, message) => {
    const { output, errors, exitCode } = await confirm("widget", ...args);

    expect(errors).toContain(message);
    expect(output).toBe(errors);
    expect(exitCode).toBe(1);
    expect([...changedFiles(project), ...changedFiles(core)]).toEqual([]);
  });

  it("refuses an agent run", async () => {
    vi.stubEnv(AGENT_ROLE_ENV, "executor");
    const { output, exitCode } = await confirm("widget", ...APPROVAL);

    expect(exitCode).toBe(1);
    expect(output).toContain("specdojo kata confirm is refused during executor/reporter execution");
    expect(changedFiles(core)).toEqual([]);
  });

  it("writes the record before the first document, so that no ready is left without one", async () => {
    const recordsAtWrite: number[] = [];
    writing.before = () => {
      recordsAtWrite.push(records().length);
    };
    expect((await confirm("widget", ...APPROVAL)).exitCode).toBe(0);

    // 型 4 件と、訳のハッシュ 2 件。どれを書く前にも記録がある。
    expect(recordsAtWrite).toEqual([1, 1, 1, 1, 1, 1]);
    expect(records()).toHaveLength(1);
  });

  it("restores the documents and removes the record when a document cannot be written", async () => {
    let failed = false;
    writing.before = (path) => {
      if (failed || !path.endsWith("widget-template.md")) return;
      failed = true;
      throw new Error("disk full");
    };
    const { errors, exitCode } = await confirm("widget", ...APPROVAL);

    expect(exitCode).toBe(1);
    expect(errors).toContain("disk full");
    expect([...changedFiles(project), ...changedFiles(core)]).toEqual([]);
  });

  it("confirms the kata of kata_locale when no Japanese source exists", async () => {
    setConfig({ kata_locale: "en" });
    const rulebook = "docs/en/specdojo/rulebooks/gadget-rulebook.md";
    const sample = "docs/en/specdojo/samples/gadget-sample.md";
    writeFixtureFile(
      project,
      rulebook,
      kataMarkdown("specdojo:gadget-rulebook", "rulebook", {
        fields: ["recipe: not-needed", "sample: specdojo:gadget-sample", "template: not-needed"],
      }),
    );
    writeFixtureFile(project, sample, kataMarkdown("specdojo:gadget-sample", "data"));

    const { output, exitCode } = await confirm("gadget", ...APPROVAL);

    expect(output).toContain(`CONFIRMED\tgadget\t${rulebook}\tdraft -> ready`);
    expect(output).toContain(`CONFIRMED\tgadget\t${sample}\tdraft -> ready`);
    expect(exitCode).toBe(0);
    for (const path of [rulebook, sample]) {
      expect(readFileSync(join(project, path), "utf8")).toContain("status: ready");
    }
  });

  it("confirms bundled kata ejected with kata_locale en", async () => {
    const config = JSON.parse(
      readFileSync(join(project, ".specdojo/specdojo.config.json"), "utf8"),
    ) as { projects: { test: Record<string, unknown> } };
    delete config.projects.test.repos;
    setConfig({ ...config, kata_locale: "en" });
    const paths = ["rulebooks/bac-rulebook.md", "samples/bac-sample.md"].map(
      (path) => `docs/en/specdojo/${path}`,
    );
    for (const id of ["specdojo:bac-rulebook", "specdojo:bac-sample"]) {
      ejectKata(id, { roots: { repositoryRoot: project } });
    }
    for (const path of paths) {
      const content = readFileSync(join(project, path), "utf8");
      writeFixtureFile(project, path, content.replace("status: ready", "status: draft"));
    }

    const { output, exitCode } = await confirm("bac", ...APPROVAL);

    expect(output).toContain("Confirmed 2 file(s) by alice");
    expect(exitCode).toBe(0);
    for (const path of paths) {
      expect(readFileSync(join(project, path), "utf8")).toContain("status: ready");
    }
  });

  it("confirms only the Japanese source with kata_locale en when both exist", async () => {
    setConfig({ kata_locale: "en" });
    const { output, exitCode } = await confirm("widget", ...APPROVAL);

    expect(exitCode).toBe(0);
    expect(output).toContain(`CONFIRMED\twidget\tcore:${KATA}/rulebooks/widget-rulebook.md`);
    const translation = readCore("docs/en/specdojo/rulebooks/widget-rulebook.md");
    expect(translation).toContain("status: draft");
    expect(translation).toContain(
      `source_hash: ${gradeContentHash(readCore(`${KATA}/rulebooks/widget-rulebook.md`))}`,
    );
  });

  it("confirms kata that the project repository owns under its authority", async () => {
    const path = `${KATA}/rulebooks/acme/memo-rulebook.md`;
    const content = kataMarkdown("acme:memo-rulebook", "rulebook");
    setConfig({ kata_authority: "acme" });
    writeFixtureFile(project, path, content);
    writeFixtureFile(
      project,
      `${EXECUTION}/grade/results/acme.memo-rulebook.yaml`,
      gradeResultYaml("acme:memo-rulebook", content),
    );

    const { output, exitCode } = await confirm("memo", ...APPROVAL);

    expect(output).toContain(`CONFIRMED\tmemo\t${path}\tdraft -> ready`);
    expect(output).not.toContain("WARN");
    expect(exitCode).toBe(0);
    expect(readFileSync(join(project, path), "utf8")).toContain("status: ready");
  });
});
