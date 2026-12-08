// D2 の構文を `d2 validate` で検査する。期待する d2 の版は d2-version.mjs が唯一の定義。
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { D2_VERSION } from "./d2-version.mjs";
import { globMarkdownFiles } from "./glob-markdown-files.mjs";

const require = createRequire(import.meta.url);
const MarkdownIt = require("markdown-it");
const parser = new MarkdownIt({ html: true });

export function extractD2Blocks(markdown, file = "") {
  // Keep original source line numbers while hiding YAML frontmatter from Markdown.
  const source = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u, (value) =>
    value.replace(/[^\n]/gu, ""),
  );
  return parser
    .parse(source, {})
    .filter((token) => token.type === "fence" && token.info.trim().split(/\s/u)[0] === "d2")
    .map((token) => ({ file, line: token.map[0] + 1, code: token.content.trim() }));
}

function runD2(args, input) {
  try {
    return execFileSync("d2", args, {
      input,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
      timeout: 120_000,
      maxBuffer: 32 * 1024 * 1024,
    });
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`D2 CLI not found: install d2 v${D2_VERSION} and add it to PATH.`, {
        cause: error,
      });
    }
    throw new Error(error.stderr?.toString().trim() || error.message, { cause: error });
  }
}

export function assertD2Version() {
  const actual = runD2(["version"]).trim().replace(/^v/u, "");
  if (actual !== D2_VERSION) {
    throw new Error(
      `D2 CLI version mismatch: expected ${D2_VERSION}, got ${actual}. Install d2 v${D2_VERSION}.`,
    );
  }
}

export function validateD2(code) {
  runD2(["validate", "-"], code);
}

export function lintD2(
  patterns,
  {
    cwd = process.cwd(),
    stdout = (text) => process.stdout.write(text),
    stderr = (text) => process.stderr.write(text),
  } = {},
) {
  try {
    const files = [
      ...new Set(
        patterns.flatMap((pattern) => {
          const matches = globMarkdownFiles(pattern, cwd);
          if (matches.length === 0) throw new Error(`No Markdown files matched: ${pattern}`);
          return matches;
        }),
      ),
    ].sort();
    const blocks = files.flatMap((file) =>
      extractD2Blocks(readFileSync(path.resolve(cwd, file), "utf8"), file),
    );
    if (blocks.length > 0) assertD2Version();
    const version = blocks.length > 0 ? D2_VERSION : "not loaded (no diagrams)";
    let failed = 0;
    for (const block of blocks) {
      try {
        validateD2(block.code);
      } catch (error) {
        failed++;
        stderr(`${block.file}:${block.line} [d2] 構文エラー (fence line): ${error.message}\n`);
      }
    }
    stdout(
      `[d2 ${version}] ${files.length} file(s), ${blocks.length} diagram(s), ${blocks.length - failed} passed, ${failed} error\n`,
    );
    return failed > 0 ? 1 : 0;
  } catch (error) {
    stderr(`[d2] 未検査: ${error.message}\n`);
    return 1;
  }
}

export function runD2Command(args) {
  if (args.includes("--help")) {
    console.log(
      "Usage: specdojo-docs-lint d2 [<Markdown path or glob> ...]\nDefault: 'docs/**/*.md'",
    );
    return 0;
  }
  return lintD2(args.length > 0 ? args : ["docs/**/*.md"]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runD2Command(process.argv.slice(2));
}
