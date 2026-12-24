import type * as ChildProcess from "node:child_process";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { dump } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderTraceStaleLines } from "../../../src/dashboard/trace-stale.js";
import { applyGradeSubmission } from "../../../src/grade/apply.js";
import { loadViewpoints } from "../../../src/grade/targets.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { registerTraceCommands } from "../../../src/trace/command.js";
import { traceStale } from "../../../src/trace/stale.js";
import { renderTraceStaleMarkdown } from "../../../src/trace/stale-report.js";
import { traceTouched } from "../../../src/trace/touched.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

// The real git runs; the wrapper only records which files are read.
vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof ChildProcess>();
  return { ...actual, execFileSync: vi.fn(actual.execFileSync) };
});

const originalCwd = process.cwd();
const BROKEN_YAML = "<<<<<<< HEAD\ngroups: [\n=======\n";
const BROKEN_FRONTMATTER = "---\nspecdojo:\n  id: [\n---\n\n# one\n";
let root: string;
let output: string;

type CatalogDocument = { id: string; path: string; evidence?: string };

function write(path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content, "utf8");
}

function git(...args: string[]): void {
  execFileSync("git", args, { cwd: root, env: gitEnvironment(), stdio: "ignore" });
}

function writeCatalog(name: string, documents: CatalogDocument[]): void {
  const deliverables = documents.map(({ id, path, evidence = "src/cart.ts" }) => ({
    local_id: id,
    name: id,
    kind: "work",
    overview: id,
    path,
    done_criteria: [{ text: "Covers totals", roles: ["QE"], viewpoint: "vp-content" }],
    evidence_refs: [{ kind: "implementation", path: evidence, purpose: "Totals" }],
  }));
  write(
    `catalog/dct-${name}.yaml`,
    dump({ id: `test:dct-${name}`, domain: name, groups: [{ name, deliverables }] }),
  );
}

function updateConfig(update: (config: Record<string, unknown>) => void): void {
  const path = join(root, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  update(config);
  writeFileSync(path, JSON.stringify(config));
}

async function trace(...args: string[]): Promise<{ output: string; exitCode: unknown }> {
  output = "";
  process.exitCode = undefined;
  const program = new Command().exitOverride();
  registerTraceCommands(program);
  await program.parseAsync(["trace", ...args], { from: "user" });
  return { output, exitCode: process.exitCode };
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "specdojo-trace-skipped-"));
  writeGradeRunFixture(root);
  writeCatalog("test", [
    { id: "one", path: "docs/one.md" },
    { id: "two", path: "docs/two.md" },
  ]);
  for (const id of ["one", "two"]) {
    write(
      `docs/${id}.md`,
      `---\nspecdojo:\n  id: test:${id}\n  type: project\n  status: ready\n  rulebook: none\n---\n\n# ${id}\n`,
    );
  }
  write("src/cart.ts", "export const total = 1;\n");
  process.chdir(root);
  await applyGradeSubmission({
    submission: {
      rubric: "grade-rubric-v1",
      documents: ["docs/one.md", "docs/two.md"].map((path) => ({
        path,
        viewpoints: [{ id: "vp-content", level: 4 }],
      })),
    },
    target: "deliverable",
    project: "test",
    viewpoints: loadViewpoints("test"),
    gradedBy: "actual-grader",
    resultsDirectory: "execution/grade/results",
    now: new Date("2026-12-01T00:00:00.000Z"),
  });
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "--no-verify", "-m", "initial");
  const capture = (chunk: unknown): boolean => {
    output += String(chunk);
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
});

afterEach(() => {
  process.exitCode = undefined;
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  rmSync(root, { recursive: true, force: true });
});

describe("trace stale with unreadable files", () => {
  it.each([
    ["broken YAML", BROKEN_YAML],
    ["no groups", "id: test:dct-broken\n"],
  ])("reports a catalog with %s and exits 1", async (_name, content) => {
    write("catalog/dct-broken.yaml", content);

    const result = await trace("stale");

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("catalog/dct-broken.yaml");
    expect(result.output).toContain("checked=2");
    expect(result.output).toContain("skipped-catalogs=1");
  });

  it("writes the skipped catalog in the output language", async () => {
    write("catalog/dct-broken.yaml", "id: test:dct-broken\n");

    expect((await trace("stale")).output).toContain("読めないカタログ");
    updateConfig((config) => {
      config.output_locale = "en";
    });
    expect((await trace("stale")).output).toContain("unreadable catalog");
  });

  it("shows skipped catalogs in the morning report and on the dashboard", () => {
    write("catalog/dct-broken.yaml", BROKEN_YAML);
    const report = traceStale({ rootDir: root, project: "test" });

    const markdown = renderTraceStaleMarkdown({
      projectId: "test",
      report,
      generatedAt: "2026-12-05T21:00:00.000Z",
      rootDir: root,
    });
    const dashboard = renderTraceStaleLines({ projectId: "test", report }).join("\n");

    expect(markdown).toContain("- `catalog/dct-broken.yaml`: `");
    expect(dashboard).toContain("catalog/dct-broken.yaml");
  });

  it("keeps checking the other documents when one grade result is broken", async () => {
    write("execution/grade/results/test.one.yaml", BROKEN_YAML);

    const result = await trace("stale");

    expect(result.exitCode).toBeUndefined();
    expect(result.output).toContain("unavailable: docs/one.md [one]");
    expect(result.output).toContain("test.one.yaml");
    expect(result.output).toContain("checked=1");
  });
});

