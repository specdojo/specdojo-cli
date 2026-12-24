// 英語で書いた個票と plan の文から、「変えない」と書いたパスを読み取る（PJR-3FVP）。
// 日本語の文の読み取りは change-scope.ts の scopeChangeText が持つ。設定によらず両方を通す。
// 迷う形は外さない。予約し過ぎても待ちが増えるだけだが、外し過ぎると同じファイルを並行して変えてしまう。

// Code spans are masked with a private-use character of the same length, so punctuation and words
// inside a path never look like prose and offsets still point into the original text.
const MASK = "\uE000";
const PATH = `(?:${MASK}+|[\\w@.-]+/[\\w@.*/-]*|[\\w-]+\\.[a-z0-9]+)`;

const EDIT_VERBS = ["change", "edit", "modify", "update", "touch", "alter", "rewrite", "revise"];
const OTHER_VERBS = [
  ...["add", "fix", "remove", "delete", "write", "create", "implement", "rename", "move"],
  ...["replace", "extend", "refactor", "put", "run", "make", "adjust", "correct", "split"],
  ...["ensure", "check", "confirm", "verify", "describe", "translate"],
];
const VERB = `(?:${[...EDIT_VERBS, ...OTHER_VERBS].join("|")})`;
const EDIT_VERB = `(?:${EDIT_VERBS.join("|")})`;
const inflect = (verbs: readonly string[]) =>
  verbs
    .map((verb) =>
      verb.endsWith("e")
        ? `${verb.slice(0, -1)}(?:e|es|ed|ing)`
        : verb.endsWith("y")
          ? `${verb.slice(0, -1)}(?:y|ies|ied|ying)`
          : `${verb}(?:s|es|ed|ing)?`,
    )
    .join("|");
const EDITED = "(?:changed|edited|modified|updated|touched|altered|rewritten|revised)";
const EDITING = "(?:changing|editing|modifying|updating|touching|altering|rewriting|revising)";
const NOT = "(?:do\\s+not|don['’]t|never)";
const AS_IT_IS =
  "(?:unchanged|untouched|unmodified|intact|as[\\s-]is|as\\s+(?:it|they)\\s+(?:is|are))";
// "add or", "directly", "edit, rename, or" between the negation and the verb.
const BEFORE_VERB = `(?:(?:${VERB}|directly|manually|otherwise|also)(?:\\s*,\\s*|\\s+)(?:(?:or|and)\\s+)?)*`;

// `do not` counts only as an instruction. "Runs that do not update the file" describes a problem,
// as do `does not`, `did not`, and `cannot`, which are never read as an instruction.
const ACTIVE = new RegExp(
  `(?:(?:^|[^\\w\\s${MASK}]\\s*|\\b(?:and|or|but|then|please|also|so|you|we)\\s+)${NOT}` +
    `|\\b(?:must|should|shall|may)\\s+(?:not|never))\\s+${BEFORE_VERB}${EDIT_VERB}\\b` +
    `|\\bwithout\\s+${EDITING}\\b|\\bno\\s+changes?\\s+(?:to|in)\\b`,
  "i",
);
const PASSIVE =
  `\\b(?:(?:must|should|shall|may|will)\\s+(?:not|never)\\s+be\\s+${EDITED}` +
  `|(?:is|are)\\s+(?:not|never)\\s+(?:to\\s+be\\s+)?(?:changed|edited|modified|touched)` +
  `|(?:is|are|be|stays?|remains?)\\s+(?:left\\s+|kept\\s+)?${AS_IT_IS}` +
  `|(?:needs?|requires?)\\s+no\\s+changes?)\\b`;
const PASSIVE_RE = new RegExp(PASSIVE, "i");
const KEEP = `\\b(?:leave|keep)\\s[^\\n]*?\\s(?:${AS_IT_IS}|alone)\\b`;
const KEEP_RE = new RegExp(KEEP, "i");
const ENDS_WITH_PREDICATE = new RegExp(`(?:${PASSIVE}|${KEEP})(?:\\s*\\([^()]*\\))?\\s*$`, "i");

// The lookbehind keeps a long run of path characters from being scanned again from every position.
const CONTAINS_PATH = new RegExp(`${MASK}|(?<![\\w@.-])${PATH}`, "i");
// `For X: do not edit it.` The object is the path named earlier in the same clause.
const REFERS_BACK =
  /^\s*(?:it|them|this|these|this\s+file|these\s+files|the\s+files?)?\s*[).:*]*\s*$/i;

