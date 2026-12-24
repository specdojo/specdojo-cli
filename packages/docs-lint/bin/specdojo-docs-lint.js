#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const commands = new Map([
  ["yaml-schema", "validate-yaml-schema.ts"],
  ["rulebook-schema-enums", "validate-rulebook-schema-enums.ts"],
  ["history-links", "validate-history-links.ts"],
  ["md-content", "validate-md-content.ts"],
  ["glossary-references", "validate-glossary-references.ts"],
  ["translation-structure", "validate-translation-structure.ts"],
  ["active-content", "validate-active-content.ts"],
]);

const plainCommands = new Map([
  ["changed", "lint-changed.mjs"],
  ["mermaid", "lint-mermaid.mjs"],
  ["d2", "lint-d2.mjs"],
]);

function usage() {
  console.log(`Usage: specdojo-docs-lint <command> [options]

Commands:
  yaml-schema             Validate YAML or JSON files against SpecDojo schemas
  rulebook-schema-enums   Check ready rulebooks for schema enum coverage
  history-links           Reject rename-fragile Markdown links in history files
  md-content              Validate Markdown content against a content schema
  glossary-references     Validate term ID references and uniqueness in glossary files
  translation-structure   Compare translations with their source documents
  active-content [paths...]  Warn about scripts and Vue expressions that run on the docs site
  changed <md|fm>         Run markdownlint or frontmatter lint on changed Markdown files only
  mermaid [paths...]      Check Mermaid syntax in Markdown (no browser needed)
  d2 [paths...]           Check D2 syntax in Markdown with the d2 CLI
  markdownlint           Run markdownlint-cli from this package
  remark                  Run remark-cli from this package`);
}

function run(executable, args, env = process.env) {
  const result = spawnSync(executable, args, {
    cwd: process.cwd(),
    env,
    stdio: "inherit",
  });
  if (result.error) {
    console.error(`specdojo-docs-lint: ${result.error.message}`);
    return 1;
  }
  if (result.signal) {
    console.error(`specdojo-docs-lint: child process terminated by ${result.signal}`);
    return 1;
  }
  return result.status ?? 1;
}

function* packageDirectories() {
  for (let directory = packageRoot; ; directory = path.dirname(directory)) {
    yield directory;
    if (path.dirname(directory) === directory) break;
  }
  // Keep ordinary installs first. External linked worktrees cannot reach the main
  // checkout's node_modules by walking their parents (PJR-NTWB uses the same fallback).
  const mainRoot = mainWorktreeRoot();
  if (mainRoot) yield mainRoot;
}

// Run a dependency's CLI with this Node instead of through node_modules/.bin, whose Windows
// shims (.cmd) cannot be spawned without a shell.
function packageBin(packageName, binName) {
  for (const directory of packageDirectories()) {
    const manifestPath = path.join(directory, "node_modules", packageName, "package.json");
    if (existsSync(manifestPath)) {
      const { bin } = JSON.parse(readFileSync(manifestPath, "utf8"));
      const relativeBin = typeof bin === "string" ? bin : bin?.[binName];
      if (!relativeBin) throw new Error(`${packageName} does not declare the ${binName} command`);
      return path.join(path.dirname(manifestPath), relativeBin);
    }
  }
  throw new Error(`${packageName} is not installed (needed for ${binName})`);
}

function mainWorktreeRoot() {
  const env = { ...process.env };
  // A hook may export paths relative to its own cwd. Resolve the repository that
  // contains this package, independent of those paths or an invoking repository.
  for (const name of [
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_COMMON_DIR",
    "GIT_DIR",
    "GIT_GRAFT_FILE",
    "GIT_IMPLICIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_NAMESPACE",
    "GIT_NO_REPLACE_OBJECTS",
    "GIT_OBJECT_DIRECTORY",
    "GIT_PREFIX",
    "GIT_QUARANTINE_PATH",
    "GIT_REPLACE_REF_BASE",
    "GIT_SHALLOW_FILE",
    "GIT_WORK_TREE",
  ]) {
    delete env[name];
  }
  const result = spawnSync("git", ["rev-parse", "--git-common-dir"], {
    cwd: packageRoot,
    env,
    encoding: "utf8",
  });
  if (result.error || result.status !== 0 || !result.stdout.trim()) return undefined;
  const commonDir = path.resolve(packageRoot, result.stdout.trim());
  // Bare repositories and separate git directories do not identify a main checkout.
  return path.basename(commonDir) === ".git" ? path.dirname(commonDir) : undefined;
}

const [command, ...args] = process.argv.slice(2);
if (command === "--help" || command === "-h") {
  usage();
} else if (plainCommands.has(command)) {
  // Plain JS subcommands run without tsx.
  process.exitCode = run(process.execPath, [
    path.join(packageRoot, "src", plainCommands.get(command)),
    ...args,
  ]);
} else if (commands.has(command)) {
  process.exitCode = run(process.execPath, [
    "--import",
    // --import takes a URL; a Windows absolute path would be read as the scheme "c:".
    pathToFileURL(require.resolve("tsx")).href,
    path.join(packageRoot, "src", commands.get(command)),
    ...args,
  ]);
} else if (command === "markdownlint" || command === "remark") {
  const executableDirectory = path.join(packageRoot, "node_modules", ".bin");
  const env = {
    ...process.env,
    PATH: [executableDirectory, process.env.PATH].filter(Boolean).join(path.delimiter),
  };
  if (command === "markdownlint") {
    args.unshift(
      "-r",
      path.join(packageRoot, "src", "markdownlint-rule-no-chinese-glyphs.cjs"),
      "-r",
      path.join(packageRoot, "src", "markdownlint-rule-no-trailing-attribute-braces.cjs"),
      "-r",
      path.join(packageRoot, "src", "markdownlint-rule-no-unbalanced-html-tags.cjs"),
    );
  } else if (command === "remark") {
    if (!args.includes("--silently-ignore")) {
      args.unshift("--silently-ignore");
    }
  }
  const packageName = command === "markdownlint" ? "markdownlint-cli" : "remark-cli";
  process.exitCode = run(process.execPath, [packageBin(packageName, command), ...args], env);
} else {
  usage();
  process.exitCode = 1;
}
