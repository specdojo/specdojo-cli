import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { Command } from "commander";
import { dump, load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerCatalogCommands } from "../../../src/catalog/catalog.js";
import { PROJECT_SIZES, runScaffold, type ProjectSize } from "../../../src/catalog/scaffold.js";
import type { DctDeliverableItem, DctDoc, DctSection } from "../../../src/catalog/types.js";
import { registerDeliverableCommands } from "../../../src/deliverable/deliverable.js";
import { globFilesSync } from "../../../packages/docs-lint/src/glob-files.js";

const CATALOG = "docs/ja/projects/prj-0001/catalog";
const TEMPLATES = globFilesSync("docs/ja/specdojo/templates/dct-*-template.yaml");

// 各規模で新しく増える文書。大きい規模は小さい規模をすべて含む。
const ADDED: Record<ProjectSize, string[]> = {
  small: ["prj-overview", "prj-issues-and-approach", "sf-index", "pjr-index", "pjr-entry"],
  medium: ["prj-scope", "nfr-index"],
  large: ["sysd-index", "ifx-index", "cbt-policy", "cbt-contracts", "trc-requirements-to-specs"],
  full: [
    "cdfd-overview",
    "bes-index",
    "tsd-index",
    "cbt-consistency",
    "cbt-smoke",
    "cbt-test-code",
    "imp-business",
    "imp-data",
    "imp-interface",
    "imp-operations",
    "imp-change-request",
    "mip-index",
    "dmd-index",
    "mtp-index",
    "cop-index",
    "otp-index",
    "nfr-reliability",
    "nfr-availability",
    "nfr-maintainability",
    "nfr-integrity",
    "nfr-security-safety",
    "nfr-performance",
    "nfr-operations",
    "nfr-usability",
    "opd-index",
    "opr-index",
    "prj-success-criteria-and-acceptance-criteria",
    "prj-stakeholder-register",
    "prj-charter",
    "prj-assumptions-constraints-dependencies",
    "prj-comparison-of-alternatives",
    "pm-plan",
    "pm-communication-plan",
    "pm-quality-management-plan",
    "pm-organization",
    "pm-roles",
    "pm-members",
    "pm-raci",
    "pjr-views-by-owner",
    "pjr-views-by-priority",
    "pjr-views-by-status",
    "pm-risk-register",
    "pm-issue-log",
    "pm-change-request-log",
    "pm-decision-log",
    "sch-milestones",
    "sch-defaults",
    "sch-track-launch",
    "sch-strategy-launch",
    "pr-progress-report",
    "mm-meeting-minutes",
    "sysd-critical-flows",
    "sysd-cross-cutting-policy",
    "prj-fact-ledger",
    "pm-orchestrator-playbook",
    "dss-common",
  ],
};

// 名前を決めるまで作れない文書。
const PENDING: Record<ProjectSize, string[]> = {
  small: ["br-_TERM_"],
  medium: ["sf-_TERM_", "uis-_TERM_", "bac-_TERM_"],
  large: [],
  full: [
    "cdfd-uc-_TOPIC_",
    "clis-_COMMAND_GROUP_",
    "mtp-_REHEARSAL_TARGET_",
    "cop-_CUTOVER_TARGET_",
    "otp-_OPERATIONS_TARGET_",
    "sysd-_TERM_",
    "cxd-_CONTEXT_NAME_",
    "cnd-_CONTEXT_NAME_",
    "cpd-_COMPONENT_",
    "ifd-_TERM_",
    "tsd-_TERM_",
    "bes-_TERM_",
    "bps-_TERM_",
    "cdfd-_TERM_",
    "bdd-_TERM_",
    "ccd-_TERM_",
    "cdsd-_TERM_",
    "cdt-_TERM_",
    "sld-_TERM_",
    "stsd-_TERM_",
    "ifx-api-_TERM_",
    "ifx-file-_TERM_",
    "ifx-msg-_TERM_",
    "ifx-cmd-_TERM_",
    "dmd-_TERM_",
    "gl-_DOMAIN_",
    "opd-_TERM_",
    "opr-_TERM_",
    "sac-_TERM_",
    "bds-_TERM_",
  ],
};

