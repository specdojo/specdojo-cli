import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { dump } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerCatalogCommands } from "../../../src/catalog/catalog.js";
import { registerDeliverableCommands } from "../../../src/deliverable/deliverable.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { maskRoot } from "../../helpers/mask-root.js";

// 成果物カタログの文書と画面の言語（PJR-67T3）。データはすべて ASCII にし、英語の設定で残る
// 日本語が CLI の固定の文だけになるようにする。
const GOLDEN = "../../fixtures/catalog-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const PROJECT = "docs/ja/projects/prj-0001";
const CATALOG = `${PROJECT}/catalog`;

let root: string;
let previousDirectory: string;
let previousExitCode: typeof process.exitCode;

beforeEach(() => {
  previousDirectory = process.cwd();
  previousExitCode = process.exitCode;
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-catalog-locale-")));
  vi.stubEnv("SPECDOJO_PROJECT", "");
});

afterEach(() => {
  process.chdir(previousDirectory);
  process.exitCode = previousExitCode;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

function setLocale(locale: OutputLocale | undefined, extra: Record<string, unknown> = {}): void {
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      ...extra,
      ...(locale ? { output_locale: locale } : {}),
      projects: {
        "prj-0001": {
          base_path: PROJECT,
          catalog_path: "catalog",
          repos: [{ name: "app", path: "../missing-app-checkout" }],
        },
      },
    }),
  );
}

function deliverable(localId: string, extra: Record<string, unknown> = {}) {
  return {
    local_id: localId,
    name: `Name ${localId}`,
    kind: "work",
    overview: `About ${localId}`,
    path: `${localId}.md`,
    rulebook: "not-needed",
    done_criteria: [{ text: "Covers totals", roles: ["QE"], viewpoint: "vp-content" }],
    ...extra,
  };
}

function catalog(domain: string, deliverables: unknown[], extra: Record<string, unknown> = {}) {
  return dump({
    id: `prj-0001:dct-${domain}`,
    type: "project",
    status: "draft",
    title: domain,
    project_id: "prj-0001",
    domain,
    base_path: "/docs/work",
    groups: [{ name: "Group", deliverables }],
    ...extra,
  });
}

function writeCatalogs(): void {
  write(
    `${CATALOG}/dct-index.yaml`,
    dump({
      id: "prj-0001:dct-index",
      type: "project",
      status: "draft",
      title: "Index",
      rulebook: "specdojo:dct-index-rulebook",
      project_id: "prj-0001",
      size: "small",
      groups: [
        {
          name: "Business",
          domains: ["cart", "data-flow"].map((domain) => ({
            domain,
            name: `The ${domain}`,
            overview: `About ${domain}`,
          })),
        },
      ],
    }),
  );
  write(
    `${CATALOG}/dct-data-flow.yaml`,
    catalog("data-flow", [deliverable("cdfd-cart", { path: "cdfd-cart.md" })]),
  );
  write("docs/work/cdfd-cart.md", "# Cart\n");
  write(
    `${CATALOG}/dct-cart.yaml`,
    catalog("cart", [
      deliverable("base"),
      deliverable("other"),
      deliverable("cart", {
        depends_on: ["base"],
        evidence_refs: [{ kind: "implementation", path: "src/index.ts", purpose: "Entry" }],
      }),
      deliverable("absent"),
      deliverable("remote", { path: "app:docs/remote.md" }),
    ]).replace("path: app:docs/remote.md", "path: /app-placeholder.md"),
  );
  write("src/index.ts", 'export * from "./cart.js";\n');
  const document = (id: string, basedOn: string[]): string =>
    `---\n${dump({ specdojo: { id: `prj-0001:${id}`, type: "project", status: "draft", based_on: basedOn } })}---\n\n# ${id}\n`;
  write("docs/work/base.md", document("base", []));
  write("docs/work/other.md", document("other", []));
  write("docs/work/cart.md", document("cart", ["base", "cart", "other", "unknown-doc"]));
}

const TEMPLATES = "docs/ja/specdojo/templates";

function catalogTemplate(name: string, domain: string, items: Record<string, unknown>[]): void {
  write(
    `${TEMPLATES}/${name}.yaml`,
    dump({
      id: `specdojo:${name}`,
      type: "template",
      status: "draft",
      title: name,
      rulebook: "specdojo:dct-rulebook",
      part_of: ["specdojo:dct-index-template"],
      domain,
      base_path: `/docs/${domain}`,
      groups: [{ deliverables: items.map((item) => ({ min_size: "small", ...item })) }],
    }),
  );
}

