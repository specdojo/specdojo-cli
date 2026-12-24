import {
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
import { createProgram } from "../../../src/commands/cli-program.js";
import {
  ensureFreshDistBuild,
  evaluateDistFreshness,
  type BuildRunResult,
  type DistFreshnessResult,
} from "../../../src/shared/dist-freshness.js";
import { sharedTranslator } from "../../../src/shared/messages/index.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { loadConfig, registerConfigCommands } from "../../../src/shared/specdojo-config.js";
import { maskRoot } from "../../helpers/mask-root.js";

const GOLDEN = "../../fixtures/shared-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const VIEWPOINTS = "docs/pm-review-viewpoints.yaml";
const originalCwd = process.cwd();

let repo: string;

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-shared-locale-")));
  mkdirSync(join(repo, ".git"));
  process.chdir(repo);
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  rmSync(repo, { recursive: true, force: true });
});

function writeFile(path: string, text: string): string {
  const target = join(repo, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text, "utf8");
  return target;
}

function writeConfig(locale: OutputLocale | undefined, project: Record<string, unknown>): void {
  writeFile(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      ...(locale ? { output_locale: locale } : {}),
      current_project: "prj-0001",
      projects: { "prj-0001": { base_path: "docs/ja/projects/prj-0001", ...project } },
    }),
  );
}

function japaneseLines(text: string): string[] {
  return text.split("\n").filter((line) => JAPANESE_RE.test(line));
}

function errorMessage(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return maskRoot((error as Error).message, repo);
  }
  throw new Error("expected an error");
}

/** `config init` と `config scaffold --viewpoints` の画面の表示と、書いた文書。 */
async function configDocuments(locale: OutputLocale | undefined): Promise<string> {
  writeConfig(locale, { viewpoints_path: `../../../../${VIEWPOINTS}` });
  const shown: string[] = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    shown.push(String(chunk));
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
  for (const args of [["init"], ["scaffold", "--viewpoints"]]) {
    const program = new Command();
    registerConfigCommands(program);
    await program.parseAsync(["config", ...args], { from: "user" });
  }
  return [
    maskRoot(shown.join(""), repo),
    ...[".gitignore", ".gitattributes", VIEWPOINTS].map((path) =>
      readFileSync(join(repo, path), "utf8"),
    ),
  ].join("\n");
}

/** 共有の設定と手元の設定に残った `register_sync` のエラー。 */
function registerSyncErrors(locale: OutputLocale | undefined): string {
  const legacy = { register_sync: { enabled: true, branch: "old" } };
  writeConfig(locale, legacy);
  const shared = errorMessage(() => loadConfig(repo));
  writeConfig(locale, {});
  writeFile(
    ".specdojo/specdojo.local.config.json",
    JSON.stringify({ projects: { "prj-0001": legacy } }),
  );
  return `${shared}\n${errorMessage(() => loadConfig(repo))}`;
}

function distMessages(locale: OutputLocale | undefined): string {
  const stale: DistFreshnessResult = {
    status: "stale",
    packageRoot: "/repo",
    newestSourcePath: "/repo/src/a.ts",
    newestDistPath: "/repo/dist/a.js",
  };
  const results: DistFreshnessResult[] = [
    stale,
    { ...stale, buildFailed: true },
    { ...stale, status: "no-dist-output" },
  ];
  const decisions = results.flatMap((result) =>
    ["exec", "catalog"].map((command) => {
      const decision = evaluateDistFreshness(result, ["node", "specdojo.js", command], {}, locale);
      return `${decision.action}: ${"message" in decision ? decision.message : ""}`;
    }),
  );

  const source = writeFile("src/a.ts", "export {};\n");
  const rebuild = (run: BuildRunResult): string =>
    ensureFreshDistBuild(repo, () => run, locale).message ?? "";
  const rebuilds = [rebuild({ status: 0 })];
  mkdirSync(join(repo, "node_modules/typescript"), { recursive: true });
  rebuilds.push(rebuild({ status: 0 }));
  utimesSync(writeFile("dist/a.js", "export {};\n"), 1000, 1000);
  utimesSync(source, 2000, 2000);
  rebuilds.push(
    rebuild({ status: 0 }),
    rebuild({ status: 2 }),
    rebuild({ status: null }),
    rebuild({ status: null, error: "ENOENT" }),
  );
  return `${[...decisions, ...rebuilds].join("\n")}\n`;
}

// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("shared text language", () => {
  it.each([undefined, "ja" as const])("keeps the Japanese text (%s)", async (locale) => {
    await expect(await configDocuments(locale)).toMatchFileSnapshot(`${GOLDEN}/ja-config.snap`);
    await expect(registerSyncErrors(locale)).toMatchFileSnapshot(`${GOLDEN}/ja-register-sync.snap`);
    await expect(distMessages(locale)).toMatchFileSnapshot(`${GOLDEN}/ja-dist-freshness.snap`);
    expect(sharedTranslator(locale)("package.unreadableVersion", { path: "a" })).toBe(
      "version を読み取れません: a",
    );
  });

  it("leaves no Japanese in English", async () => {
    const documents = await configDocuments("en");
    const errors = registerSyncErrors("en");
    const dist = distMessages("en");

    expect(japaneseLines([documents, errors, dist].join("\n"))).toEqual([]);
    expect(documents).toContain("# Dependencies and specdojo outputs");
    expect(documents).toContain("# Normalize line endings");
    expect(documents).toContain("title: Review Viewpoints\n");
    expect(
      errors.match(/For the steps, see .* in https:\/\/docs\.specdojo\.org\/en\//gu),
    ).toHaveLength(2);
    expect(dist).toContain(
      "block: specdojo: stopped: the dist build is out of date: src is newer than dist (src: src/a.ts, dist: dist/a.js). ",
    );
    expect(dist).toContain("\nrebuilt dist because dist/ does not exist\n");
  });

  it("does not add the same Git settings again after the language changes", async () => {
    await configDocuments(undefined);
    const before = [".gitignore", ".gitattributes"].map((path) =>
      readFileSync(join(repo, path), "utf8"),
    );

    await configDocuments("en");

    expect(
      [".gitignore", ".gitattributes"].map((path) => readFileSync(join(repo, path), "utf8")),
    ).toEqual(before);
  });
});

describe("command help", () => {
  it("is English in every setting except the names of ticket sections and columns", () => {
    writeConfig(undefined, {});
    const help = (command: Command): string =>
      [command.helpInformation(), ...command.commands.map(help)].join("\n");
    // 個票は日本語の雛形から作るため、`register update` の説明は章と列の名前をそのまま示す。
    const ticketNames = /完了条件|作業内容|作業|担当|状態|メモ/gu;

    expect(japaneseLines(help(createProgram()).replaceAll(ticketNames, "<name>"))).toEqual([]);
  });
});
