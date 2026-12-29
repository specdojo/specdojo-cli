#!/usr/bin/env node
// pre-commit の test の入口。型の文書（docs/<ja|en>/specdojo/<種類>/）だけの commit では、その種類の文書を
// 読むテストだけを流し、それ以外の commit では全件を流す。
// 使い方: node --import tsx tools/test-for-commit.mjs [--list]
//
// 読むテストの一覧は持たず、commit のたびにコードから求める。新しいテストを足しても一覧の書き漏れが起きない。
// 求め方は次の 2 つの和で、どちらも選びすぎる側に倒す（選びすぎは時間だけの損）。
//   1. 文書の置き場所を表す文字列を持つ関数・定数へ、テストから参照をたどって届くもの。
//      ファイル単位の依存では、共通の部品を通じて 8 割以上のテストが当たるため、宣言の単位でたどる。
//   2. 文書のディレクトリを列挙するもの（src/exec/source-scans.ts の見分け方）。
// パスの組み立て方によっては見落としうる。CI・check:release は全件のままなので、そこで見つかる。
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { packageBin } from "./hook-tool.mjs";

const entryPath = fileURLToPath(import.meta.url);
const repositoryRoot = path.dirname(path.dirname(entryPath));

/** 絞り込みの対象になる文書の種類（`docs/<ja|en>/specdojo/` の直下のディレクトリ）。 */
const DOCUMENT_KINDS = [
  "defaults",
  "exec-templates",
  "guides",
  "philosophy",
  "recipes",
  "references",
  "rulebooks",
  "samples",
  "standards",
  "templates",
];

const DOCUMENT_PATH = new RegExp(
  `^docs/(?:ja|en)/specdojo/(${DOCUMENT_KINDS.join("|")})/.+\\.(?:md|yaml|yml)$`,
);

/** 種類を 1 つに決められない読み方（`docs/ja/specdojo` の全体、種類が変数のパス）の印。 */
const ANY_KIND = "*";

/**
 * 呼び出し側が渡したパスを振り分けるだけの宣言。種類の名前は持つが、どの文書を読むかは呼び出し側の
 * 文字列で決まる。数えると、schema だけを読むテストまで当たる。
 */
export const PATH_ROUTING_DECLARATIONS = {
  "src/shared/template-resolution.ts": [
    "LOCALIZED_KATA_DIRS",
    "WORKING_RESOURCE_DIRS",
    "CLI_PAIRED_RESOURCE_DIRS",
    "OUTPUT_RESOURCE_DIRS",
    "DEFAULT_LOCALE_PREFIX",
    "normalizedResourcePath",
    "hasSpecdojoWorkingKata",
    "kataLocaleVariantPath",
    "resolveOutputResourceIfExists",
  ],
};

/**
 * commit の変更から、流す範囲を決める。`kinds` は変わった文書の種類。
 * 変更が分からないときと、型の文書でないファイルが 1 つでもあるときは全件にする。
 */
export function classifyChanges(changedPaths) {
  if (changedPaths.length === 0) return { mode: "full", reason: "no staged change was found" };
  const kinds = new Set();
  for (const file of changedPaths) {
    const match = DOCUMENT_PATH.exec(file);
    if (!match) return { mode: "full", reason: `not a kata document: ${file}` };
    kinds.add(match[1]);
  }
  return { mode: "documents", kinds: [...kinds].sort() };
}

const PLACEHOLDER = "${}";

/** 式が表す文字列。変数の部分は PLACEHOLDER に置き換える。文字列でなければ undefined。 */
function stringValue(node) {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return (
      node.head.text + node.templateSpans.map((span) => PLACEHOLDER + span.literal.text).join("")
    );
  }
  return undefined;
}

const LOCALE = String.raw`(?:ja|en|\*\*?|<[^>]*>|\$\{\})`;
/** `docs/en/**` や `join(process.cwd(), "docs")` のように、型の文書を含む範囲を指す書き方。 */
const WIDE_PATH = new RegExp(
  String.raw`^\$\{\}/docs/?$|(?:^|[^\w-])docs/(?:\*|${LOCALE}(?:/?$|/\*|/\$\{\}))`,
);
const KATA_PATH = new RegExp(
  String.raw`(?:^|[^\w-])docs/${LOCALE}/specdojo(?![\w-])(?:/([^/\s"'\x60]*))?`,
  "g",
);

