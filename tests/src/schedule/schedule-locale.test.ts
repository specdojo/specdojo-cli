import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findEditedGeneratedTracks } from "../../../src/exec/schedule/schedule.js";
import type { collectApproachFacts } from "../../../src/schedule/approach.js";
import {
  deriveApproaches,
  KATA_KINDS,
  resolveRecommendedApproach,
} from "../../../src/schedule/approach.js";
import { registerScheduleCommands } from "../../../src/schedule/schedule.js";
import {
  artifactNameFromCatalogTitle,
  buildStrategyDocument,
  collectScopeDeliverables,
  dryRunStrategy,
  dumpStrategy,
  generateStrategy,
  resolveDeliverableOwners,
  resolveTrackScopeCatalogs,
  type BuildStrategyInput,
} from "../../../src/schedule/strategy-generate.js";
import { STRATEGY_PROFILES } from "../../../src/schedule/strategy-profiles.js";
import type { Approach } from "../../../src/shared/agent-types.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { dump, load } from "../../../src/shared/yaml.js";

const GOLDEN = "../../fixtures/schedule-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;
const LOCALES: OutputLocale[] = ["ja", "en"];
const STRATEGY = "schedule/sch-strategy-demo.yaml";
const TRACK = "schedule/sch-track-demo.yaml";
const MILESTONES = "schedule/sch-milestones.yaml";

let root: string;
let previousDirectory: string;
let previousExitCode: typeof process.exitCode;

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

function read(path: string): string {
  return readFileSync(join(root, path), "utf8");
}

function setLocale(locale: OutputLocale | undefined, extra: Record<string, unknown> = {}): void {
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      ...extra,
      ...(locale ? { output_locale: locale } : {}),
      projects: {
        test: {
          catalog_path: "catalog",
          schedule_path: "schedule",
          execution_path: "execution",
          timeline_path: "timeline",
          roles_path: "roles.yaml",
        },
      },
    }),
  );
}

// 文は CLI が作ったものだけを確かめるため、データはカタログの題名のほか ASCII にする。
function catalog(domain: string, localIds: string[], rulebook = "none"): Record<string, unknown> {
  return {
    id: `test:dct-${domain}`,
    type: "project",
    status: "draft",
    title: `成果物カタログ（${domain}）`,
    rulebook: "specdojo:dct-rulebook",
    project_id: "test",
    domain,
    base_path: "/docs",
    groups: [
      {
        deliverables: localIds.map((localId) => ({
          local_id: localId,
          name: localId,
          kind: "work",
          depends_on: [],
          overview: localId,
          path: `${localId}.md`,
          rulebook,
          done_criteria: [{ text: "Done", roles: ["QE"], viewpoint: "vp-qe" }],
        })),
      },
    ],
  };
}

function strategy(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "strategy",
    id: "test:sch-strategy-demo",
    type: "project",
    status: "draft",
    rulebook: "specdojo:sch-rulebook",
    track: "demo",
    scope: {
      catalogs: [{ id: "test:dct-demo", path: "/catalog/dct-demo.yaml" }],
      include_kinds: ["work"],
    },
    approach_rules: [
      {
        local_ids: ["representative"],
        intent: "bootstrap-kata-set",
        bootstrap_scope: ["rulebook", "recipe", "sample", "template"],
      },
      { local_ids: ["ordinary", "finished"], intent: "author-deliverable" },
    ],
    phase_sets: { placeholder: [{ id: "draft" }] },
    owner_rules: [],
    initial_state: {
      completed_deliverables: [{ local_id: "finished", completed_on: "2026-12-01", by: "DEV" }],
    },
    ...extra,
  };
}

beforeEach(() => {
  previousDirectory = process.cwd();
  previousExitCode = process.exitCode;
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-schedule-locale-")));
  cpSync(
    join(previousDirectory, "docs/specdojo/schemas/v1"),
    join(root, "docs/specdojo/schemas/v1"),
    { recursive: true },
  );
  vi.stubEnv("SPECDOJO_PROJECT", "");
  setLocale(undefined);
  write("catalog/dct-demo.yaml", dump(catalog("demo", ["representative", "ordinary", "finished"])));
  write("roles.yaml", dump({ roles: [{ code: "DEV" }, { code: "PO" }] }));
  write(STRATEGY, dump(strategy()));
});

