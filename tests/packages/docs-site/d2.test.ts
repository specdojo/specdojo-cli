import { execFileSync } from "node:child_process";
import type * as ChildProcess from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertD2Version,
  D2_MISSING_SVG,
  d2SvgId,
  extractD2Blocks,
  renderD2,
} from "../../../packages/docs-site/src/d2.mjs";
import { generateD2Svgs } from "../../../packages/docs-site/src/gen-d2-svg.js";
import { d2SvgAutoGenerate } from "../../../packages/docs-site/.vitepress/d2-auto-generate.js";
import { mermaidAssets } from "../../../packages/docs-site/.vitepress/mermaid-assets.js";
import {
  createStagingSource,
  stagingSourcesSync,
} from "../../../packages/docs-site/.vitepress/staging-sources.js";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof ChildProcess>()),
  execFileSync: vi.fn(),
}));

const cli = vi.mocked(execFileSync);
let root: string;
let rootDir: string;
let outDir: string;
const valid = "a -> b";
const invalid = "a: {";

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "specdojo-d2-"));
  rootDir = path.join(root, "docs");
  outDir = path.join(root, "svg");
  mkdirSync(rootDir);
  cli.mockReset();
  cli.mockImplementation((_file, args, options) => {
    if (args?.[0] === "version") return "v0.9.0\n";
    if ((options as { input?: string })?.input === invalid) {
      throw Object.assign(new Error("exit 1"), { stderr: "-:1:4: unclosed map" });
    }
    return args?.[0] === "validate" ? "" : '<svg viewBox="0 0 100 80"></svg>';
  });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function document(code: string, file = "diagram.md"): string {
  const target = path.join(rootDir, file);
  writeFileSync(target, `# Diagram\n\n\`\`\`d2\n${code}\n\`\`\`\n`);
  return target;
}

describe("D2 Markdown and CLI", () => {
  it.each(["\n", "\r\n"])(
    "extracts nested, tilde and long fences with source lines (%j)",
    (eol) => {
      const source = [
        "---",
        "title: test",
        "---",
        "",
        "> ~~~d2 title",
        "> a -> b",
        "> ~~~",
        "",
        "- list",
        "",
        "  ````d2",
        "  c -> d",
        "  ````",
        "",
        "<!--",
        "```d2",
        "ignored",
        "```",
        "-->",
      ].join(eol);
      expect(extractD2Blocks(source, "source.md")).toEqual([
        { file: "source.md", line: 5, code: valid },
        { file: "source.md", line: 11, code: "c -> d" },
      ]);
      expect(extractD2Blocks("````markdown\n```d2\na -> b\n```\n````")).toEqual([]);
    },
  );

  it("uses ELK and matching cache IDs for trimmed sources", () => {
    expect(d2SvgId(valid)).toBe(d2SvgId(` ${valid}\n`));
    renderD2(valid);
    expect(cli).toHaveBeenCalledWith(
      "d2",
      expect.arrayContaining(["--layout", "elk", "-", "-"]),
      expect.objectContaining({ input: valid, timeout: 120_000 }),
    );
  });

  it("rejects a missing CLI, incompatible version and non-SVG output", () => {
    cli.mockImplementationOnce(() => {
      throw Object.assign(new Error("missing"), { code: "ENOENT" });
    });
    expect(assertD2Version).toThrow(/D2 CLI not found.*0\.9\.0.*PATH/);
    cli.mockReturnValueOnce("0.8.0");
    expect(assertD2Version).toThrow(/version mismatch/);
    cli.mockReturnValueOnce("not svg");
    expect(() => renderD2(valid)).toThrow(/did not produce SVG/);
  });
});