/** 文字列が指す文書の種類（文書の置き場所でなければ空）。 */
function documentKindsOf(value) {
  if (WIDE_PATH.test(value)) return [ANY_KIND];
  return [...value.matchAll(KATA_PATH)].flatMap(([, directory]) => {
    if (DOCUMENT_KINDS.includes(directory)) return [directory];
    return directory === "schemas" || directory === "trash" ? [] : [ANY_KIND];
  });
}

function isRelative(specifier) {
  return specifier.startsWith("./") || specifier.startsWith("../");
}

const LAUNCHED_PATH =
  /(?:^|[\s/])((?:src|tools|packages|dist)\/[\w./-]+\.(?:ts|mts|js|mjs|cjs))(?!\w)/g;

/** 子プロセスで起動しうるファイル。ビルド済みの `dist/x.js` は `src/x.ts` とみなす。 */
function launchedFiles(value) {
  return [...value.matchAll(LAUNCHED_PATH)].map(([, file]) =>
    file.startsWith("dist/") ? `src/${file.slice(5).replace(/\.js$/, ".ts")}` : file,
  );
}

/** 1 つの宣言（または最上位の文）が参照する名前・読み込むモジュール・起動するファイル・文書の種類。 */
function inspectDeclaration(root) {
  const names = new Set();
  const modules = new Set();
  const launched = new Set();
  const kinds = new Set();
  const addPath = (value) => {
    for (const kind of documentKindsOf(value)) kinds.add(kind);
    for (const file of launchedFiles(value)) launched.add(file);
  };
  const visit = (node, parent) => {
    // 型は実行時に消える。
    if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return;
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    if (ts.isIdentifier(node)) {
      const isMember =
        parent !== undefined &&
        (ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent)) &&
        parent.name === node;
      if (!isMember) names.add(node.text);
      return;
    }
    const value = stringValue(node);
    if (value !== undefined) addPath(value);
    if (ts.isPropertyAssignment(node)) {
      const item = stringValue(node.initializer);
      if (DOCUMENT_KINDS.includes(item)) kinds.add(item);
    }
    const isArray = ts.isArrayLiteralExpression(node);
    if (isArray || ts.isCallExpression(node)) {
      const values = (isArray ? node.elements : node.arguments).map(stringValue);
      // `join(root, "docs", locale, "specdojo", "templates")` のように分けた書き方。
      if (values.length > 1 && values.some((item) => item !== undefined)) {
        addPath(values.map((item) => item ?? PLACEHOLDER).join("/"));
      }
      // 種類の名前だけを渡す・並べる書き方。後ろに文字列が続く `join(root, "templates", "claude")` は、
      // 配布用の `templates/` を指すので数えない。
      values.forEach((item, index) => {
        if (!DOCUMENT_KINDS.includes(item)) return;
        if (isArray || values[index + 1] === undefined) kinds.add(item);
      });
      if (!isArray && values[0] !== undefined && isRelative(values[0])) {
        const callee = node.expression;
        const loadsModule =
          callee.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(callee) && callee.text === "require") ||
          (ts.isPropertyAccessExpression(callee) && callee.name.text === "importActual");
        if (loadsModule) modules.add(values[0]);
      }
    }
    ts.forEachChild(node, (child) => visit(child, node));
  };
  visit(root, undefined);
  return { names, modules, launched, kinds };
}

function bindingNames(name) {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((element) =>
    ts.isOmittedExpression(element) ? [] : bindingNames(element.name),
  );
}

/** 最上位で実行される文（宣言でないもの）をまとめる名前。 */
const TOP_LEVEL = "<top>";
/** モジュールの全体を指す名前。 */
const WHOLE_MODULE = "<all>";

function hasDefaultModifier(statement) {
  return (
    statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword) ?? false
  );
}