afterEach(() => {
  process.chdir(previousDirectory);
  process.exitCode = previousExitCode;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

async function runSchedule(args: string[]): Promise<string> {
  process.chdir(root);
  process.exitCode = 0;
  const shown: string[] = [];
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    shown.push(String(chunk));
    return true;
  });
  try {
    const program = new Command();
    registerScheduleCommands(program);
    await program.parseAsync(["schedule", ...args], { from: "user" });
  } finally {
    stdout.mockRestore();
    process.chdir(previousDirectory);
  }
  return `$ schedule ${args.join(" ")}\n${shown.join("").replaceAll(root, "<root>")}exit ${process.exitCode}\n`;
}

const OWNERS = ["--default-owner", "DEV", "--gate-owner", "PO", "--milestone-owner", "PO"];

async function generateAndBuild(): Promise<string> {
  const shown = [
    await runSchedule(["strategy", "generate", "--track", "demo", ...OWNERS, "--force"]),
    await runSchedule(["build", "--track", "demo", "--force"]),
    // 2 回目の生成で、保存済みの track を読み戻す経路も通す。
    await runSchedule(["build", "--track", "demo", "--force"]),
  ];
  return shown.join("\n");
}

const generatedFiles = (): string =>
  [STRATEGY, TRACK, MILESTONES].map((path) => `--- ${path}\n${read(path)}`).join("\n");

// 段の説明は agent への指示の文で、どちらの言語でも日本語のまま出す（PJR-BRCG）。
function withoutAgentInstructions(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutAgentInstructions);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== "description")
      .map(([key, entry]) => [key, withoutAgentInstructions(entry)]),
  );
}