describe("D2 SVG generation", () => {
  it("writes valid SVG, reuses it and prunes only obsolete generated SVGs", () => {
    const file = document(valid);
    generateD2Svgs({ rootDir, outDir });
    expect(readFileSync(path.join(outDir, `${d2SvgId(valid)}.svg`), "utf8")).toContain("<svg");
    cli.mockClear();
    generateD2Svgs({ rootDir, outDir });
    expect(cli).toHaveBeenCalledTimes(1); // version is still checked with a warm cache
    writeFileSync(path.join(outDir, "user.svg"), "preserve");
    rmSync(file);
    generateD2Svgs({ rootDir, outDir });
    expect(readdirSync(outDir)).toEqual(["user.svg"]);
  });

  it("renders only the changed diagram and keeps the SVGs of unchanged diagrams", () => {
    document("a -> b", "first.md");
    const second = document("c -> d", "second.md");
    generateD2Svgs({ rootDir, outDir });
    cli.mockClear();

    writeFileSync(second, "```d2\nc -> e\n```\n");
    generateD2Svgs({ rootDir, outDir });

    const rendered = cli.mock.calls
      .filter(([, args]) => args?.[0] !== "version")
      .map(([, , options]) => (options as { input?: string }).input);
    expect(rendered).toEqual(["c -> e"]);
    expect(readdirSync(outDir).sort()).toEqual(
      [`${d2SvgId("a -> b")}.svg`, `${d2SvgId("c -> e")}.svg`].sort(),
    );
  });

  it("reports invalid diagrams with document and fence line, retries after correction", () => {
    const bad = document(invalid);
    document(valid, "valid.md");
    expect(() => generateD2Svgs({ rootDir, outDir })).toThrow(/diagram\.md:3 \[d2\].*unclosed map/);
    expect(readdirSync(outDir)).toEqual([`${d2SvgId(valid)}.svg`]);
    writeFileSync(bad, "```d2\nc -> d\n```\n");
    generateD2Svgs({ rootDir, outDir });
    expect(readdirSync(outDir)).toHaveLength(2);
  });

  it("fails on a missing CLI even when SVGs are already cached", () => {
    document(valid);
    generateD2Svgs({ rootDir, outDir });
    cli.mockImplementation(() => {
      throw Object.assign(new Error("missing"), { code: "ENOENT" });
    });
    expect(() => generateD2Svgs({ rootDir, outDir })).toThrow(/D2 CLI not found/);
  });

  it("ignores generated Markdown and builds the site staging tree", async () => {
    mkdirSync(path.join(rootDir, "generated"));
    document(invalid, "generated/invalid.md");
    generateD2Svgs({ rootDir, outDir });
    expect(cli).not.toHaveBeenCalled();
    document(valid);
    const plugin = d2SvgAutoGenerate({ rootDir, outDir, sources: [] });
    const build = plugin.buildStart;
    if (typeof build !== "function") throw new Error("build hook missing");
    await build.call({} as ThisParameterType<typeof build>, {} as Parameters<typeof build>[0]);
    expect(readdirSync(outDir)).toEqual([`${d2SvgId(valid)}.svg`]);
    document(invalid);
    expect(() =>
      build.call({} as ThisParameterType<typeof build>, {} as Parameters<typeof build>[0]),
    ).toThrow();
  });
});

describe("D2 in documents staged from another folder", () => {
  it("redraws the diagram after the edited, added or deleted document is staged", async () => {
    const sourceDir = path.join(root, "shop");
    mkdirSync(sourceDir);
    const sources = [
      createStagingSource({ sourceDir, destinationDir: path.join(rootDir, "shop") }),
    ];
    const listeners: Record<string, ((file: string) => void)[]> = {};
    const send = vi.fn();
    const server = {
      config: { logger: { error: vi.fn() } },
      watcher: {
        add: vi.fn(),
        on: (event: string, listener: (file: string) => void) => {
          (listeners[event] ??= []).push(listener);
        },
      },
      ws: { send },
    };
    for (const plugin of [
      stagingSourcesSync(sources),
      d2SvgAutoGenerate({ rootDir, outDir, sources }),
    ]) {
      const configure = plugin.configureServer;
      if (typeof configure !== "function") throw new Error("configureServer hook missing");
      await configure.call(undefined, server as unknown as Parameters<typeof configure>[0]);
    }
    const file = path.join(sourceDir, "diagram.md");
    const emit = (event: string): void => listeners[event].forEach((listener) => listener(file));

    writeFileSync(file, "```d2\na -> b\n```\n");
    emit("add");
    expect(readdirSync(outDir)).toEqual([`${d2SvgId("a -> b")}.svg`]);
    writeFileSync(file, "```d2\na -> c\n```\n");
    emit("change");
    expect(readdirSync(outDir)).toEqual([`${d2SvgId("a -> c")}.svg`]);
    rmSync(file);
    emit("unlink");
    expect(readdirSync(outDir)).toEqual([]);
    expect(send).toHaveBeenCalledTimes(3);
  });
});

