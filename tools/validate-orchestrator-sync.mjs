import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

export const ORCHESTRATOR_SOURCE = ".agents/specdojo-orchestrator.agent.md";

// 本文を SSOT と一致させる対象。このリポジトリで使う環境別ラッパーと、利用者へ配る
// provider テンプレートの両方を含む。テンプレートが古いまま配られる経路を残さないため、
// 同じ一覧で検証と生成を行う。
//
// format は本文の埋め込み方を表す。
//   markdown: frontmatter の後ろが本文
//   toml:     developer_instructions の複数行文字列が本文
//   raw:      ファイル全体が本文。codex のようにファイル定義 agent を使わず、本文をそのまま
//             起動時の指示として渡す provider 向け
export const ORCHESTRATOR_WRAPPERS = [
  { path: ".claude/agents/specdojo-orchestrator.md", format: "markdown" },
  { path: ".github/agents/specdojo-orchestrator.md", format: "markdown" },
  { path: ".opencode/agents/gemma-orchestrator.md", format: "markdown" },
  { path: ".opencode/agents/qwen-orchestrator.md", format: "markdown" },
  { path: ".codex/agents/specdojo-orchestrator.toml", format: "toml" },
  { path: "templates/claude/agents/specdojo-orchestrator.md", format: "markdown" },
  { path: "templates/opencode/agents/specdojo-orchestrator.md", format: "markdown" },
  { path: "templates/codex/agents/specdojo-orchestrator.toml", format: "toml" },
  { path: "templates/codex/orchestrator.md", format: "raw" },
  // 利用者が agy を直接起動する対話用。SpecDojo の provider としては起動しない。
  { path: "templates/antigravity/orchestrator.md", format: "raw" },
];

// 利用者へ配る skill の置き場。source 配下のディレクトリを走査し、名前が
// DISTRIBUTED_SKILL_PREFIX で始まる skill のファイル全体を path 配下の配布原本へ写す。
// skill を足すたびに一覧を書き足さずに済むよう、一覧ではなく走査で対象を決める。
// prj-0001 だけで使う skill（`prj-0001-` で始まる名前）は配らないため、接頭辞で除く。
// source は保護された設定のため executor は変えず、写しだけを orchestrator:sync で作り直す。
export const SKILL_ROOTS = [
  { source: ".agents/skills", path: "templates/agent-skills" },
  { source: ".claude/skills", path: "templates/claude/skills" },
];

export const DISTRIBUTED_SKILL_PREFIX = "specdojo-";

const SKILL_ENTRY_FILE = "SKILL.md";

function toPosix(relativePath) {
  return relativePath.split(sep).join("/");
}

function listFiles(rootDir, relativeDir) {
  const absoluteDir = resolve(rootDir, relativeDir);
  if (!existsSync(absoluteDir)) return [];
  const files = [];
  for (const entry of readdirSync(absoluteDir, { withFileTypes: true })) {
    const relativePath = join(relativeDir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(rootDir, relativePath));
    else if (entry.isFile()) files.push(toPosix(relativePath));
  }
  return files.sort();
}

export function listDistributedSkills(rootDir, skillRoot) {
  const absoluteDir = resolve(rootDir, skillRoot);
  if (!existsSync(absoluteDir)) return [];
  return readdirSync(absoluteDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(DISTRIBUTED_SKILL_PREFIX))
    .map((entry) => entry.name)
    .sort();
}

// 写す対象を { source, path } の一覧で返す。順序は置き場・skill 名・ファイルの順で固定する。
export function listSkillCopies(rootDir = process.cwd()) {
  const copies = [];
  for (const root of SKILL_ROOTS) {
    for (const name of listDistributedSkills(rootDir, root.source)) {
      const sourceDir = `${root.source}/${name}`;
      for (const source of listFiles(rootDir, sourceDir)) {
        copies.push({ source, path: `${root.path}/${source.slice(root.source.length + 1)}` });
      }
    }
  }
  return copies;
}

// 配布原本にあるが正本に無いファイル。skill の削除や改名の後に残った写しである。
export function listOrphanSkillCopies(rootDir = process.cwd()) {
  const expected = new Set(listSkillCopies(rootDir).map((copy) => copy.path));
  return SKILL_ROOTS.flatMap((root) => listFiles(rootDir, root.path)).filter(
    (copyPath) => !expected.has(copyPath),
  );
}

// 配る skill は、正本（.agents/skills）と Claude Code の入口（.claude/skills）を対で持つ。
function findUnpairedSkills(rootDir) {
  const [canonicalRoot, claudeRoot] = SKILL_ROOTS;
  const canonical = new Set(listDistributedSkills(rootDir, canonicalRoot.source));
  const claude = new Set(listDistributedSkills(rootDir, claudeRoot.source));
  const problems = [];
  for (const name of [...new Set([...canonical, ...claude])].sort()) {
    for (const root of [canonicalRoot, claudeRoot]) {
      const entryPath = `${root.source}/${name}/${SKILL_ENTRY_FILE}`;
      if (!existsSync(resolve(rootDir, entryPath))) {
        problems.push({ path: entryPath, line: 1, offset: 0, kind: "unpaired" });
      }
    }
  }
  return problems;
}