const HAS_VERB = new RegExp(
  `\\b(?:${inflect([...EDIT_VERBS, ...OTHER_VERBS])}|is|are|must|should|needs?|leave|keep)\\b`,
  "i",
);
const ENDS_WITH_VERB = new RegExp(`\\b${VERB}\\s*$`, "i");
const ENDS_WITH_PATH = new RegExp(`(?:${MASK}|\\w\\.[a-z0-9]+|/[\\w@.*-]*)\\s*$`, "i");
const NEXT_ACTION = new RegExp(
  `^(?:(?:please|also|only)\\s+)?(?:${NOT}|leave|keep|${VERB})\\b` +
    `|^${PATH}\\s+(?:is|are|needs?|requires?|gets?|has|have|will|must|should|shall|may|stays?|remains?)\\b`,
  "i",
);

// Group 1 is a comma or conjunction, which separates two clauses only in some positions.
const BOUNDARY = new RegExp(
  "[;|\\n\\u3002\\uFF1B]" +
    "|(?<!\\b(?:e\\.g|i\\.e|etc|vs))[.!?](?=\\s|$)" +
    "|\\b(?:but|however|while|whereas|when|if|because|since|so\\s+that|without)\\b" +
    "|\\b(?:except|other\\s+than|outside|apart\\s+from|besides|beyond|unless|until)\\b" +
    "|(,\\s*(?:(?:and|then|also)\\s+)*|\\s(?:and|then)\\s+(?:(?:then|also)\\s+)?)",
  "gi",
);

function splitsClause(before: string, after: string): boolean {
  if (ENDS_WITH_PREDICATE.test(before)) return true;
  // A list of verbs stays together ("do not edit, rename, or delete a.md"), and so does a list of
  // paths with its predicate ("a.md, b.md and c.md must not be changed").
  if (ENDS_WITH_VERB.test(before)) return false;
  return (HAS_VERB.test(before) || !ENDS_WITH_PATH.test(before)) && NEXT_ACTION.test(after);
}

// Join the lines of a wrapped paragraph. A list item, heading, table row, quote, or fence starts a
// new block, and lines with Japanese are left to the Japanese reading, which ends at a line break.
function joinWrappedLines(masked: string): string {
  const lines = masked.split("\n");
  const cjk = /[\u3040-\u30FF\u3400-\u9FFF]/;
  const starts = /^\s*(?:[-*+>|#]|\d+[.)]\s|`{3}|~{3}|$)/;
  let joined = lines[0] ?? "";
  for (let index = 1; index < lines.length; index += 1) {
    const previous = lines[index - 1]!;
    const line = lines[index]!;
    const wraps =
      new RegExp(`[A-Za-z,${MASK}]\\s*$`).test(previous) &&
      !/^\s*[#|]/.test(previous) &&
      !starts.test(line) &&
      !cjk.test(previous) &&
      !cjk.test(line);
    joined += `${wraps ? " " : "\n"}${line}`;
  }
  return joined;
}

/** Offsets in `clause` of the text that names paths not to be edited. */
function excludedSpan(clause: string): [number, number] | undefined {
  const kept = KEEP_RE.exec(clause);
  if (kept) return [kept.index, kept.index + kept[0].length];
  const passive = PASSIVE_RE.exec(clause);
  if (passive) return [0, passive.index + passive[0].length];
  const active = ACTIVE.exec(clause);
  if (!active) return undefined;
  const rest = clause.slice(active.index + active[0].length);
  if (CONTAINS_PATH.test(rest)) return [active.index, clause.length];
  return REFERS_BACK.test(rest) ? [0, clause.length] : undefined;
}

/** Removes the parts of English prose that say not to edit the paths they name. */
export function withoutEnglishUnchangedPaths(text: string): string {
  const masked = joinWrappedLines(
    text
      .replace(/`[^`\n]+`/g, (span) => MASK.repeat(span.length))
      // Emphasis around a word ("Do **not** change") is not part of the sentence.
      .replace(/(?<![\w/*])\*\*(?=\w)|(?<=[\w.])\*\*(?![\w/*])/g, "  "),
  );
  const parts: string[] = [];
  let start = 0;
  const take = (end: number) => {
    const span = excludedSpan(masked.slice(start, end));
    parts.push(
      span
        ? `${text.slice(start, start + span[0])}\n${text.slice(start + span[1], end)}`
        : text.slice(start, end),
    );
    start = end;
  };
  for (const match of masked.matchAll(BOUNDARY)) {
    const end = match.index;
    if (
      match[1] !== undefined &&
      !splitsClause(masked.slice(start, end), masked.slice(end + match[0].length))
    )
      continue;
    take(end);
  }
  take(text.length);
  return parts.join("");
}