function upTo(sets: Record<ProjectSize, string[]>, size: ProjectSize): string[] {
  return PROJECT_SIZES.slice(0, PROJECT_SIZES.indexOf(size) + 1)
    .flatMap((name) => sets[name])
    .sort();
}

function deliverables(groups: DctSection[]): DctDeliverableItem[] {
  return groups.flatMap((group) => [
    ...(group.deliverables ?? []),
    ...deliverables(group.groups ?? []),
  ]);
}

function readDocs(directory: string): DctDoc[] {
  return readdirSync(directory)
    .filter((file) => file.endsWith(".yaml") && file !== "dct-index.yaml")
    .map((file) => load(readFileSync(join(directory, file), "utf8")) as DctDoc);
}

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-catalog-sizes-")));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function scaffold(
  size: ProjectSize,
  options: Partial<Parameters<typeof runScaffold>[0]> = {},
): ReturnType<typeof runScaffold> {
  return runScaffold({
    catalogPath: join(root, CATALOG),
    templatesPath: resolve("docs/ja/specdojo/templates"),
    size,
    projectId: "prj-0001",
    force: false,
    ...options,
  });
}

function localIds(): string[] {
  return readDocs(join(root, CATALOG))
    .flatMap((doc) => deliverables(doc.groups).map((item) => item.local_id))
    .sort();
}

describe("catalog sizes", () => {
  it.each(PROJECT_SIZES.flatMap((size) => ["ja", "en"].map((locale) => ({ size, locale }))))(
    "creates the fixed set of documents for $size ($locale)",
    ({ size, locale }) => {
      const outcome = scaffold(size, {
        templatesPath: resolve(`docs/${locale}/specdojo/templates`),
      });

      expect(outcome.errors).toEqual([]);
      expect(localIds()).toEqual(upTo(ADDED, size));
      expect(outcome.pending.map((item) => item.localId).sort()).toEqual(upTo(PENDING, size));
    },
  );

  it.each(TEMPLATES)("declares the same min_size in Japanese and English (%s)", (source) => {
    const minSizes = (path: string): unknown[] => {
      const walk = (groups: DctSection[]): unknown[] =>
        groups.map((group) => [
          group.min_size,
          (group.deliverables ?? []).map((item) => [item.local_id, item.min_size]),
          walk(group.groups ?? []),
        ]);
      return walk((load(readFileSync(path, "utf8")) as DctDoc).groups);
    };

    expect(minSizes(source.replace("docs/ja/", "docs/en/"))).toEqual(minSizes(source));
  });

  it.each(PROJECT_SIZES)("writes no empty catalog and no dangling depends_on (%s)", (size) => {
    scaffold(size);

    const docs = readDocs(join(root, CATALOG));
    const items = docs.flatMap((doc) => deliverables(doc.groups));
    const known = new Set(items.map((item) => item.local_id));
    expect(docs.every((doc) => deliverables(doc.groups).length > 0)).toBe(true);
    expect(items.flatMap((item) => (item.depends_on ?? []).filter((id) => !known.has(id)))).toEqual(
      [],
    );
  });

  it("keeps the order through a document outside the size", () => {
    scaffold("small");

    const items = readDocs(join(root, CATALOG)).flatMap((doc) => deliverables(doc.groups));
    expect(items.find((item) => item.local_id === "prj-issues-and-approach")?.depends_on).toEqual([
      "prj-overview",
    ]);
  });

  it("includes an entry without min_size only in full, and never widens its section", () => {
    const templatesPath = join(root, "templates");
    mkdirSync(templatesPath, { recursive: true });
    const item = (local_id: string, min_size?: string): Record<string, unknown> => ({
      local_id,
      name: local_id,
      kind: "work",
      overview: local_id,
      path: `${local_id}.md`,
      ...(min_size ? { min_size } : {}),
    });
    writeFileSync(
      join(templatesPath, "dct-part-template.yaml"),
      dump({
        id: "specdojo:dct-part-template",
        type: "template",
        status: "draft",
        domain: "part",
        groups: [
          { deliverables: [item("undeclared")] },
          { min_size: "medium", deliverables: [item("inherited"), item("lower", "small")] },
        ],
      }),
    );

    expect(scaffold("small", { templatesPath }).written).toEqual([]);
    scaffold("medium", { templatesPath });
    expect(localIds()).toEqual(["inherited", "lower"]);
    scaffold("full", { templatesPath, force: true });
    expect(localIds()).toEqual(["inherited", "lower", "undeclared"]);
  });
});

