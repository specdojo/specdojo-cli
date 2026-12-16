import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { splitTitleTags, normalizeTag } from "../tags.js";
import { type CollectedTests, collectedFilePath } from "./collected.js";
import { cbtFail, CbtInputError } from "./errors.js";
import type { InventoryMode, InventoryTest } from "./types.js";

// 対象のリポジトリの `vitest/node` のうち、収集に使う部分。版によって無いことがあるため、
// vitest の型に頼らず、使う前に有無を確かめる。
interface VitestError {
  message?: string;
}

interface VitestTest {
  type: "test";
  name: string;
  options: { mode?: string; retry?: number | { count?: number } };
  tags?: readonly string[];
  location?: { line: number };
  result(): { errors?: readonly VitestError[] };
}

interface VitestSuite {
  type: "suite";
  name: string;
  options: { mode?: string };
  children: Iterable<VitestSuite | VitestTest>;
  errors(): readonly VitestError[];
}

interface VitestModule {
  moduleId: string;
  project: VitestProject;
  children: Iterable<VitestSuite | VitestTest>;
  errors(): readonly VitestError[];
}

interface VitestProject {
  name: string;
  config: Record<string, unknown>;
}

interface VitestInstance {
  config: Record<string, unknown>;
  projects: readonly VitestProject[];
  collect(
    filters: string[],
    options: { staticParse: boolean },
  ): Promise<{
    testModules: readonly VitestModule[];
    unhandledErrors: readonly unknown[];
  }>;
  close(): Promise<void>;
}

interface VitestNodeApi {
  version?: string;
  createVitest?: (
    options: Record<string, unknown>,
    viteOverrides: Record<string, unknown>,
    vitestOptions: Record<string, unknown>,
  ) => Promise<VitestInstance>;
}

const ONLY_MESSAGE = "remove .only, because it keeps the other tests from running";
const MAX_SHOWN_ERRORS = 10;
// 設定に書くと、収集するテストが減る項目。
const NARROWING_CONFIG_KEYS = [
  "testNamePattern",
  "tagsFilter",
  "shard",
  "changed",
  "related",
  "project",
] as const;
const MODES: readonly InventoryMode[] = ["run", "skip", "todo"];

function errorMessage(error: unknown): string {
  const message =
    typeof error === "object" && error !== null && "message" in error ? error.message : error;
  return stripVTControlCharacters(String(message)).trim().split("\n")[0] || "unknown error";
}

async function loadVitest(cwd: string): Promise<Required<VitestNodeApi>> {
  let entry: string;
  try {
    entry = createRequire(path.join(cwd, "package.json")).resolve("vitest/node");
  } catch (error) {
    throw new CbtInputError(`cannot find vitest/node from ${cwd}; install vitest there`, {
      cause: error,
    });
  }
  const api = (await import(pathToFileURL(entry).href)) as VitestNodeApi;
  const { createVitest, version } = api;
  if (typeof createVitest !== "function" || typeof version !== "string") {
    cbtFail("vitest/node", `createVitest or version is missing (${version ?? "unknown version"})`);
  }
  return { createVitest, version };
}

function checkNotNarrowed(vitest: VitestInstance): void {
  for (const { config, label } of [
    { config: vitest.config, label: "the vitest config" },
    ...vitest.projects.map((project) => ({
      config: project.config,
      label: `the vitest project ${JSON.stringify(project.name)}`,
    })),
  ]) {
    for (const key of NARROWING_CONFIG_KEYS) {
      const value = config[key];
      if (value && !(Array.isArray(value) && value.length === 0)) {
        cbtFail(label, `test.${key} narrows the tests; remove it to collect every test`);
      }
    }
    // `.only` は収集の結果に残らないため、vitest 自身に誤りとして出させる。
    if (config.allowOnly !== false) cbtFail(label, "cannot turn off test.allowOnly");
  }
}

class ModuleReader {
  readonly tests: InventoryTest[] = [];
  readonly errors: string[] = [];

  constructor(
    private readonly file: string,
    private readonly project: string | null,
    private readonly version: string,
  ) {}

  read(children: Iterable<VitestSuite | VitestTest>, parents: string[]): void {
    for (const child of children) {
      const titlePath = [...parents, child.name];
      if (child.type === "suite") {
        this.addErrors(child.errors(), titlePath);
        this.checkOnly(child.options.mode, titlePath);
        this.read(child.children, titlePath);
      } else {
        this.addErrors(child.result().errors ?? [], titlePath);
        this.checkOnly(child.options.mode, titlePath);
        this.tests.push(this.inventoryTest(child, titlePath));
      }
    }
  }

  addErrors(errors: readonly VitestError[], titlePath: string[]): void {
    for (const error of errors) this.addError(errorMessage(error), titlePath);
  }