/** モジュールを、宣言・読み込み・再公開に分ける。 */
function parseModule(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false);
  const declarations = new Map();
  const imports = new Map();
  const exports = new Map();
  const wildcardExports = [];
  const sideEffectImports = [];
  const declare = (name, node) => {
    declarations.set(name, [...(declarations.get(name) ?? []), inspectDeclaration(node)]);
  };
  const addImport = ({ importClause: clause, moduleSpecifier }) => {
    const from = moduleSpecifier.text;
    if (!isRelative(from) || clause?.isTypeOnly) return;
    if (!clause) sideEffectImports.push(from);
    if (clause?.name) imports.set(clause.name.text, { from, name: "default" });
    const bindings = clause?.namedBindings;
    if (!bindings) return;
    if (ts.isNamespaceImport(bindings)) {
      imports.set(bindings.name.text, { from, name: WHOLE_MODULE });
      return;
    }
    for (const element of bindings.elements) {
      if (element.isTypeOnly) continue;
      const name = (element.propertyName ?? element.name).text;
      imports.set(element.name.text, { from, name });
    }
  };
  const addExport = ({ exportClause: clause, moduleSpecifier, isTypeOnly }) => {
    const from = moduleSpecifier?.text;
    if (isTypeOnly || (from && !isRelative(from))) return;
    if (!clause) wildcardExports.push(from);
    else if (ts.isNamespaceExport(clause)) {
      exports.set(clause.name.text, { from, name: WHOLE_MODULE });
    } else {
      for (const element of clause.elements) {
        const name = (element.propertyName ?? element.name).text;
        exports.set(element.name.text, { from, name });
      }
    }
  };
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) addImport(statement);
    else if (ts.isExportDeclaration(statement)) addExport(statement);
    else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        for (const name of bindingNames(declaration.name)) declare(name, declaration);
      }
    } else if (
      ts.isFunctionDeclaration(statement) ||
      ts.isClassDeclaration(statement) ||
      ts.isEnumDeclaration(statement)
    ) {
      const name = statement.name?.text ?? "default";
      declare(name, statement);
      if (name !== "default" && hasDefaultModifier(statement)) exports.set("default", { name });
    } else {
      declare(ts.isExportAssignment(statement) ? "default" : TOP_LEVEL, statement);
    }
  }
  return { declarations, imports, exports, wildcardExports, sideEffectImports };
}

function resolveModule(root, fromFile, specifier) {
  const joined = path.posix.join(path.posix.dirname(fromFile), specifier);
  if (joined.startsWith("../")) return undefined;
  const candidates = [
    joined.replace(/\.js$/, ".ts"),
    joined.replace(/\.mjs$/, ".mts"),
    joined,
    `${joined}.ts`,
    `${joined}/index.ts`,
  ];
  return candidates.find(
    (file) => /\.(?:ts|mts|js|mjs|cjs)$/.test(file) && existsSync(path.join(root, file)),
  );
}

/** テストファイルごとに、読みうる文書の種類を求める（読まないテストは含めない）。 */
export function documentKindsByTest(root, tests) {
  const modules = new Map();
  const moduleOf = (file) => {
    let module = modules.get(file);
    if (!module) {
      module = parseModule(file, readFileSync(path.join(root, file), "utf8"));
      modules.set(file, module);
    }
    return module;
  };

  // 宣言 1 つから直接たどれる先と、その宣言が持つ文書の種類。
  const inspect = (file, name) => {
    const module = moduleOf(file);
    const next = [];
    const linkTo = (from, target) => {
      const resolved = resolveModule(root, file, from);
      if (resolved) next.push([resolved, target]);
    };
    const linkToName = (used) => {
      if (module.declarations.has(used)) next.push([file, used]);
      else if (module.imports.has(used)) {
        const imported = module.imports.get(used);
        linkTo(imported.from, imported.name);
      }
    };
    if (name === WHOLE_MODULE) {
      for (const used of [...module.declarations.keys(), ...module.exports.keys()]) {
        next.push([file, used]);
      }
      for (const from of [...module.wildcardExports, ...module.sideEffectImports]) {
        linkTo(from, WHOLE_MODULE);
      }
      return { next, kinds: [] };
    }
    const declarations = module.declarations.get(name);
    if (declarations) {
      for (const declaration of declarations) {
        for (const from of declaration.modules) linkTo(from, WHOLE_MODULE);
        // src が起動する CLI はたどらない。起動を差し替える単体テストまで、CLI の全体に届いてしまう。
        const launched = file.startsWith("src/") ? [] : declaration.launched;
        for (const target of launched) {
          if (existsSync(path.join(root, target))) next.push([target, WHOLE_MODULE]);
        }
        for (const used of declaration.names) if (used !== name) linkToName(used);
      }
      const isRouting = PATH_ROUTING_DECLARATIONS[file]?.includes(name) ?? false;
      return { next, kinds: isRouting ? [] : declarations.flatMap(({ kinds }) => [...kinds]) };
    }
    const exported = module.exports.get(name);
    if (exported?.from) linkTo(exported.from, exported.name);
    else if (exported) linkToName(exported.name);
    else for (const from of module.wildcardExports) linkTo(from, name);
    return { next, kinds: [] };
  };
  const steps = new Map();
  const stepOf = (key, target) => {
    let step = steps.get(key);
    if (!step) {
      step = inspect(...target);
      steps.set(key, step);
    }
    return step;
  };

  const result = new Map();
  for (const test of tests) {
    const kinds = new Set();
    const seen = new Set();
    const queue = [[test, WHOLE_MODULE]];
    while (queue.length > 0) {
      const target = queue.pop();
      const key = target.join("#");
      if (seen.has(key)) continue;
      seen.add(key);
      const step = stepOf(key, target);
      for (const kind of step.kinds) kinds.add(kind);
      queue.push(...step.next);
    }
    if (kinds.size > 0) result.set(test, kinds);
  }
  return result;
}

