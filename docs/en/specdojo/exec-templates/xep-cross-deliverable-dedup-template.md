_FRONTMATTER_

# Cross-deliverable Dedup Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

Go across the set of deliverables once after bootstrap is complete, and choose the source of truth for each topic. Consolidate the details into the source of truth, and replace the duplicate text in the other documents with the short summary needed to read each document on its own and a reference to the source of truth.

## 2. Target deliverable

`targets` in the frontmatter and the list below are all the deliverables that this task may change. Do not change files outside them.

_TARGET_DELIVERABLES_

- `result`: `_RESULT_REF_`

## 3. Approach

1. Read all the target deliverables, and extract topic by topic the candidates for duplicates that describe the same fact, decision, reason, or procedure in detail. Do not judge something to be a duplicate only from matching strings or length.
2. Choose one source of truth for each topic, based on the responsibility of the documents, `overview` / `done_criteria` in the deliverable catalog, the existing `based_on` / `depends_on`, and the direction of references from downstream.
3. Consolidate the conclusion, rationale, constraints, exceptions, and necessary tracking information of the topic into the source of truth. Respect existing text that is correct and specific to the document, and do not rewrite everything.
4. In the other documents, leave a short summary for understanding their responsibility on their own, and replace the details with a `[[id|title]]` reference to the source of truth. Confirm that the target of the reference exists.
5. For each target deliverable, confirm that `done_criteria`, the viewpoints specific to the document, the information required by the rulebook / schema, `based_on` / `depends_on`, and traceability are maintained. Do not fill in what is missing or contradictory by guessing. Leave it as a _TODO_ / _ASSUMPTION_ with the basis and the next action.

Do not make shortness itself the purpose. Keep the background, rationale, exceptions, constraints, responsibilities specific to the deliverable, and the summaries needed to read each document on its own. The review viewpoints are used in the later review to detect duplicates that come back. This pass actually corrects the duplicates already detected.

## 4. What to record in the result

Record the following in the result, at a level of detail that lets the topics and documents be traced.

- The source-of-truth documents into which details were consolidated or changed, and the topics
- The documents whose text was replaced with a summary or a reference, the duplicate topics before the replacement, and the targets of the references
- The duplicates kept on purpose, and why the document needs them
- The results of checking `done_criteria`, traceability, the responsibility of the documents, and `based_on` / `depends_on`

## 5. Completion steps

1. Update only the target deliverables as described under “Approach”.
2. Confirm that the required information and the traceability of each target deliverable are maintained.
3. Run the formatting and static checks that the common conventions require.
4. Fill the required sections of the result with actual content, and leave no _TODO_.

## 6. When to exit with an error

- Exit with an error (exit code 1) if targets are missing, there is a serious contradiction that prevents choosing the source of truth, the target files are unknown, or a lint/test failure is not resolved.
- Write the reason to standard error (for example, `blocked: <reason>; need=<next action>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