  private addError(message: string, titlePath: string[]): void {
    // vitest の文面は `--allowOnly` を渡すよう案内するが、収集では使えないため置き換える。
    const shown = message.includes("Unexpected .only modifier") ? ONLY_MESSAGE : message;
    this.errors.push(`${[this.file, ...titlePath].join(" > ")}: ${shown}`);
  }

  // 飛ばす describe の中の `.only` は、vitest が誤りにせず印だけを残す。
  private checkOnly(mode: string | undefined, titlePath: string[]): void {
    if (mode === "only") this.addError(ONLY_MESSAGE, titlePath);
  }

  private inventoryTest(test: VitestTest, titlePath: string[]): InventoryTest {
    const { tags } = test;
    if (!Array.isArray(tags)) {
      cbtFail(
        `vitest ${this.version}`,
        "does not report the tags of a test; use a version with test tags (4.1 or later)",
      );
    }
    const mode = MODES.find((known) => known === test.options.mode);
    if (mode === undefined && test.options.mode !== "only") {
      this.addError(`unknown mode ${String(test.options.mode)}`, titlePath);
    }
    const { retry } = test.options;
    return {
      file: this.file,
      titlePath,
      project: this.project,
      line: test.location?.line ?? null,
      mode: mode ?? "run",
      retry: typeof retry === "object" ? (retry.count ?? 0) : (retry ?? 0),
      // テスト名に埋め込んだ tag も、実行レポートの読取と同じく受け付ける。名前は変えない。
      tags: [
        ...new Set([
          ...tags.map((tag: string) => normalizeTag(tag)),
          ...titlePath.flatMap((title) => splitTitleTags(title).tags),
        ]),
      ],
    };
  }
}

async function readTests(
  vitest: VitestInstance,
  version: string,
  cwd: string,
  repositoryRoot: string,
): Promise<InventoryTest[]> {
  if (typeof vitest.collect !== "function") {
    cbtFail(`vitest ${version}`, "has no collect API");
  }
  checkNotNarrowed(vitest);
  // 静的な解析では表駆動（`it.each`）の複数行が 1 件になるため、テストのファイルを読み込ませる。
  const { testModules, unhandledErrors } = await vitest.collect([], { staticParse: false });
  const tests: InventoryTest[] = [];
  const errors = unhandledErrors.map(errorMessage);
  for (const module of testModules) {
    const reader = new ModuleReader(
      collectedFilePath(repositoryRoot, cwd, path.relative(cwd, module.moduleId), "vitest"),
      module.project.name || null,
      version,
    );
    reader.addErrors(module.errors(), []);
    reader.read(module.children, []);
    tests.push(...reader.tests);
    errors.push(...reader.errors);
  }
  if (errors.length > 0) {
    const rest = errors.length - MAX_SHOWN_ERRORS;
    cbtFail(
      "vitest could not collect every test",
      `${errors.slice(0, MAX_SHOWN_ERRORS).join("; ")}${rest > 0 ? `; and ${rest} more` : ""}`,
    );
  }
  return tests;
}

// cwd の vitest で、すべてのテストを絞り込まずに集める。テストの本体は流さないが、テストのファイル・
// setup・globalSetup は読み込む。
export async function collectVitestTests(
  cwd: string,
  configPath: string | null,
  repositoryRoot: string,
): Promise<CollectedTests> {
  if (configPath !== null && !existsSync(path.resolve(cwd, configPath))) {
    cbtFail(configPath, "cannot read the vitest config");
  }
  const { createVitest, version } = await loadVitest(cwd);
  // `vitest` のコマンドと同じ環境変数にする。設定がこれを見て分けることがあるため。
  process.env.TEST = "true";
  process.env.VITEST = "true";
  process.env.NODE_ENV ??= "test";
  // vitest は失敗を process.exitCode に書く。終了コードはこのコマンドが決める。
  const previousExitCode = process.exitCode;
  let vitest: VitestInstance | null = null;
  try {
    vitest = await createVitest(
      {
        root: cwd,
        ...(configPath === null ? {} : { config: path.resolve(cwd, configPath) }),
        watch: false,
        run: true,
        allowOnly: false,
        includeTaskLocation: true,
        coverage: { enabled: false },
        reporters: [],
      },
      {},
      { stdout: process.stderr, stderr: process.stderr },
    );
    const tests = await readTests(vitest, version, cwd, repositoryRoot);
    return { tool: { name: "vitest", version }, tests };
  } catch (error) {
    if (error instanceof CbtInputError) throw error;
    throw new CbtInputError(`vitest ${version}: ${errorMessage(error)}`, { cause: error });
  } finally {
    await vitest?.close();
    process.exitCode = previousExitCode;
  }
}