// 物理分割した domain。生成を止める理由をひととおり通す。
function writePlanProject(): void {
  catalogTemplate("dct-flow-a-template", "flow", [
    deliverable("fixed"),
    deliverable("doubled"),
    deliverable("big", { min_size: "large" }),
    deliverable("flow-_TERM_", { path: "flow-_OTHER_.md" }),
    deliverable("wrong-kind"),
  ]);
  catalogTemplate("dct-flow-b-template", "flow", [deliverable("doubled"), deliverable("dropped")]);
  write(
    `${CATALOG}/dct-index.yaml`,
    dump({ id: "prj-0001:dct-index", project_id: "prj-0001", size: "small", groups: [] }),
  );
  write(`${CATALOG}/dct-taken.yaml`, catalog("taken", [deliverable("fixed")]));
  const planned = (localId: string, templateLocalId: string, extra = {}) => ({
    local_id: localId,
    name: `Name ${localId}`,
    kind: "work",
    template_local_id: templateLocalId,
    evidence: ["docs/a.md"],
    rationale: "Described",
    confidence: "high",
    ...extra,
  });
  write(
    `${CATALOG}/plans/dct-plan-flow.yaml`,
    dump({
      id: "prj-0001:dct-plan-flow",
      type: "project",
      status: "draft",
      title: "Plan",
      rulebook: "none",
      schema_version: 1,
      project_id: "prj-0001",
      domain: "flow",
      template: { id: "specdojo:dct-flow-a-template", path: "x.yaml" },
      inputs: [{ kind: "data-flow", path: "docs/a.md" }],
      iteration_pattern: "pattern-b",
      deliverables: [
        planned("big", "big"),
        planned("flow-one", "flow-_TERM_"),
        planned("nowhere", "nowhere"),
        planned("wrong-kind", "wrong-kind", { kind: "control" }),
      ],
      exclusions: [
        { candidate: "Dropped", template_local_id: "dropped", reason: "Not needed" },
        { candidate: "Unknown", template_local_id: "unknown", reason: "Not needed" },
      ],
      open_questions: [
        {
          topic: "TERM",
          question: "Which?",
          blocking: true,
          reason: "Unclear",
          next_action: "Ask",
        },
        { topic: "NAME", question: "Name?", blocking: true, reason: "Unclear" },
      ],
      confidence: "low",
    }),
  );
}

// 手元に無いリポジトリの警告は設定の読み込みが 1 プロセスに 1 回だけ出すため、テストの順番で
// 変わらないように除く。
const CONFIG_WARNING_RE = /^WARN: projects\..*\n/gm;

// 画面の表示と終了コード。
async function run(
  args: string[],
  register: (program: Command) => void = registerCatalogCommands,
): Promise<string> {
  process.chdir(root);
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
    register(program);
    await program.parseAsync(args, { from: "user" });
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
  const output = maskRoot(
    maskRoot(shown.join("").replace(CONFIG_WARNING_RE, ""), root),
    dirname(root),
    "<tmp>",
  );
  return `$ ${args.join(" ")}\n${output}exit ${process.exitCode}\n`;
}

async function buildDocuments(): Promise<string> {
  const shown = await run(["catalog", "build"]);
  const generated = join(root, CATALOG, "generated");
  return [
    shown,
    ...readdirSync(generated)
      .sort()
      .map((name) => `===== ${name}\n${readFileSync(join(generated, name), "utf8")}`),
  ].join("\n");
}

function expectNoJapanese(text: string): void {
  expect(text.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
}

const SCREENS: Record<string, () => Promise<string>> = {
  documents: async () => {
    writeCatalogs();
    return buildDocuments();
  },
  validate: async () => {
    writeCatalogs();
    // 手元に無いリポジトリの文書を指す成果物は、build ではなく validate だけで調べる。
    const path = `${CATALOG}/dct-cart.yaml`;
    write(
      path,
      readFileSync(join(root, path), "utf8").replace("/app-placeholder.md", "app:docs/remote.md"),
    );
    return run(["catalog", "validate"]);
  },
  scaffold: async () => {
    writeCatalogs();
    write("docs/ja/specdojo/rulebooks/keep.md", "# keep\n");
    const shown = await run(
      ["deliverable", "scaffold", "--target", "prj-0001:absent"],
      registerDeliverableCommands,
    );
    return `${shown}\n${readFileSync(join(root, "docs/work/absent.md"), "utf8")}`;
  },
  "plan-skeleton": async () => {
    writeCatalogs();
    catalogTemplate("dct-data-flow-template", "data-flow", [deliverable("cdfd-_TERM_")]);
    const shown = await run(["catalog", "plan", "scaffold", "--domain", "data-flow"]);
    expect(shown).toContain("Created:");
    return `${shown}\n${readFileSync(join(root, CATALOG, "plans/dct-plan-data-flow.yaml"), "utf8")}`;
  },
  "plan-errors": async () => {
    writePlanProject();
    const generated = await run(["catalog", "scaffold", "--plan", "--domain", "flow"]);
    const conflict = await run(["catalog", "scaffold", "--plan", "--var", "TERM=x"]);
    return `${generated}\n${conflict}`;
  },
};

// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("catalog language", () => {
  it.each(Object.keys(SCREENS))("keeps the Japanese output (%s)", async (name) => {
    setLocale(undefined, name === "documents" ? { kata_locale: "en" } : {});

    await expect(await SCREENS[name]!()).toMatchFileSnapshot(`${GOLDEN}/ja-${name}.snap`);
  });

  it.each(Object.keys(SCREENS))("leaves no Japanese in English (%s)", async (name) => {
    setLocale("en");

    const output = await SCREENS[name]!();

    expectNoJapanese(output);
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en-${name}.snap`);
  });

  it.each([
    { from: "ja", to: "en" },
    { from: "en", to: "ja" },
  ] as const)("regenerates $from documents in $to", async ({ from, to }) => {
    setLocale(from);
    writeCatalogs();
    await buildDocuments();
    setLocale(to);

    await expect(await buildDocuments()).toMatchFileSnapshot(`${GOLDEN}/${to}-documents.snap`);
  });

  it("writes the agent instruction in the output language", async () => {
    writeCatalogs();
    setLocale(undefined);
    expect(await run(["catalog", "plan", "prompt", "--domain", "data-flow"])).toContain("判定手順");

    setLocale("en");
    const english = await run(["catalog", "plan", "prompt", "--domain", "data-flow"]);
    expect(english).toContain("How to decide");
    expectNoJapanese(english);
  });
});
