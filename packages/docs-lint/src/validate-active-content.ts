#!/usr/bin/env node

import { readFileSync, statSync } from "node:fs";
import { findActiveContent, type ActiveContentKind } from "./active-content.js";
import { globFilesSync } from "./glob-files.js";
import { message } from "./messages.js";

const REASONS = {
  script: "activeContentScript",
  event: "activeContentEvent",
  javascript: "activeContentJavascript",
  vue: "activeContentVue",
} as const satisfies Record<ActiveContentKind, string>;

// A path given by a hook can contain glob characters, so an existing file is taken as it is.
function listFiles(pattern: string): string[] {
  if (statSync(pattern, { throwIfNoEntry: false })?.isFile()) return [pattern];
  return globFilesSync(pattern, { ignore: ["**/node_modules", "**/node_modules/**"] });
}

// Findings are warnings and never change the exit code. Only a check that could not run fails.
function main(args: string[]): number {
  const usage =
    "Usage: specdojo-docs-lint active-content [<Markdown path or glob> ...]\nDefault: 'docs/**/*.md'";
  if (args.includes("--help")) {
    console.log(usage);
    return 0;
  }
  if (args.some((arg) => arg.startsWith("--") && arg !== "--")) {
    console.error(usage);
    return 2;
  }
  const given = args.filter((arg) => arg !== "--");
  const patterns = given.length > 0 ? given : ["docs/**/*.md"];
  const matches = patterns.map((pattern) => ({ pattern, files: listFiles(pattern) }));
  const missing = matches.filter(({ files }) => files.length === 0).map(({ pattern }) => pattern);
  if (missing.length > 0) {
    console.error(message("activeContentNoTargets", { patterns: missing.join(", ") }));
    return 1;
  }

  const files = [...new Set(matches.flatMap((match) => match.files))].sort();
  let warnings = 0;
  for (const file of files) {
    for (const { kind, line, text } of findActiveContent(readFileSync(file, "utf8"))) {
      warnings += 1;
      const reason = message(REASONS[kind], { text });
      console.error(message("activeContentWarning", { file, line, reason }));
    }
  }
  console.log(message("activeContentSummary", { files: files.length, warnings }));
  return 0;
}

process.exitCode = main(process.argv.slice(2));