// 本文が skill を呼ぶ一文は、skill の名前と正本のパスを同じ行に書く。native の仕組みで
// skill が出てこない環境でも、パスを Read すれば同じ手順を読めるようにするためである。
// 本文は利用者へ配るため、配らない skill（接頭辞の無いもの）は呼ばない。
export function findSkillCallProblems(rootDir, body, bodyPath = ORCHESTRATOR_SOURCE) {
  const problems = [];
  const lines = body.split("\n");
  lines.forEach((text, index) => {
    for (const match of text.matchAll(/skill `([^`]+)`/gu)) {
      const name = match[1];
      const canonicalPath = `${SKILL_ROOTS[0].source}/${name}/${SKILL_ENTRY_FILE}`;
      let reason;
      if (!name.startsWith(DISTRIBUTED_SKILL_PREFIX)) {
        reason = `配らない skill ${name} を本文から呼んでいます`;
      } else if (!text.includes(`\`${canonicalPath}\``)) {
        reason = `skill ${name} の正本のパス \`${canonicalPath}\` が同じ行にありません`;
      } else if (!existsSync(resolve(rootDir, canonicalPath))) {
        reason = `skill ${name} の正本 ${canonicalPath} がありません`;
      }
      if (reason) {
        problems.push({ path: bodyPath, line: index + 1, offset: 0, kind: "call", reason });
      }
    }
  });
  return problems;
}

export function extractMarkdownBody(source, filePath = "Markdown wrapper") {
  const frontmatter = /^---\r?\n[\s\S]*?^---\r?\n/mu.exec(source);
  if (!frontmatter || frontmatter.index !== 0) {
    throw new Error(`${filePath}: frontmatter の終端を特定できません`);
  }
  return source.slice(frontmatter[0].length).replace(/^\r?\n/u, "");
}

export function extractTomlBody(source, filePath = "TOML wrapper") {
  const instructions = /^developer_instructions\s*=\s*"""\r?\n(?<body>[\s\S]*?)^"""\s*$/mu.exec(
    source,
  );
  if (!instructions?.groups) {
    throw new Error(`${filePath}: developer_instructions の複数行文字列を特定できません`);
  }
  return instructions.groups.body;
}

function firstDifference(expected, actual) {
  const limit = Math.min(expected.length, actual.length);
  let offset = 0;
  while (offset < limit && expected[offset] === actual[offset]) offset += 1;
  const line = expected.slice(0, offset).split("\n").length;
  return { line, offset };
}

function extractBody(source, wrapper) {
  if (wrapper.format === "raw") return source;
  if (wrapper.format === "markdown") return extractMarkdownBody(source, wrapper.path);
  return extractTomlBody(source, wrapper.path);
}

export function validateOrchestratorSync(rootDir = process.cwd()) {
  const canonical = readFileSync(resolve(rootDir, ORCHESTRATOR_SOURCE), "utf8");
  const mismatches = [];

  for (const wrapper of ORCHESTRATOR_WRAPPERS) {
    const wrapperSource = readFileSync(resolve(rootDir, wrapper.path), "utf8");
    const body = extractBody(wrapperSource, wrapper);

    if (body !== canonical) {
      mismatches.push({ path: wrapper.path, ...firstDifference(canonical, body) });
    }
  }

  for (const copy of listSkillCopies(rootDir)) {
    const expected = readFileSync(resolve(rootDir, copy.source), "utf8");
    const copyPath = resolve(rootDir, copy.path);
    if (!existsSync(copyPath)) {
      mismatches.push({ path: copy.path, line: 1, offset: 0, kind: "missing" });
      continue;
    }
    const actual = readFileSync(copyPath, "utf8");
    if (actual !== expected) {
      mismatches.push({ path: copy.path, ...firstDifference(expected, actual) });
    }
  }

  for (const orphan of listOrphanSkillCopies(rootDir)) {
    mismatches.push({ path: orphan, line: 1, offset: 0, kind: "orphan" });
  }
  mismatches.push(...findUnpairedSkills(rootDir));
  mismatches.push(...findSkillCallProblems(rootDir, canonical));

  return mismatches;
}

const TARGET_COUNT = (rootDir) => ORCHESTRATOR_WRAPPERS.length + listSkillCopies(rootDir).length;

function describeMismatch(mismatch) {
  if (mismatch.kind === "missing") {
    return `MISSING ${mismatch.path} (run npm run orchestrator:sync)`;
  }
  if (mismatch.kind === "orphan") {
    return `ORPHAN ${mismatch.path} (no source skill; run npm run orchestrator:sync)`;
  }
  if (mismatch.kind === "unpaired") {
    return `UNPAIRED ${mismatch.path} (a distributed skill needs both .agents/skills and .claude/skills)`;
  }
  if (mismatch.kind === "call") {
    return `SKILL CALL ${mismatch.path} (line ${mismatch.line}): ${mismatch.reason}`;
  }
  return `MISMATCH ${mismatch.path} (line ${mismatch.line}, byte ${mismatch.offset})`;
}

export function runValidateOrchestratorSync({
  rootDir = process.cwd(),
  report = (message) => process.stderr.write(message),
  confirm = (message) => process.stdout.write(message),
} = {}) {
  try {
    const mismatches = validateOrchestratorSync(rootDir);
    if (mismatches.length === 0) {
      confirm(`orchestrator body sync: OK (${TARGET_COUNT(rootDir)} targets)\n`);
      return 0;
    }

    for (const mismatch of mismatches) {
      report(`orchestrator body sync: ${describeMismatch(mismatch)}\n`);
    }
    return 1;
  } catch (error) {
    report(`orchestrator body sync: ERROR ${error instanceof Error ? error.message : error}\n`);
    return 1;
  }
}

const isEntryPoint =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isEntryPoint) {
  process.exitCode = runValidateOrchestratorSync();
}
