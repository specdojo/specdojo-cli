// grade の英語の文の表。訳語は用語集の englishName と docs/en の文書にそろえる。
import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "structure.yamlMetadataMissing": "The YAML metadata {key} is not set.",
  "structure.frontmatterMissing": "specdojo.{key} is not set in the frontmatter.",
  "structure.headingMissing": "The body has no H1 heading.",
  "placeholder.unresolved": "Unresolved {markers} remains.",
  "placeholder.incomplete": {
    one: "{count} {markers} remains without both who decides it and when (body line: {lines}). Add “Decided by: ” and “Decided when: ” to the same item, or decide it and remove the marker.",
    other:
      "{count} {markers} remain without both who decides them and when (body lines: {lines}). Add “Decided by: ” and “Decided when: ” to the same items, or decide them and remove the markers.",
  },

  "size.messagePrefix": "Size metrics:",
  "size.sampleRatio":
    "the body is {ratio} times the declared sample ({sample}) ({characters} characters; the sample has {sampleCharacters}), over the limit (minor {minor} times, major {major} times). Remove, merge, or replace with references the text that repeats authoritative sources or restates the same decision.",
  "size.sampleRatioAdjusted":
    "the body ({characters} characters) is {adjustedRatio} times the base adjusted for the number of items ({adjustedCharacters} characters), over the limit (minor {minor} times, major {major} times). The body has {items} items and the declared sample ({sample}, {sampleCharacters} characters) has {sampleItems}; the ratio without the adjustment is {ratio}. Remove, merge, or replace with references the text that repeats authoritative sources or restates the same decision.",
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
  "discovery.deprecatedCount": {
    one: "grade: left out {count} deprecated kata document (status: deprecated); name it with --path or --kata to grade it",
    other:
      "grade: left out {count} deprecated kata documents (status: deprecated); name them with --path or --kata to grade them",
  },
  "recheck.unreadableResult": "recheck: {path}: cannot read the grade result ({reason})",

  "run.kataComplete": "complete",
  "run.kataPending": "pending",
  "run.kataFailed": "failed",
  "run.targetChanged":
    "{path}: the previous grade ({gradedAt}) used --target {previous}, but this run uses --target {target}. Grading continues; check that the target is correct",
  "run.targetNotKata":
    "{path}: a document of type {type} is not kata, but --target kata is specified. Grading continues; check whether --target deliverable was meant",

  "plan.size.characters":
    "- Characters in the body (without whitespace and table separator rows): {characters}",
  "plan.size.sample":
    "- Ratio to the declared sample ({sample}): {ratio} times (the sample has {characters} characters)",
  "plan.size.items":
    "- Number of items: the body has {rows} table rows, {blocks} sections with an ID, and {edges} diagram edges; the sample has {sampleRows}, {sampleBlocks}, and {sampleEdges}",
  "plan.size.adjusted":
    "- Base adjusted for the number of items: {characters} characters ({ratio} times after the adjustment; only items beyond the sample are added)",
  "plan.size.sampleLimits":
    "- Limits for this document: minor {minor} characters, major {major} characters",
  "plan.size.growth":
    "- Growth since the previous grade: {ratio} times ({characters} characters then)",
  "plan.size.operations":
    "- Share of the sections on operating and verifying the document: {percent}% ({characters} characters)",
  "plan.size.intro":
    "The CLI measured these values without an LLM. Use them only to judge `{viewpoint}`, not any other viewpoint.",
  "plan.size.exceeded":
    "Metrics over the limit: {severities}. For `{viewpoint}`, look mainly for operating rules repeated from common authoritative sources and for the same decision restated in several sections, and report each place that can be removed, merged, or replaced with a reference as a finding with its line number. `grade apply` adds the findings about the metrics, so do not report the metrics themselves. The severity of the metrics lowers the score only when you report a removable place as a finding of minor or higher. If the excess is background, constraints, exceptions, or done criteria needed for decisions and nothing can be removed, add no finding and say so in the basis.",
  "plan.size.withinLimits":
    "No metric is over the limit. Do not change the judgment because of the length.",
  "plan.criteria.heading": "### 3.4. Done criteria (done_criteria)",
  "plan.criteria.intro":
    "These are the done criteria that the deliverables catalog declares for the target. Judge each criterion as `satisfied` or `unsatisfied` from the current body alone, separately from the levels given by viewpoint and rubric. Do not infer the result from a high or low score or level; judge only whether the body shows what the criterion requires. `roles` are the role codes responsible for checking the criterion, and `viewpoint` is the viewpoint it is checked from. Also give a first judgment, from the body, for criteria tied to a viewpoint with `evaluation: discretionary`.",
  "plan.criteria.viewpoint": "{id} ({title})",
  "plan.listSeparator": ", ",
  "plan.embed.frontmatter": "Frontmatter (not counted in the line numbers of `finding.line`):",
  "plan.none": "- None",
  "plan.embed.yaml":
    "Full YAML (the numbers on the left are line numbers of the file, starting at 1; use them for `finding.line`):",
  "plan.embed.body":
    "Body (the numbers on the left are the ones to use for `finding.line`; they start at 1 and leave out the frontmatter):",
  "plan.role.target": "Document to grade",
  "plan.role.reference": "Reference",
  "plan.role.example": "Good example",
  "plan.line.yaml": "the line number in the YAML file, starting at 1",
  "plan.line.body":
    "the line number in the body, starting at 1, without the frontmatter and the empty line right after it (the H1 is usually line 1)",
  "plan.intro":
    "This plan is for the executor stage of the grade pipeline. Only grade the document and write the basis for the judgment; do not create the GradeSubmission JSON. `grade apply` parses the markers in your final response and creates the GradeSubmission. A response that does not follow the format is rejected and the executor runs again.",
  "plan.task":
    "Grade `{path}` from 0 to 4 with the common viewpoints and the category rubric. The CLI judges the deterministic viewpoints, so leave them out of your output.",
  "plan.references.heading": "### References",
  "plan.references.intro":
    "The references are not graded. They are material for judging the consistency between deliverables. Do not grade the references themselves.",
  "plan.references.standard":
    "A reference ending in `-authoring-standard.md` is the writing standard for this kind of document. Use it as the measure for the section structure, the writing, the frontmatter, and the prohibited content.",
  "plan.example.heading": "### Good example (for comparison)",
  "plan.example.intro":
    "This was chosen for comparison from the documents with `status: ready`. Use it to make the expected level of detail concrete. Do not grade it, and do not treat its content as the correct answer to imitate. `ready` does not guarantee quality, so do not carry problems of the example over to the document you grade.",
  "plan.embed.heading": "### Embedded documents",
  "plan.embed.intro":
    "The document to grade, the references, and the good example are embedded as they were when this plan was created. The embedded part has {characters} characters (limit: {limit}).",
  "plan.embed.fallback":
    "Warning: the embedded part would have {characters} characters, over the limit of {limit}, so the documents are given as paths instead.",
  "plan.steps.readEmbeddedYaml":
    "1. Read the full YAML under “Embedded documents” in this plan. Use the numbers on the left as `line` in findings.",
  "plan.steps.readEmbeddedBody":
    "1. Read the whole body of the document to grade under “Embedded documents” in this plan. Use the numbers on the left as `line` in findings.",
  "plan.steps.readEmbeddedReferences":
    "2. If references or a good example are embedded, read all of them. Do not use file reading or search tools; judge only from the documents embedded in this plan, and do not mix up the references or the good example with the document to grade.",
  "plan.steps.readTarget":
    "1. Read the whole document to grade with a file reading tool, so that the read appears in the execution log. The document is not embedded in this plan, so do not skip this step.",
  "plan.steps.readReferences":
    "2. If references or a good example are listed, read every listed file in full, so that the read of each path appears in the execution log. Do not mix up the references or the good example with the document to grade.",
  "plan.steps.compareExample":
    "3. If there is a good example, compare how concrete each section is, how well it is supported, and what is missing or excessive, to judge the level of detail. Do not use similar wording or flaws of the example as reasons; the rubric and the viewpoints are the final criteria.",
  "plan.steps.judge":
    "4. Check the document against the rubric and the viewpoints below, and grade each viewpoint from 0 to 4. Do not infer the judgment of one viewpoint from whether another viewpoint has findings.",
  "plan.steps.markers":
    "   - The CLI checks whether `_TODO_`, `_UNDECIDED_` and `_ASSUMPTION_` remain. An `_UNDECIDED_` or `_ASSUMPTION_` that says who decides it and when is waiting for that decision. Do not report it or lower a level only because the marker remains or the value is not decided, and do not repeat a previous finding whose only reason is that. Report other problems, such as interim handling that contradicts the body or affected items that cannot be identified.",
  "plan.steps.language":
    "5. Write the basis for the judgment and the message of new findings in English. Keep proper nouns, identifiers, and quotations as they are.",
  "plan.steps.finding":
    "6. Add findings when the level is 3 or lower. Each finding has a severity (blocker / major / minor / note), the line number `line` of the very text it is about, and a concrete reason for the correction. Level 4 has no findings.",
  "plan.steps.findingYaml":
    "6. Add findings when the level is 3 or lower. Each finding has a severity (blocker / major / minor / note), the line number `line` of the very text it is about, and a concrete reason for the correction. Grade the whole YAML including comments and metadata, and do not ask for Markdown headings or frontmatter. Level 4 has no findings.",
  "plan.steps.line": "   - `line` is {basis}.{adjustment}",
  "plan.steps.lineAdjustment":
    " Subtract the number of lines before the H1 from the numbers your file reading tool shows.",
  "plan.steps.lineTarget":
    "   - Give the line of the text itself, not the line before it. For a finding in a table, give the data row; for text over several lines, give the first line. Do not give empty lines, table separator rows, or code fence lines.",
  "plan.steps.missingYaml":
    "   - For something missing, which has no line, give the line of the parent key where it should be added. If there is no parent key, or the finding is about the whole document, give the line of the document `id`.",
  "plan.steps.missingBody":
    "   - For something missing, which has no line, give the line of the heading of the section where it should be added. If the section itself is missing, or the finding is about the whole document, give the line of the H1.",
  "plan.steps.quote":
    "   - Put `QUOTE: <quote>` on the line after `FINDING`. Copy, character for character, a short continuous part of that line (about 10 to 60 characters) that tells it apart from other lines, without line numbers, ellipses, or surrounding quotation marks. `grade apply` matches it against the body and corrects a `line` that is off.",
  "plan.steps.cause":
    "   - Put `CAUSE: <JSON>` in one line after the `QUOTE` of each finding. The cause is `{document}` or `{kata}` (choose one kind). Judge the cause for every viewpoint, not only for redundancy. Base it on the rulebook the deliverable declares and the kata reached from it, and choose kata only when you have read the problem in the kata and can point to it in location. If it is not in the documents or you cannot point to it, choose document. The cause does not change the score, the judgment, or how previous findings are carried over.",
  "plan.causeLocation": "heading, line, or quote in the kata",
  "plan.steps.noCause":
    "   - When grading a kata itself, give no cause and do not output a `CAUSE` line.",
  "plan.steps.previous":
    "7. Check each previous finding against the current document to see whether it is resolved. If it is not, include the message shown under “Previous findings” in this grade character for character (repeat it untranslated even if it is in Japanese), with the same severity or higher. The `line` of a previous finding is its position in the current body; the text of that line is not shown. When `location` is `changed-after-previous-grade`, the place has changed since the previous grade, and `previous_anchor` is the text at that time, which you cannot use as a quote of the current body.",
  "plan.steps.repeatQuote":
    "   - For a repeated finding, always give the current line following step 6 and a `QUOTE` copied from that line. `grade apply` drops a repeated finding without a `QUOTE`, or whose quote is not in the current body.",
  "plan.steps.repeatOnlyLocated":
    "   - Do not repeat a finding if you cannot show where the problem is in the current body. It may be resolved, or the previous finding may have been wrong.",
  "plan.steps.previousRule":
    "   - Treat the previous rule as the classification at that time, and grade each viewpoint independently from what the document shows now. If the previous problem is resolved and only another, smaller problem remains, so that you lower the severity, give the basis in the message of a new finding.",
  "plan.steps.independent":
    "8. Do not stop after checking the previous findings. Look for other problems independently, for every viewpoint.",
  "plan.steps.criteria":
    "9. Check each done criterion against the body and judge it as `satisfied` or `unsatisfied`. This judgment is independent of the levels of the viewpoints and the overall score; do not treat a criterion as met because a level is high. For `unsatisfied`, write what is missing in one line in English.",
  "plan.previous.heading": "### 3.1. Previous findings",
  "plan.previous.intro":
    "These are the previous findings recorded in the grade result sidecar. Do not write grading comments into the document.",
  "plan.size.heading": "### 3.{number}. Size metrics",
  "plan.finish.complete":
    "1. Check that every agent viewpoint is judged and has the findings it needs.",
  "plan.finish.markers":
    "2. In the final response, declare each viewpoint once with the markers below. Between the markers, you may describe the basis and your reasoning in free form. Use JSON only as the value of a `CAUSE` line, and do not output Markdown code fences or a GradeSubmission.",
  "plan.finish.lines":
    "3. `grade apply` reads `LEVEL` and each `FINDING` mechanically. Write each marker, `LEVEL`, `FINDING`, and `QUOTE` in one line from the start of the line, and write the message concretely in one line in English. The message is recorded as it is. If there is no finding, do not write a `FINDING` line.",
  "plan.finish.check":
    "4. Check that every viewpoint has its markers, a level from 0 to 4, findings when the level is 3 or lower, and a severity and a message that is not empty for each finding.",
  "plan.finish.criteria":
    "5. For the done criteria, write one block between `[DONE_CRITERIA]` and `[END DONE_CRITERIA]`, and declare every listed criterion ID in its own line as `<ID>: satisfied` or `<ID>: unsatisfied: <what is missing>`. Do not add IDs that are not listed, and do not leave any out.",
  "plan.format.basis": "Describe the basis in free form.",
  "plan.format.finding":
    "FINDING <severity> line=<line>: only when the level is 3 or lower, a concrete reason for the correction in one line.",
  "plan.format.quote": "QUOTE: <short quote copied from the line>",
  "plan.format.criterion": "{id}: <satisfied|unsatisfied>: what is missing, in one line.",
  "plan.abort.embedded":
    "- If the embedded content of the document to grade, a reference, or the good example is missing from this plan, end abnormally without guessing the content.",
  "plan.abort.unreadable":
    "- If you cannot read the document to grade, a reference, or the good example, end abnormally without guessing the content.",
  "plan.abort.rubric":
    "- If the rubric or the viewpoints are incomplete and you cannot judge every item, end abnormally.",
  "plan.abort.declare":
    "- If you cannot declare the level and the findings of every viewpoint, end abnormally.",
  "plan.abort.criteria": "- If you cannot judge one of the listed done criteria, end abnormally.",
  "reporter.intro":
    "This plan is for the reporter stage of the grade pipeline. The default pipeline does not start a reporter; `grade apply` creates the GradeSubmission from the markers of the executor. This plan is used only when an LLM reporter is requested, to compare how accurately it copies. The final response of the executor comes with this plan as `<grade_executor_output>`. Do not grade or read files; turn the declared judgments into GradeSubmission JSON faithfully.",
  "reporter.task":
    "Copy the level and the findings of every viewpoint the executor declared into GradeSubmission JSON, without adding, leaving out, or changing anything.",
  "reporter.steps.read":
    "1. For each `[VIEWPOINT <id>]` in `<grade_executor_output>`, read `LEVEL` and every `FINDING`. Do not read the document or the references.",
  "reporter.steps.copy":
    "2. Copy level, severity, line, and message as the executor declared them. Copy `QUOTE: <quote>` character for character into `quote` of the finding before it, and copy `CAUSE: <JSON>` with its structure into `cause` of the finding before it. If either is missing, do not add it. Do not summarize, rephrase, or proofread the message.",
  "reporter.steps.findings":
    "3. Do not add findings the executor did not state, and do not leave out ones it did. Do not output the `id` of findings.",
  "reporter.steps.caps":
    "4. The severity of the findings limits the level of a viewpoint (0 for `blocker`, 2 for `major`, 3 for `minor`). Even if the declared level is over the limit, copy it as declared and leave the correction to `grade apply`. For other breaches of the GradeSubmission format, such as missing markers, end abnormally without filling them in by guessing.",
  "reporter.steps.criteria":
    "5. Copy each line of the `[DONE_CRITERIA]` block into `done_criteria`. Copy `id` and `status` (`satisfied` / `unsatisfied`) as declared, and copy what follows `unsatisfied` character for character into `reason`. Do not add or leave out criteria or change a judgment.",
  "reporter.finish.facts":
    "1. Do not change `rubric` and `path`, which are facts, from the template below.",
  "reporter.finish.match":
    "2. Check that every agent viewpoint appears once and that its level and findings match what the executor declared.",
  "reporter.finish.criteria":
    "3. Check that each element of `done_criteria` matches the ID and status the executor declared.",
  "reporter.finish.output":
    "{number}. On a normal end, the final response is exactly one GradeSubmission JSON object, without an introduction, a summary, or Markdown code fences.",
  "reporter.abort.input":
    "- If `<grade_executor_output>` is not given, or its markers cannot be parsed, end abnormally.",
  "reporter.abort.change":
    "- If the GradeSubmission format can be met only by changing what the executor declared, other than lowering a level, end abnormally.",
  "plan.headings.task": "## 1. What to do in this task",
  "plan.headings.items": "## 2. Target",
  "plan.headings.steps": "## 3. How to proceed",
  "plan.headings.finish": "## 4. How to finish",
  "plan.headings.abort": "## 5. When to end abnormally",
  "plan.target": "- `document`: `{path}`",

  "prune.found":
    "grade prune: {count} record(s) can be removed, {kept} kept. Check the list, then run with --yes to remove them",
  "prune.removed": "grade prune: removed {count} record(s) ({kept} kept)",
} as const satisfies TranslatedMessages<typeof ja>;
