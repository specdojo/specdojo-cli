_FRONTMATTER_

# Condense Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

Correct the redundancy within one existing document. Run this after the last edit that adds content (polishing in the standard flow) and before the review. Leave duplicates across documents to `cross-deliverable-dedup`.

## 2. Target and references

- `name`: _DELIVERABLE_NAME_
- `path`: `_DELIVERABLE_PATH_`
- `rulebook`: `_RULEBOOK_REF_`
- `recipe`: `_RECIPE_REF_`
- `sample`: `_SAMPLE_REF_`
- `template`: `_TEMPLATE_REF_`
- `result`: `_RESULT_REF_`

The source of truth for the judgment is `vp-arc-conciseness` in [[specdojo:pm-review-viewpoints|Common review viewpoints]]. Read only the rulebook and the done criteria of the target, and the declared kata needed as the basis for a cause. Do not change any other document.

_DONE_CRITERIA_GOALS_

## 3. Approach

1. Read the target document, and list the candidates place by place: repetitions (`repetition`), explanations given both in a table and in the text (`table-prose`), sentences that trace a diagram (`figure-prose`), background the purpose does not need (`unneeded-background`), and restatements of a source of truth (`canonical-restatement`). Confirm each judgment against the source of truth for the viewpoint above.
2. Keep the background, constraints, exceptions, and done criteria that a decision needs. Do not cut text only for its length, and do not change the meaning of the content, decisions, or done criteria. Do not add new content.
3. Correct each candidate in one of these ways: remove it (`delete`), merge it (`merge`), or replace it with a reference to an existing source of truth (`reference`). Record a candidate that must stay as `retain`, with the reason.
4. Set the cause to `document` or `kata` of `FindingCause`. Use `kata` only when you can show the kind (`kind`) of the declared kata and the place of the basis (`location`). If you cannot, use `document`. Do not edit the kata itself.
5. Record the place before the correction, the category, the way it was corrected, the basis on which the meaning is kept or the reason it was left, and the cause, one entry for each candidate, and confirm that the required information is kept. If there is no candidate, report the reason no change is needed.

## 4. What to record in the result

Follow the record format of condense in [[specdojo:plan-result-lifecycle-guide]], and make `condense_records` in the frontmatter of the result correspond to the table in the body. Write `[]` explicitly even when the list is empty.

The pipeline executor does not edit the result, and adds `condense_records` inside `<specdojo_executor_evidence>` of the final report. Each element has the five fields `location`, `category`, `action`, `reason`, and `cause`. Write the cause in the form `{"type":"document"}` or `{"type":"kata","kind":"recipe","location":"heading, line, or quotation"}`. The runner validates the records and copies the same records to the frontmatter and the table.

## 5. Completion steps

1. Correct only the target document, and confirm that the meaning and the required information are kept.
2. Run the formatting and static checks according to the common conventions.
3. Report the records of changes and kept text, and the validation results. When you run on your own, fill in the required sections of the result.

## 6. When to exit with an error

- Exit with code 1 if the target does not exist yet, there is more than one target, you cannot judge whether the meaning is kept, or a static check is not resolved, and report the reason, the basis, and the next action.
- Write `blocked: <reason>; need=<next action>; ref=<path>` to standard error. The runner carries out the status transitions.

_COMMON_CONVENTIONS_
