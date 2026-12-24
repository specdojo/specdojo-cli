// grade の英語の文の表。訳語は用語集の englishName と docs/en の文書にそろえる。
import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "structure.yamlMetadataMissing": "The YAML metadata {key} is not set.",
  "structure.frontmatterMissing": "specdojo.{key} is not set in the frontmatter.",
  "structure.headingMissing": "The body has no H1 heading.",
  "placeholder.unresolved": "Unresolved {markers} remains.",

  "size.messagePrefix": "Size metrics:",
  "size.sampleRatio":
    "the body is {ratio} times the declared sample ({sample}) ({characters} characters; the sample has {sampleCharacters}), over the limit (minor {minor} times, major {major} times). Remove, merge, or replace with references the text that repeats authoritative sources or restates the same decision.",
  "size.growthRatio":
    "the body has grown to {ratio} times its size at the previous grade ({previousCharacters} characters then, {characters} now), over the limit (minor {minor} times, major {major} times). Check whether the added text restates existing decisions or repeats authoritative sources, and remove it, merge it, or replace it with references.",
  "size.operationsRatio":
    "sections on operating and verifying the document take up {ratio} of the body ({characters} characters), over the limit (minor {minor}, major {major}). Replace with references to the authoritative sources the operating rules repeated from common ones (such as the document metadata standard) and the document quality checks placed in the business verification.",

  "discovery.unreadableCatalogs": {
    one: "{count} catalog file cannot be read, so the targets cannot be decided. Fix it and run again: {files}",
    other:
      "{count} catalog files cannot be read, so the targets cannot be decided. Fix them and run again: {files}",
  },
  "discovery.unreadableResult": "grade: skipped {path}: cannot read the grade result ({reason})",
  "discovery.unreadableRulebookResult":
    "grade: {path}: cannot read the grade result of the rulebook, so its grade date cannot be compared ({reason})",
  "discovery.unreadableSchedule":
    "The schedule cannot be read, so the documents without a task cannot be decided. Fix it and run again: {path} ({reason})",
  "discovery.skippedCount": {
    one: "grade: skipped {count} document that cannot be read",
    other: "grade: skipped {count} documents that cannot be read",
  },
  "recheck.unreadableResult": "recheck: {path}: cannot read the grade result ({reason})",

  "run.kataComplete": "complete",
  "run.kataPending": "pending",
  "run.kataFailed": "failed",
} as const satisfies TranslatedMessages<typeof ja>;