function expectNoJapanese(text: string): void {
  expect(text.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
}

function expectNoJapaneseDocuments(): void {
  for (const path of [STRATEGY, TRACK, MILESTONES]) {
    expectNoJapanese(dump(withoutAgentInstructions(load(read(path)))));
  }
}

const localeOption = (locale: OutputLocale): { locale?: OutputLocale } =>
  locale === "ja" ? {} : { locale };

function strategyInput(extra: Partial<BuildStrategyInput> = {}): BuildStrategyInput {
  return {
    projectId: "test",
    track: "demo",
    catalogs: [
      {
        id: "test:dct-demo",
        path: "/catalog/dct-demo.yaml",
        domain: "demo",
        title: "成果物カタログ（demo）",
      },
    ],
    deliverables: [],
    dependsOn: new Map(),
    owners: new Map(),
    gateOwner: "PO",
    milestoneOwner: "PO",
    bootstrapOrdering: true,
    includeKinds: ["work"],
    preserved: { ownerByLocalId: new Map(), approachRules: [] },
    ...extra,
  };
}

const deliverable = (localId: string, approach: Approach) => ({
  local_id: localId,
  catalog_id: "test:dct-demo",
  approach,
});

// すべての profile と横断の作業を通し、段・ゲート・マイルストーンの名前をひととおり出す。
function buildAllProfiles(locale: OutputLocale) {
  const deliverables = [
    ...(Object.keys(STRATEGY_PROFILES) as Approach[]).map((approach) =>
      deliverable(`doc-${approach}`, approach),
    ),
    deliverable("doc-second-dedup", "cross-deliverable-dedup"),
  ];
  return buildStrategyDocument({
    ...strategyInput({
      deliverables,
      owners: new Map(deliverables.map((item) => [item.local_id, "DEV"])),
    }),
    ...localeOption(locale),
  });
}

function catalogScopeMessages(locale: OutputLocale): string[] {
  const options = localeOption(locale);
  write("catalog/dct-broken.yaml", dump({ type: "project" }));
  write("catalog/dct-empty.yaml", dump({ ...catalog("empty", []), groups: undefined }));
  write(
    "timeline/tml-index.yaml",
    dump({
      id: "test:tml-index",
      project_id: "test",
      status: "draft",
      tracks: [
        { track: "gone", domains: ["gone"], catalog_status: "primary", order: 1, depends_on: [] },
      ],
    }),
  );
  const paths = {
    repoRoot: root,
    catalogPath: join(root, "catalog"),
    timelinePath: join(root, "timeline"),
  };
  const scoped = (catalogs: unknown[]) =>
    resolveTrackScopeCatalogs({
      ...paths,
      track: "demo",
      existingStrategy: { scope: { catalogs } },
      ...options,
    });
  const results = [
    resolveTrackScopeCatalogs({ ...paths, track: "gone", ...options }),
    scoped([
      { path: "/catalog/dct-broken.yaml" },
      { path: "/catalog/dct-demo.yaml", local_ids: [] },
      { path: "/catalog/dct-missing.yaml" },
    ]),
    collectScopeDeliverables({
      repoRoot: root,
      catalogs: [
        { id: "test:dct-empty", path: "/catalog/dct-empty.yaml", domain: "empty" },
        {
          id: "test:dct-demo",
          path: "/catalog/dct-demo.yaml",
          domain: "demo",
          local_ids: ["absent"],
        },
      ],
      includeKinds: ["work"],
      ...options,
    }),
    resolveDeliverableOwners({
      localIds: ["one", "two", "three"],
      overrides: new Map([
        ["one", "GHOST"],
        ["outside", "DEV"],
      ]),
      previous: new Map(),
      knownRoles: new Set(["DEV"]),
      ...options,
    }),
  ];
  return results.flatMap((result) => [
    ...result.errors.map((error) => `ERROR: ${error}`),
    ...("warnings" in result ? result.warnings.map((warning) => `WARN: ${warning}`) : []),
  ]);
}

function approachMessages(locale: OutputLocale): string[] {
  const options = localeOption(locale);
  const all = (state: "usable" | "unknown" | "absent" | "not-needed") =>
    Object.fromEntries(KATA_KINDS.map((kind) => [kind, state])) as Record<
      (typeof KATA_KINDS)[number],
      typeof state
    >;
  const base = { usability: all("usable"), deliverableExists: true, resolvedEvidenceCount: 0 };
  const cases: Array<Omit<Parameters<typeof resolveRecommendedApproach>[0], "locale">> = [
    { ...base, intent: "improve-kata" },
    { ...base, intent: "improve-kata", kataTarget: "recipe" },
    { ...base, intent: "improve-kata", kataTarget: "recipe", usability: all("not-needed") },
    { ...base, intent: "confirm-deliverable" },
    { ...base, intent: "confirm-with-kata-set" },
    { ...base, intent: "confirm-with-kata-set", bootstrapScope: ["recipe"] },
    { ...base, intent: "deduplicate-across-deliverables" },
    { ...base, intent: "reflect-implementation" },
    { ...base, intent: "reflect-implementation", resolvedEvidenceCount: 1 },
    { ...base, intent: "bootstrap-kata-set" },
    { ...base, intent: "bootstrap-kata-set", bootstrapScope: ["recipe"] },
    {
      ...base,
      intent: "bootstrap-kata-set",
      bootstrapScope: ["recipe"],
      usability: all("not-needed"),
    },
    { ...base, intent: "bootstrap-kata-set", bootstrapScope: ["recipe"], usability: all("absent") },
    { ...base, intent: "author-deliverable", usability: all("unknown") },
    { ...base, intent: "author-deliverable" },
    {
      ...base,
      intent: "author-deliverable",
      usability: { ...all("absent"), recipe: "usable" },
    },
    { ...base, intent: "author-deliverable", usability: all("absent") },
    { ...base, intent: "draft-with-context" },
    { ...base, intent: "draft-with-context", usability: all("absent") },
  ];
  const reasons = cases.map((input) => {
    const { approach, reasons } = resolveRecommendedApproach({ ...input, ...options });
    return `${input.intent}: ${approach}: ${reasons.join(" / ")}`;
  });

  type Facts = ReturnType<typeof collectApproachFacts>["deliverables"][number];
  const fact = (localId: string, kata: Partial<Facts["facts"]["kata"]["rulebook"]>): Facts => {
    const state = {
      declaration: "declared",
      exists: true,
      broken_reference: false,
      bundled: false,
    };
    return {
      local_id: localId,
      catalog_id: "test:dct-demo",
      facts: {
        deliverableExists: false,
        resolvedEvidenceCount: 0,
        kata: Object.fromEntries(
          KATA_KINDS.map((kind) => [kind, { ...state, ...kata }]),
        ) as Facts["facts"]["kata"],
      },
    };
  };
  const derived = deriveApproaches({
    facts: [
      fact("bundled", { bundled: true }),
      fact("undeclared", {}),
      fact("broken", { exists: false, broken_reference: true }),
      fact("ungraded", {}),
    ],
    rules: [
      { local_ids: ["bundled", "broken", "ungraded"], intent: "author-deliverable" },
      { local_ids: ["bundled", "outside"], intent: "author-deliverable" },
    ],
    ...options,
  });
  return [
    ...reasons,
    ...derived.errors.map((error) => `ERROR: ${error}`),
    ...derived.warnings.map((warning) => `WARN: ${warning}`),
  ];
}

function documentMessages(locale: OutputLocale): string[] {
  const owners = new Map([
    ["one", "DEV"],
    ["two", "PO"],
    ["author", "DEV"],
    ["representative", "DEV"],
  ]);
  const inputs: BuildStrategyInput[] = [
    strategyInput({
      deliverables: [
        { ...deliverable("one", "recipe-maintenance"), not_needed_kata: ["recipe"] },
        deliverable("orphan", "freeform"),
      ],
      owners,
    }),
    strategyInput({ deliverables: [deliverable("one", "cross-deliverable-dedup")], owners }),
    strategyInput({
      deliverables: [
        deliverable("one", "cross-deliverable-dedup"),
        deliverable("two", "cross-deliverable-dedup"),
      ],
      owners,
      gateOwner: "",
      milestoneOwner: "",
    }),
    strategyInput({
      deliverables: [deliverable("representative", "bootstrap"), deliverable("author", "freeform")],
      owners,
      dependsOn: new Map([["representative", ["author"]]]),
    }),
  ];
  return inputs.flatMap((input) => {
    const built = buildStrategyDocument({ ...input, ...localeOption(locale) });
    return [
      ...built.errors.map((error) => `ERROR: ${error}`),
      ...built.warnings.map((warning) => `WARN: ${warning}`),
    ];
  });
}

function generationMessages(locale: OutputLocale): string[] {
  const options = localeOption(locale);
  const generate = (extra: Partial<Parameters<typeof generateStrategy>[0]> = {}) =>
    generateStrategy({
      repoRoot: root,
      schedulePath: join(root, "schedule"),
      catalogPath: join(root, "catalog"),
      timelinePath: join(root, "timeline"),
      projectId: "test",
      track: "demo",
      defaultOwner: "DEV",
      gateOwner: "PO",
      milestoneOwner: "PO",
      ...options,
      ...extra,
    });
  write("catalog/dct-other.yaml", dump(catalog("other", ["ordinary"])));
  const generated = generate();
  write("schedule/sch-strategy-other.yaml", generated.content);
  const candidate = dryRunStrategy({
    repoRoot: root,
    schedulePath: join(root, "schedule"),
    track: "demo",
    projectId: "elsewhere",
    content: generated.content,
    ...options,
  });
  rmSync(join(root, "schedule/sch-strategy-other.yaml"));
  const missingRoles = generate({ rolesPath: "absent-roles.yaml" });
  write(
    STRATEGY,
    dump(
      strategy({
        scope: {
          catalogs: [
            { id: "test:dct-demo", path: "/catalog/dct-demo.yaml" },
            { id: "test:dct-other", path: "/catalog/dct-other.yaml" },
          ],
          include_kinds: ["work"],
        },
        approach_rules: [],
      }),
    ),
  );
  const incomplete = generate({ rolesPath: "roles.yaml", gateOwner: "GHOST" });
  return [candidate, missingRoles, incomplete].flatMap((result) => [
    ...result.errors.map((error) => `ERROR: ${error}`),
    ...result.warnings.map((warning) => `WARN: ${warning}`),
  ]);
}

const MESSAGES: Record<string, (locale: OutputLocale) => string[]> = {
  scope: catalogScopeMessages,
  approach: approachMessages,
  document: documentMessages,
  generation: generationMessages,
};

// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("schedule output language", () => {
  it("keeps the Japanese documents and screen", async () => {
    const shown = await generateAndBuild();

    await expect(shown).toMatchFileSnapshot(`${GOLDEN}/ja-screen.snap`);
    await expect(generatedFiles()).toMatchFileSnapshot(`${GOLDEN}/ja-files.snap`);
  });

  it("does not follow kata_locale", async () => {
    setLocale(undefined, { kata_locale: "en" });
    await generateAndBuild();

    await expect(generatedFiles()).toMatchFileSnapshot(`${GOLDEN}/ja-files.snap`);
  });

  it("leaves no Japanese in English outside the agent instructions", async () => {
    setLocale("en");
    const shown = await generateAndBuild();

    expectNoJapanese(shown);
    expectNoJapaneseDocuments();
    await expect(shown).toMatchFileSnapshot(`${GOLDEN}/en-screen.snap`);
    await expect(generatedFiles()).toMatchFileSnapshot(`${GOLDEN}/en-files.snap`);
  });

  it.each(LOCALES)("names every profile, gate, pass and milestone in %s", async (locale) => {
    const built = buildAllProfiles(locale);

    expect(built.errors).toEqual([]);
    if (locale === "en") expectNoJapanese(dump(withoutAgentInstructions(built.doc)));
    await expect(dumpStrategy(built.doc)).toMatchFileSnapshot(`${GOLDEN}/${locale}-profiles.snap`);
  });

  it.each(LOCALES.flatMap((locale) => Object.keys(MESSAGES).map((name) => ({ locale, name }))))(
    "reports the $name errors and warnings in $locale",
    async ({ locale, name }) => {
      const text = `${MESSAGES[name]!(locale).join("\n").replaceAll(root, "<root>")}\n`;

      if (locale === "en") expectNoJapanese(text);
      await expect(text).toMatchFileSnapshot(`${GOLDEN}/${locale}-messages-${name}.snap`);
    },
  );

  it("shows the errors of the command in English", async () => {
    setLocale("en");

    const shown = await runSchedule(["strategy", "generate", "--track", "demo"]);

    expect(shown).toContain("ERROR: cannot determine the owner role of these deliverables");
    expect(shown).toMatch(/exit 1\n$/);
    expectNoJapanese(shown);
  });
});