describe("trace touched with unreadable files", () => {
  beforeEach(() => {
    write("src/cart.ts", "export const total = 2;\n");
    git("add", "src/cart.ts");
  });

  it("reports a broken catalog, still warns about the others, and exits 1", async () => {
    write("catalog/dct-broken.yaml", BROKEN_YAML);

    const result = await trace("touched", "--staged");

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("catalog/dct-broken.yaml");
    expect(result.output).toContain("touched=2 skipped=1");
  });

  it("reports a document whose frontmatter cannot be read", async () => {
    write("docs/one.md", BROKEN_FRONTMATTER);

    const result = await trace("touched", "--staged");

    expect(result.exitCode).toBeUndefined();
    expect(result.output).toContain("docs/one.md [one]");
    expect(result.output).toContain("ready=1 touched=1 skipped=1");
  });

  it("reports evidence that cannot be resolved and a repository that is not checked out", () => {
    updateConfig((config) => {
      const projects = config.projects as Record<string, Record<string, unknown>>;
      projects.test!.repos = [{ name: "app1", path: "../missing-app1" }];
    });
    writeCatalog("test", [
      { id: "one", path: "docs/one.md", evidence: "../outside.ts" },
      { id: "remote", path: "app1:docs/remote.md" },
    ]);

    const report = traceTouched({ rootDir: root, project: "test", range: { staged: true } });

    expect(report.skipped.map((entry) => entry.localId)).toEqual(["one", "remote"]);
  });

  it("does not report documents that are only not ready or not written yet", () => {
    write("docs/one.md", "# No metadata\n");
    write("docs/two.md", readFileSync("docs/two.md", "utf8").replace("ready", "draft"));
    writeCatalog("other", [{ id: "later", path: "docs/later.md" }]);

    const report = traceTouched({ rootDir: root, project: "test", range: { staged: true } });

    expect(report).toMatchObject({ ready: 0, skipped: [], skippedCatalogs: [] });
  });

  it("reads the content of changed files only when they are evidence", () => {
    write("dist/bundle.js", "export const bundled = 1;\n");
    write("assets/data.json", "{}\n");
    git("add", "dist/bundle.js", "assets/data.json");
    vi.mocked(execFileSync).mockClear();

    const report = traceTouched({ rootDir: root, project: "test", range: { staged: true } });

    const shown = vi
      .mocked(execFileSync)
      .mock.calls.map(([, args]) => args as string[])
      .filter(([command]) => command === "show")
      .map(([, spec]) => spec);
    expect(shown).toEqual(["HEAD:src/cart.ts", ":src/cart.ts"]);
    expect(report.changedFiles).toBe(3);
    expect(report.touched.map((entry) => entry.localId)).toEqual(["one", "two"]);
  });

  it("reads the status of a YAML deliverable", () => {
    write("docs/roles.yaml", "id: test:roles\ntype: project\nstatus: ready\nrulebook: none\n");
    writeCatalog("test", [{ id: "roles", path: "docs/roles.yaml" }]);

    const report = traceTouched({ rootDir: root, project: "test", range: { staged: true } });

    expect(report.touched.map((entry) => entry.localId)).toEqual(["roles"]);
  });

  it("adds one GitHub Actions warning for everything it skipped", async () => {
    write("catalog/dct-broken.yaml", BROKEN_YAML);
    write("docs/one.md", BROKEN_FRONTMATTER);

    const result = await trace("touched", "--staged", "--format", "github");

    const annotations = result.output
      .split("\n")
      .filter((line) => line.startsWith("::warning title=trace touched skipped"));
    expect(annotations).toHaveLength(1);
    expect(result.output).toContain("docs/one.md [one]");
  });
});
