// PJR-10A1: directories the user excludes from the hash of a directory evidence.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { dump } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EvidenceRef } from "../../../src/shared/catalog-render.js";
import { currentEvidence } from "../../../src/shared/evidence-baseline.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { repoResolverContextForProject } from "../../../src/shared/repo-resolver.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";
import { traceTouched } from "../../../src/trace/touched.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

// Hash of `lib` below, taken with the code before `evidence.exclude` existed. Baselines recorded
// by earlier versions hold such values, so this value must not change.
const HASH_BEFORE_EXCLUDE = "1031c173db4b8b44e2c50e44982a76d0dfe173c9997d9a450d366bca291a2c3c";

let directory: string;
let root: string;

function write(base: string, path: string, content: string): void {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), content, "utf8");
}

function configure(update: Record<string, unknown>): void {
  const path = join(root, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(path, "utf8"));
  Object.assign(config.projects.test, update);
  writeFileSync(path, JSON.stringify(config));
}

function hashOf(path: string): string {
  const ref: EvidenceRef = { kind: "implementation", path, purpose: "Library" };
  const current = currentEvidence(ref, repoResolverContextForProject(root, "test"));
  if ("unavailable" in current) throw new Error(current.unavailable);
  return current.hash;
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "specdojo-evidence-exclude-"));
  root = join(directory, "project");
  writeGradeRunFixture(root);
  for (const base of [root, join(directory, "app1")]) {
    write(base, "lib/price.md", "# Price\n");
    write(base, "lib/dist/price.txt", "built\n");
    write(base, "lib/distribution/notes.txt", "notes\n");
    write(base, "lib/node_modules/dep/index.txt", "dependency\n");
    write(base, "lib/generated/table.txt", "generated\n");
  }
  configure({ repos: [{ name: "app1", path: "../app1" }] });
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

describe("evidence.exclude and the evidence hash", () => {
  it("keeps the hash recorded by earlier versions when it is not set", () => {
    expect(hashOf("lib")).toBe(HASH_BEFORE_EXCLUDE);
    expect(hashOf("app1:lib")).toBe(HASH_BEFORE_EXCLUDE);
  });

  it("keeps the same hash with an empty list", () => {
    configure({ evidence: { exclude: [] } });

    expect(hashOf("lib")).toBe(HASH_BEFORE_EXCLUDE);
  });

  it("does not read the excluded directory and still reads the others", () => {
    configure({ evidence: { exclude: ["lib/dist/"] } });
    const before = hashOf("lib");
    expect(before).not.toBe(HASH_BEFORE_EXCLUDE);

    write(root, "lib/dist/price.txt", "rebuilt\n");
    expect(hashOf("lib")).toBe(before);
    expect(hashOf(".")).not.toBe(before);

    write(root, "lib/distribution/notes.txt", "edited\n");
    expect(hashOf("lib")).not.toBe(before);
  });

  it("excludes only in the repository the path names", () => {
    configure({ evidence: { exclude: ["app1:lib/dist"] } });

    expect(hashOf("lib")).toBe(HASH_BEFORE_EXCLUDE);
    expect(hashOf("app1:lib")).not.toBe(HASH_BEFORE_EXCLUDE);
  });

  it("uses the exclusions of the current project when grade runs without --project", () => {
    vi.stubEnv("SPECDOJO_PROJECT", "");
    configure({ evidence: { exclude: ["lib/dist"] } });

    expect(repoResolverContextForProject(root, undefined).evidenceExclude).toEqual(["lib/dist"]);
  });

  it("reads evidence that names the excluded directory or a file in it", () => {
    const direct = ["lib/dist", "lib/dist/price.txt"];
    const before = direct.map(hashOf);
    configure({ evidence: { exclude: ["lib/dist"] } });

    expect(direct.map(hashOf)).toEqual(before);
  });
});

describe("evidence.exclude and trace touched", () => {
  function git(...args: string[]): void {
    execFileSync("git", args, { cwd: root, env: gitEnvironment(), stdio: "ignore" });
  }

  function touchedFiles(evidence: string): string[] {
    write(
      root,
      "catalog/dct-test.yaml",
      dump({
        id: "test:dct-test",
        domain: "test",
        groups: [
          {
            name: "test",
            deliverables: [
              {
                local_id: "price",
                name: "Price",
                kind: "work",
                overview: "Price",
                path: "docs/price.md",
                evidence_refs: [{ kind: "implementation", path: evidence, purpose: "Library" }],
              },
            ],
          },
        ],
      }),
    );
    write(
      root,
      "docs/price.md",
      "---\nspecdojo:\n  id: test:price\n  type: project\n  status: ready\n---\n\n# Price\n",
    );
    git("init", "-q", "-b", "main");
    git("add", "-A");
    const report = traceTouched({ rootDir: root, project: "test", range: { staged: true } });
    return report.touched.flatMap((entry) => entry.evidence.flatMap(({ files }) => files));
  }

  it("reports a change in dist when it is not set", () => {
    expect(touchedFiles("lib")).toContain("lib/dist/price.txt");
  });

  it.each(["lib", "."])("does not report the excluded directory under %s", (evidence) => {
    configure({ evidence: { exclude: ["lib/dist"] } });

    const files = touchedFiles(evidence);

    expect(files).not.toContain("lib/dist/price.txt");
    expect(files).toContain("lib/price.md");
    expect(files).toContain("lib/distribution/notes.txt");
  });

  it.each(["lib/dist", "lib/dist/price.txt"])("reports evidence that names %s", (evidence) => {
    configure({ evidence: { exclude: ["lib/dist"] } });

    expect(touchedFiles(evidence)).toEqual(["lib/dist/price.txt"]);
  });

  // PJR-FB0G: trace touched compared the path as written, so these matched no changed file.
  it.each(["lib/", "./lib", "app1:lib/"])("hashes %s like the path without it", (evidence) => {
    expect(hashOf(evidence)).toBe(HASH_BEFORE_EXCLUDE);
  });

  it.each(["lib/", "./lib"])("reports the changes below %s", (evidence) => {
    configure({ evidence: { exclude: ["lib/dist"] } });

    const files = touchedFiles(evidence);

    expect(files).toContain("lib/price.md");
    expect(files).toContain("lib/distribution/notes.txt");
    expect(files).not.toContain("lib/dist/price.txt");
  });
});

describe("validation of evidence.exclude", () => {
  it.each([
    [["dist"], "evidence must be an object with exclude"],
    [{ excludes: ["dist"] }, 'evidence: unknown key "excludes"'],
    [{ exclude: "dist" }, "evidence.exclude must be an array of paths"],
    [{ exclude: [1] }, "evidence.exclude[0] must be a non-empty path"],
    [{ exclude: [" "] }, "evidence.exclude[0] must be a non-empty path"],
    [{ exclude: ["**/dist"] }, "globs are not supported"],
    [{ exclude: ["."] }, "must not be the repository root"],
    [{ exclude: ["app1:./"] }, "must not be the repository root"],
    [{ exclude: ["/dist"] }, "must be relative"],
    [{ exclude: ["../dist"] }, "escapes"],
    [{ exclude: ["other:dist"] }, 'Undeclared repository "other"'],
    [{ exclude: ["dist", "dist/"] }, 'lists "dist" more than once'],
  ])("rejects %j", (evidence, message) => {
    configure({ evidence });

    expect(() => loadConfig(root)).toThrow(message);
  });

  it("accepts project and <repo>: paths", () => {
    configure({ evidence: { exclude: ["dist", "app1:packages/ui/dist/"] } });

    expect(() => loadConfig(root)).not.toThrow();
  });
});