describe("catalog sizes with an existing catalog", () => {
  function snapshot(): Record<string, string> {
    const directory = join(root, CATALOG);
    return Object.fromEntries(
      readdirSync(directory).map((file) => [file, readFileSync(join(directory, file), "utf8")]),
    );
  }

  it.each([false, true])("does not remove documents created by full (force: %s)", (force) => {
    scaffold("full", { variables: { TERM: "order" } });
    const before = localIds();

    const outcome = scaffold("large", { force });

    expect(outcome.written.length > 0).toBe(false);
    expect(localIds()).toEqual(before);
    if (force) {
      expect(outcome.wouldDrop.map(({ path }) => basename(path))).toContain(
        "dct-project-definition.yaml",
      );
    } else {
      expect(outcome.wouldDrop).toEqual([]);
    }
  });

  it("adds only missing files of the size to an existing catalog", () => {
    scaffold("full");
    const path = join(root, CATALOG, "dct-system-design.yaml");
    rmSync(path);
    const others = snapshot();

    const outcome = scaffold("large");

    expect(outcome.written).toEqual([path]);
    expect(snapshot()).toMatchObject(others);
  });

  it("grows small to medium with --force and keeps a named document", () => {
    scaffold("small");
    scaffold("small", { domains: ["business-model"], variables: { TERM: "order" } });

    const outcome = scaffold("medium", { force: true });

    expect(outcome.wouldDrop).toEqual([]);
    expect(localIds()).toEqual([...upTo(ADDED, "medium"), "br-order"].sort());
    expect(outcome.pending.map((item) => item.localId)).not.toContain("br-_TERM_");
  });
});