/** 変わった文書を読みうるテストを選ぶ。 */
export async function selectTests(root, changedPaths) {
  const change = classifyChanges(changedPaths);
  if (change.mode === "full") return change;
  const { buildTestDependencyGraph } = await import("../src/exec/related-tests.ts");
  const { isScanned } = await import("../src/exec/source-scans.ts");
  const unit = await buildTestDependencyGraph(root, "unit");
  const integration = await buildTestDependencyGraph(root, "integration");
  const scans = new Map([...(unit.scans ?? []), ...(integration.scans ?? [])]);
  // 実 agent を呼ぶテストは npm test に入らない。
  const tests = [...unit.tests, ...integration.tests].filter(
    (test) => !test.endsWith(".agent.test.ts"),
  );
  const kindsByTest = documentKindsByTest(root, tests);
  const selected = tests.filter((test) => {
    const kinds = kindsByTest.get(test);
    if (kinds?.has(ANY_KIND) || change.kinds.some((kind) => kinds?.has(kind))) return true;
    return changedPaths.some((file) => isScanned(file, scans.get(test) ?? []));
  });
  if (selected.length === 0) {
    return { mode: "full", reason: "no test that reads the changed documents was found" };
  }
  return { mode: "documents", kinds: change.kinds, selected, total: tests.length };
}

/** stage 済みの変更（削除と、名前の変更の両側を含む）。取れなければ例外にする。 */
function stagedPaths(root) {
  const result = spawnSync("git", ["diff", "--cached", "--name-only", "--no-renames", "-z"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`git diff --cached failed: ${result.error?.message ?? result.stderr.trim()}`);
  }
  return result.stdout.split("\0").filter(Boolean);
}

/** `npm test` と同じ `vitest run` を流す。`files` が空なら全件になる。 */
function runVitest(root, files) {
  const result = spawnSync(process.execPath, [packageBin("vitest", "vitest"), "run", ...files], {
    cwd: root,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

/** 流す範囲を決めて流す。範囲を決められなければ、理由を示して全件を流す。 */
export async function runTestsForCommit({
  root = repositoryRoot,
  list = false,
  readStagedPaths = stagedPaths,
  select = selectTests,
  run = runVitest,
  write = (message) => process.stdout.write(message),
} = {}) {
  let selection;
  try {
    selection = await select(root, readStagedPaths(root));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    selection = { mode: "full", reason: `could not select tests: ${message}` };
  }
  if (selection.mode === "full") {
    write(`[test-for-commit] all tests: ${selection.reason}\n`);
    return list ? 0 : run(root, []);
  }
  const { kinds, selected, total } = selection;
  write(
    `[test-for-commit] ${selected.length} of ${total} test files may read ${kinds.join(", ")}\n`,
  );
  if (list) {
    write(`${selected.join("\n")}\n`);
    return 0;
  }
  return run(root, selected);
}

if (process.argv[1] && path.resolve(process.argv[1]) === entryPath) {
  process.exitCode = await runTestsForCommit({ list: process.argv.includes("--list") });
}