describe("schedule documents read back under the other language", () => {
  it.each([
    { from: "ja", to: "en" },
    { from: "en", to: "ja" },
  ] as const)("regenerates $from documents in $to", async ({ from, to }) => {
    setLocale(from);
    await generateAndBuild();
    setLocale(to);
    await generateAndBuild();

    await expect(generatedFiles()).toMatchFileSnapshot(`${GOLDEN}/${to}-files.snap`);
  });

  it("keeps a handwritten title and dependency note when the language changes", async () => {
    await generateAndBuild();
    const document = load(read(STRATEGY)) as Record<string, unknown>;
    const [dependency] = document.cross_domain_dependencies as Array<Record<string, unknown>>;
    document.title = "手で付けた題名";
    dependency!.note = "手で書いた理由";
    write(STRATEGY, dump(document));
    setLocale("en");
    await generateAndBuild();

    const regenerated = load(read(STRATEGY)) as Record<string, unknown>;
    expect(regenerated.title).toBe("手で付けた題名");
    expect(regenerated.cross_domain_dependencies).toContainEqual(
      expect.objectContaining({ note: "手で書いた理由" }),
    );
  });

  it.each(LOCALES)("does not report a track built in %s as edited", async (locale) => {
    setLocale(locale);
    await generateAndBuild();
    const later = new Date(Date.now() + 5_000);
    utimesSync(join(root, TRACK), later, later);

    expect(findEditedGeneratedTracks(join(root, "schedule"), root)).toEqual([]);
  });

  it("reports a renamed completed task as edited", async () => {
    await generateAndBuild();
    write(TRACK, read(TRACK).replace(/name: .*(?=\n\s+duration_days: 0\.001)/, "name: Renamed"));
    const later = new Date(Date.now() + 5_000);
    utimesSync(join(root, TRACK), later, later);

    expect(findEditedGeneratedTracks(join(root, "schedule"), root)).toEqual([
      expect.objectContaining({ differences: [expect.stringMatching(/: name$/)] }),
    ]);
  });

  it.each([
    ["成果物カタログ（Launch）", "Launch"],
    ["Deliverables Catalog: Launch", "Launch"],
    ["Deliverables Catalog (Launch)", "Launch"],
    ["Launch documents", undefined],
    [undefined, undefined],
  ])("reads the artifact name from the catalog title %s", (title, expected) => {
    expect(artifactNameFromCatalogTitle(title)).toBe(expected);
  });
});