describe("D2 without the CLI", () => {
  type Middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

  function missingCli() {
    cli.mockImplementation(() => {
      throw Object.assign(new Error("missing"), { code: "ENOENT" });
    });
  }

  /** vitepress の `command` で plugin を動かし、文書の変更と図の配信を呼べるようにする。 */
  async function site(command: "serve" | "build") {
    const cliState = { missing: false };
    const plugin = d2SvgAutoGenerate({
      rootDir,
      outDir,
      sources: [{ sourceDir: rootDir, accepts: () => true, syncFile: vi.fn() }],
      cliState,
    });
    const assets = mermaidAssets(outDir, "/", "d2", () =>
      cliState.missing ? D2_MISSING_SVG : undefined,
    );
    const { configResolved, buildStart, configureServer } = plugin;
    const serveAssets = assets.configureServer;
    if (
      typeof configResolved !== "function" ||
      typeof buildStart !== "function" ||
      typeof configureServer !== "function" ||
      typeof serveAssets !== "function"
    )
      throw new Error("plugin hooks missing");
    const logger = { warn: vi.fn(), error: vi.fn() };
    await configResolved.call(undefined, { command, build: {}, logger } as unknown as Parameters<
      typeof configResolved
    >[0]);
    const watcher: Record<string, (file: string) => void> = {};
    let middleware: Middleware = () => undefined;
    const server = {
      config: { logger },
      watcher: {
        add: vi.fn(),
        on: (event: string, handler: (file: string) => void) => (watcher[event] = handler),
      },
      ws: { send: vi.fn() },
      middlewares: { use: (handler: Middleware) => (middleware = handler) },
    } as unknown as Parameters<typeof configureServer>[0];
    await configureServer.call(undefined, server);
    await serveAssets.call(undefined, server);
    return {
      logger,
      start: () =>
        buildStart.call(
          {} as ThisParameterType<typeof buildStart>,
          {} as Parameters<typeof buildStart>[0],
        ),
      change: (file: string) => watcher.change(file),
      fetch: (code: string) => {
        const headers: Record<string, string> = {};
        const end = vi.fn();
        const next = vi.fn();
        const res = { setHeader: (name: string, value: string) => (headers[name] = value), end };
        middleware(
          { url: `/d2/${d2SvgId(code)}.svg` } as IncomingMessage,
          res as unknown as ServerResponse,
          next,
        );
        return { headers, body: end.mock.calls[0]?.[0]?.toString(), passed: next.mock.calls };
      },
    };
  }

  it("starts dev with an uncached placeholder and warns once, then draws after a restart", async () => {
    const file = document(valid);
    missingCli();
    const dev = await site("serve");

    await dev.start();
    dev.change(file);

    expect(dev.logger.warn).toHaveBeenCalledOnce();
    expect(dev.logger.warn.mock.calls[0][0]).toMatch(/D2 CLI not found[\s\S]*d2 v0\.9\.0/);
    expect(dev.logger.warn.mock.calls[0][0]).toContain("bash .devcontainer/install-d2.sh");
    expect(dev.logger.error).not.toHaveBeenCalled();
    expect(existsSync(outDir)).toBe(false);
    const placeholder = dev.fetch(valid);
    expect(placeholder.body).toContain("D2 CLI が無いため、この図を表示できません");
    expect(placeholder.headers).toEqual({
      "Content-Type": "image/svg+xml",
      "Cache-Control": "no-store",
    });

    cli.mockImplementation((_file, args) =>
      args?.[0] === "version" ? "0.9.0" : "<svg>drawn</svg>",
    );
    const restarted = await site("serve");
    await restarted.start();
    expect(restarted.logger.warn).not.toHaveBeenCalled();
    expect(restarted.fetch(valid).body).toBe("<svg>drawn</svg>");
    expect(restarted.fetch("x -> y").passed).toHaveLength(1);
  });

  it("still fails build without the CLI", async () => {
    document(valid);
    missingCli();
    const build = await site("build");
    expect(build.start).toThrow(/D2 CLI not found/);
    expect(build.fetch(valid).passed).toHaveLength(1);
  });

  it.each(["serve", "build"] as const)(
    "keeps failing %s for another version or invalid syntax",
    async (command) => {
      document(invalid);
      const broken = await site(command);
      expect(broken.start).toThrow(/diagram\.md:3 \[d2\].*unclosed map/);
      cli.mockReturnValue("0.8.0");
      const mismatched = await site(command);
      expect(mismatched.start).toThrow(/version mismatch/);
      expect(mismatched.fetch(invalid).passed).toHaveLength(1);
    },
  );
});

describe("D2 lint command", () => {
  async function lint() {
    return (await import(
      pathToFileURL(path.resolve("packages/docs-lint/src/lint-d2.mjs")).href
    )) as {
      lintD2: (
        patterns: string[],
        options: { cwd: string; stdout: (text: string) => void; stderr: (text: string) => void },
      ) => number;
    };
  }

  it("checks valid and invalid D2 via validate and returns a failing exit status", async () => {
    document(valid);
    document(invalid, "bad.md");
    const stdout = vi.fn();
    const stderr = vi.fn();
    const { lintD2 } = await lint();
    expect(lintD2(["*.md"], { cwd: rootDir, stdout, stderr })).toBe(1);
    expect(cli).toHaveBeenCalledWith(
      "d2",
      ["validate", "-"],
      expect.objectContaining({ input: valid }),
    );
    expect(stderr.mock.calls.flat().join("")).toContain("bad.md:3 [d2] 構文エラー");
    expect(stdout.mock.calls.flat().join("")).toContain("1 passed, 1 error");
    rmSync(path.join(rootDir, "bad.md"));
    expect(lintD2(["*.md"], { cwd: rootDir, stdout, stderr })).toBe(0);
  });

  it("fails for unmatched paths and reports an unavailable CLI as unchecked", async () => {
    const { lintD2 } = await lint();
    const stdout = vi.fn();
    const stderr = vi.fn();
    expect(lintD2(["missing.md"], { cwd: rootDir, stdout, stderr })).toBe(1);
    document(valid);
    cli.mockImplementation(() => {
      throw Object.assign(new Error("missing"), { code: "ENOENT" });
    });
    expect(lintD2(["*.md"], { cwd: rootDir, stdout, stderr })).toBe(1);
    expect(stderr.mock.calls.flat().join("")).toContain("未検査: D2 CLI not found");
  });
});
