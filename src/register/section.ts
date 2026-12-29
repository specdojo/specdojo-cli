import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { unified } from "unified";
import remarkParse from "remark-parse";
import { formatMarkdownTables } from "./table-format.js";
import { ticketSectionAliases } from "./ticket-headings.js";
import type { Heading, Root, RootContent } from "mdast";

type HeadingNode = Heading & {
  position: {
    start: { offset: number };
    end: { offset: number };
  };
};

function isHeadingNode(node: RootContent): node is HeadingNode {
  return (
    node.type === "heading" &&
    node.position?.start.offset !== undefined &&
    node.position?.end.offset !== undefined
  );
}

/** 章の本文に含められる小節の見出しの深さ（章は `##` なので、1 段深い `###`）。 */
const ALLOWED_SUBSECTION_DEPTH = 3;

function findDisallowedHeading(node: Root | RootContent): Heading | undefined {
  if (node.type === "heading") {
    return node.depth !== ALLOWED_SUBSECTION_DEPTH ? node : undefined;
  }
  if ("children" in node && Array.isArray(node.children)) {
    for (const child of node.children as RootContent[]) {
      const found = findDisallowedHeading(child);
      if (found) return found;
    }
  }
  return undefined;
}

function headingTitle(body: string, node: HeadingNode): string {
  return body
    .slice(node.position.start.offset, node.position.end.offset)
    .replace(/^#+\s+/, "")
    .replace(/\s+#+\s*$/, "")
    .trim();
}

/**
 * 見出し文字列から先頭の章番号（例: "1. ", "3.1. ", "4 "）を除いた章名を返す。
 */
export function stripSectionNumber(headingText: string): string {
  return headingText.replace(/^\d+(?:\.\d+)*\.?\s*/, "").trim();
}

export type TicketSection = { title: string; body: string };

/** 個票の章（`##`）を順に、見出しの番号を除いた名前と本文に分ける。 */
export function readTicketSections(content: string): TicketSection[] {
  const body = content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  const headings = unified()
    .use(remarkParse)
    .parse(body)
    .children.filter(isHeadingNode)
    .filter((node) => node.depth <= 2);
  return headings.flatMap((node, index) => {
    if (node.depth !== 2) return [];
    const end = headings[index + 1]?.position.start.offset;
    return {
      title: stripSectionNumber(headingTitle(body, node)),
      body: body.slice(node.position.end.offset, end).trim(),
    };
  });
}

/**
 * 差し替え用ファイルを検証し、その本文を返す。
 * ファイルが存在しない・読めない場合や、中身に章の見出し（`##` 以浅）または `###` 以外の見出しが含まれる場合はエラーを投げる。
 * 章より 1 段深い `###` の小節見出しは本文に含められる。
 */
export function validateSectionFile(
  filePath: string,
  baseDirectory: string = process.cwd(),
): string {
  // 同期の専用ブランチや別 project の worktree へ移る前の呼び出し元の cwd を baseDirectory で受け、
  // 相対パスを記帳の場所ではなく呼び出し元から解決する（PJR-MWKE）。
  const resolvedPath = resolve(baseDirectory, filePath);
  const label = resolvedPath === filePath ? filePath : `${filePath} (resolved to ${resolvedPath})`;
  if (!existsSync(resolvedPath)) {
    throw new Error(`Cannot read section file: ${label}`);
  }
  let fileContent: string;
  try {
    fileContent = readFileSync(resolvedPath, "utf8");
  } catch (error) {
    throw new Error(`Cannot read section file: ${label}`, { cause: error });
  }

  validateSectionBody(fileContent, filePath);
  return fileContent;
}

/** 章の本文に `###` 以外の見出しが無いことを検査する。`label` はエラーに出す入力元の名前。 */
export function validateSectionBody(fileContent: string, label: string): void {
  const tree = unified().use(remarkParse).parse(fileContent);
  const disallowed = findDisallowedHeading(tree);
  if (disallowed) {
    const line = disallowed.position?.start.line;
    const text = fileContent.split(/\r?\n/)[(line ?? 1) - 1] ?? "";
    throw new Error(
      `Section file must not contain markdown headings other than "###" subsection headings` +
        ` (only "###" is allowed in a section body): ${label}:${line ?? "?"}: ${text.trim()}`,
    );
  }
}

/**
 * 個票 Markdown から指定された章の本文を差し替える。
 * 見出し行は残し、次の同じ深さ（または浅い）見出しまでの本文だけを置き換える。
 */
export function replaceTicketSection(
  content: string,
  sectionName: string,
  newBody: string,
): { content: string; changed: boolean; beforeBody: string } {
  const prefix = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/)?.[0] ?? "";
  const body = content.slice(prefix.length);

  const targetName = sectionName.trim();
  if (targetName === "") {
    throw new Error("Section name must not be empty");
  }

  const tree = unified().use(remarkParse).parse(body);
  const nodes = tree.children;

  const findHeading = (names: readonly string[], depth?: number): number =>
    nodes.findIndex(
      (node) =>
        isHeadingNode(node) &&
        (depth === undefined || node.depth === depth) &&
        names.includes(stripSectionNumber(headingTitle(body, node))),
    );

  // まず H2 見出し（個票の章の標準）から探す
  let headingIndex = findHeading([targetName], 2);

  // H2 にない場合は任意の見出しから探す
  if (headingIndex < 0) headingIndex = findHeading([targetName]);

  // 指定の名前の見出しがなければ、同じ章を指すほかの言語の名前で探す
  if (headingIndex < 0) headingIndex = findHeading(ticketSectionAliases(targetName), 2);

  if (headingIndex < 0) {
    throw new Error(`Section "${targetName}" not found in ticket`);
  }

  const targetHeading = nodes[headingIndex] as HeadingNode;
  const targetDepth = targetHeading.depth;

  // 次の同じ深さ（またはそれより浅い）見出しを探す
  const nextHeadingRelativeIndex = nodes
    .slice(headingIndex + 1)
    .findIndex((node) => isHeadingNode(node) && node.depth <= targetDepth);

  const nextHeading =
    nextHeadingRelativeIndex >= 0
      ? (nodes[headingIndex + 1 + nextHeadingRelativeIndex] as HeadingNode)
      : undefined;

  const bodyStartOffset = targetHeading.position.end.offset;
  const bodyEndOffset = nextHeading ? nextHeading.position.start.offset : body.length;

  const beforeBody = body.slice(bodyStartOffset, bodyEndOffset).trim();
  const trimmedNewBody = newBody.trim();
  const changed = beforeBody !== trimmedNewBody;

  const head = body.slice(0, bodyStartOffset);
  const tail = nextHeading ? body.slice(bodyEndOffset) : "";

  let updatedBody: string;
  if (trimmedNewBody.length > 0) {
    if (tail.length > 0) {
      updatedBody = `${head.trimEnd()}\n\n${trimmedNewBody}\n\n${tail.trimStart()}`;
    } else {
      updatedBody = `${head.trimEnd()}\n\n${trimmedNewBody}\n`;
    }
  } else {
    if (tail.length > 0) {
      updatedBody = `${head.trimEnd()}\n\n${tail.trimStart()}`;
    } else {
      updatedBody = `${head.trimEnd()}\n`;
    }
  }

  return {
    content: `${prefix}${updatedBody}`,
    changed,
    beforeBody,
  };
}

/**
 * `register add` / `register update` の繰り返し指定 `--section` / `--section-file` を指定順に組にする。
 * 数が合わない場合や空の値はエラーにする。
 */
export function pairSectionOptions(
  names: readonly string[] | undefined,
  files: readonly string[] | undefined,
): { name: string; file: string }[] {
  const sectionNames = names ?? [];
  const sectionFiles = files ?? [];
  if (sectionNames.length !== sectionFiles.length) {
    throw new Error(
      `--section and --section-file must be specified together in pairs (got ${sectionNames.length} --section and ${sectionFiles.length} --section-file)`,
    );
  }
  return sectionNames.map((rawName, index) => {
    const name = rawName.trim();
    const file = (sectionFiles[index] ?? "").trim();
    if (name === "") throw new Error("Section name must not be empty");
    if (file === "") throw new Error("Section file path must not be empty");
    return { name, file };
  });
}

export type SectionBodyOption = {
  kind: "section-file" | "append" | "append-file";
  value: string;
};

/** 章名と本文指定を、それぞれの出現順で組にする。既存の同種オプションの並べ方も保つ。 */
export function resolveUpdateSections(
  names: readonly string[] | undefined,
  bodies: readonly SectionBodyOption[],
  callerDirectory: string,
): { sections: { name: string; content: string }[]; appends: { name: string; content: string }[] } {
  const sectionNames = names ?? [];
  if (sectionNames.length !== bodies.length) {
    const flags = bodies.every((body) => body.kind === "section-file")
      ? "--section-file"
      : "--section-file/--append/--append-file";
    throw new Error(
      `--section and ${flags} must be specified together in pairs (got ${sectionNames.length} --section and ${bodies.length} ${flags === "--section-file" ? flags : "values"})`,
    );
  }
  const sections: { name: string; content: string }[] = [];
  const appends: { name: string; content: string }[] = [];
  const replaced = new Set<string>();
  sectionNames.forEach((rawName, index) => {
    const name = rawName.trim();
    if (!name) throw new Error("Section name must not be empty");
    const body = bodies[index]!;
    if (body.kind === "section-file") {
      if (replaced.has(name)) {
        throw new Error(`--section "${name}" must not be specified more than once`);
      }
      replaced.add(name);
    }
    if (body.kind !== "append" && !body.value.trim()) {
      throw new Error("Section file path must not be empty");
    }
    let content: string;
    if (body.kind === "append") {
      validateSectionBody(body.value, "--append");
      content = body.value;
    } else {
      content = validateSectionFile(body.value, callerDirectory);
    }
    (body.kind === "section-file" ? sections : appends).push({ name, content });
  });
  return { sections, appends };
}

/**
 * 個票の本文で、指定された章を指定順に差し替える。
 * 本文が実際に変わった章の名前を `changedNames` に指定順で返す。
 */
export function replaceTicketSections(
  content: string,
  sections: readonly { name: string; content: string }[],
): { content: string; changedNames: string[] } {
  let updated = content;
  const changedNames: string[] = [];
  for (const section of sections) {
    // 表を含む章は prettier の整形どおりの列幅で書く（pre-commit の prettier 検査で止めない）。
    const result = replaceTicketSection(
      updated,
      section.name,
      formatMarkdownTables(section.content),
    );
    updated = result.content;
    if (result.changed) changedNames.push(section.name);
  }
  return { content: updated, changedNames };
}

/** 起票する個票の本文で、指定された章を順に差し替える。 */
export function applyTicketSections(
  content: string,
  sections: readonly { name: string; content: string }[],
): string {
  return replaceTicketSections(content, sections).content;
}
