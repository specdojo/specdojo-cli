import { readFileSync, writeFileSync } from "node:fs";
import { documentHeading } from "../../shared/document-headings.js";
import { sharedTranslator } from "../../shared/messages/index.js";
import type { OutputLocale } from "../../shared/output-locale.js";
import { insertBeforePlanConventions } from "../../shared/plan-conventions.js";
import { execOutputLocale } from "../messages/index.js";
import type { PipelineResumeNote } from "../pipeline-state.js";
import { parseRegisterIds } from "../register.js";
import type { RunOpts } from "./shared.js";

// PJR-5F1Y: 再開の前に plan へ指示を足す `--resume-note`。worktree の plan を書き換えるため、
// plan の変更を統合で許す executor の明示再開（--resume-from executor）に限る。

/** Returns the reason to stop before any project path, lock, or register state is touched. */
export function resumeNoteOptionError(
  opts: Pick<RunOpts, "resumeNote" | "resume" | "resumeFrom" | "register" | "registerFilter">,
): string | undefined {
  const notes = opts.resumeNote;
  if (notes === undefined || notes.length === 0) return undefined;
  if (notes.some((note) => !note.trim())) return "--resume-note requires a non-empty text.";
  if (!opts.resume || opts.resumeFrom !== "executor") {
    return "--resume-note requires --resume --resume-from executor.";
  }
  if (opts.registerFilter || !opts.register) {
    return "--resume-note requires --register with a single item ID.";
  }
  let ids: string[];
  try {
    ids = parseRegisterIds(opts.register).ids;
  } catch {
    return "--resume-note requires --register with a single item ID.";
  }
  if (ids.length !== 1) return "--resume-note requires --register with a single item ID.";
  return undefined;
}

/**
 * Wrap angle-bracket placeholders (e.g. `reporter-attempt-<n>`) in inline code so the plan passes
 * the unescaped-placeholder lint. Existing code spans are left as they are (no double wrapping).
 */
export function escapeAnglePlaceholders(text: string): string {
  const placeholder = /[A-Za-z0-9_.-]*(?:<[^<>\r\n`]+>[A-Za-z0-9_.-]*)+/g;
  const codeSpan = /(`+)[\s\S]*?\1/g;
  let result = "";
  let lastIndex = 0;
  const wrap = (segment: string): string => segment.replace(placeholder, (token) => `\`${token}\``);
  for (const match of text.matchAll(codeSpan)) {
    const index = match.index ?? 0;
    result += wrap(text.slice(lastIndex, index)) + match[0];
    lastIndex = index + match[0].length;
  }
  return result + wrap(text.slice(lastIndex));
}

/** Markdown section added to the plan; continuation lines stay inside their list item. */
export function resumeNotesSection(
  entry: PipelineResumeNote,
  locale: OutputLocale = execOutputLocale(),
): string {
  const t = sharedTranslator(locale);
  const items = entry.notes.map(
    (note) => `- ${escapeAnglePlaceholders(note.trim()).split(/\r?\n/).join("\n  ")}`,
  );
  return [
    `## ${t("plan.withNote", { text: documentHeading("resumeNotes", locale), note: entry.at })}`,
    "",
    t("plan.resume.lead"),
    "",
    ...items,
  ].join("\n");
}

/** Insert the section before the conventions reference and keep that reference unchanged. */
export function appendResumeNotesToPlan(planPath: string, entry: PipelineResumeNote): void {
  const plan = readFileSync(planPath, "utf8");
  writeFileSync(planPath, insertBeforePlanConventions(plan, resumeNotesSection(entry)), "utf8");
}

/** Earlier resume notes carried over from the checkpoint, plus this resume's entry if any. */
export function nextResumeNotes(
  recorded: readonly PipelineResumeNote[] | undefined,
  entry: PipelineResumeNote | undefined,
): PipelineResumeNote[] {
  return [...(recorded ?? []), ...(entry ? [entry] : [])];
}