describe("catalog scaffold --size on the screen", () => {
  const originalCwd = process.cwd();
  const originalExitCode = process.exitCode;

  beforeEach(() => {
    vi.stubEnv("SPECDOJO_PROJECT", "");
    process.chdir(root);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    process.exitCode = originalExitCode;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function configure(locale: "ja" | "en"): void {
    mkdirSync(join(root, ".specdojo"), { recursive: true });
    writeFileSync(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        kata_locale: locale,
        output_locale: locale,
        projects: {
          "prj-0001": { base_path: "docs/ja/projects/prj-0001", catalog_path: "catalog" },
        },
      }),
    );
  }

  async function runCommand(...args: string[]): Promise<string> {
    process.exitCode = 0;
    const shown: string[] = [];
    const capture = (chunk: string | Uint8Array): boolean => {
      shown.push(String(chunk));
      return true;
    };
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(capture);
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(capture);
    try {
      const program = new Command();
      registerCatalogCommands(program);
      registerDeliverableCommands(program);
      await program.parseAsync(args, { from: "user" });
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
    return shown.join("");
  }

  function run(...args: string[]): Promise<string> {
    return runCommand("catalog", ...args);
  }

  function writeIndex(size: ProjectSize): void {
    const domains = [...new Set(readDocs(join(root, CATALOG)).map((doc) => doc.domain))];
    writeFileSync(
      join(root, CATALOG, "dct-index.yaml"),
      dump({
        id: "prj-0001:dct-index",
        type: "project",
        status: "draft",
        title: "Example",
        rulebook: "specdojo:dct-index-rulebook",
        project_id: "prj-0001",
        size,
        groups: [
          {
            name: "Deliverables",
            domains: domains.map((domain) => ({ domain, name: domain, overview: domain })),
          },
        ],
      }),
    );
  }

  it.each(PROJECT_SIZES)("creates a catalog that passes catalog validate (%s)", async (size) => {
    configure("en");
    const shown = await run("scaffold", "--size", size);
    expect(process.exitCode, shown).toBe(0);
    writeIndex(size);

    const validated = await run("validate");

    expect(process.exitCode, validated).toBe(0);
    expect(validated).not.toContain("ERROR");
    // dct-index.yaml の size だけでも同じ規模を選べる。
    expect(await run("scaffold")).toContain("already exists");
    expect(process.exitCode).toBe(0);
  });

  // 名前を決める文書も含めて、同梱の雛形の based_on がカタログの depends_on の範囲に入る。
  it.each(
    PROJECT_SIZES.flatMap((size) => (["ja", "en"] as const).map((locale) => ({ size, locale }))),
  )(
    "creates documents whose based_on passes catalog validate ($size, $locale)",
    async ({ size, locale }) => {
      configure(locale);
      const names = [
        ...["TERM", "DOMAIN", "CONTEXT_NAME", "COMPONENT", "TOPIC", "COMMAND_GROUP"],
        ...["REHEARSAL_TARGET", "CUTOVER_TARGET", "OPERATIONS_TARGET"],
      ];
      const variables = names.flatMap((name) => ["--var", `${name}=order`]);
      const shown = await run("scaffold", "--size", size, ...variables);
      expect(process.exitCode, shown).toBe(0);
      writeIndex(size);
      const created = await runCommand("deliverable", "scaffold");
      expect(process.exitCode, created).toBe(0);

      const validated = await run("validate");

      expect(validated.split("\n").filter((line) => line.startsWith("ERROR"))).toEqual([]);
      expect(process.exitCode).toBe(0);
    },
  );

  it.each([
    { locale: "ja" as const, heading: "名前を決めると作れる文書", value: "<名前>" },
    { locale: "en" as const, heading: "Documents you can create once", value: "<name>" },
  ])("tells how to add the documents without a name ($locale)", async (expected) => {
    configure(expected.locale);

    const shown = await run("scaffold", "--size", "medium");

    expect(shown).toContain(expected.heading);
    for (const id of upTo(PENDING, "medium")) expect(shown).toContain(id);
    expect(shown).toContain(
      `npx specdojo catalog scaffold --size medium --domain business-model --var TERM=${expected.value}\n`,
    );
    expect(shown).toContain(
      `--size medium --domain system-functions --var TERM=${expected.value} --force\n`,
    );
    if (expected.locale === "en") expect(shown).not.toMatch(/[\u3000-\u30ff\u3400-\u9fff]/u);
  });

  it("creates the named document with the command it shows", async () => {
    configure("ja");
    await run("scaffold", "--size", "medium");

    await run("scaffold", "--size", "medium", "--domain", "business-model", "--var", "TERM=order");
    await run(
      ...["scaffold", "--size", "medium", "--domain", "system-functions"],
      ...["--var", "TERM=order", "--force"],
    );

    expect(localIds()).toEqual([...upTo(ADDED, "medium"), "br-order", "sf-order"].sort());
  });

  it("rejects an unknown size and lists every size", async () => {
    configure("en");

    const shown = await run("scaffold", "--size", "huge");

    expect(process.exitCode).toBe(1);
    expect(shown).toContain(PROJECT_SIZES.join("|"));
    expect(existsSync(join(root, CATALOG))).toBe(false);
  });
});
