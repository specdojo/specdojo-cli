_FRONTMATTER_

# Review Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

## 2. Target deliverable

- `name`: _DELIVERABLE_NAME_
- `depends_on`: _DELIVERABLE_DEPENDS_ON_
- `overview`: _DELIVERABLE_OVERVIEW_
- `path`: `_DELIVERABLE_PATH_`
- `rulebook`: `_RULEBOOK_REF_`
- Rulebooks to apply together (such as notation): _RULEBOOK_INCLUDES_
- `result`: `_RESULT_REF_`

_PROJECT_CONTEXT_

## 3. Grade result

The review does not grade the revised rulebook again. Take the following grade result as fact, and decide whether the task can be completed by following `Decision steps for the review` in the common conventions. The grade subject is the rulebook, not the target deliverable.

- Grade subject: `_GRADE_SUBJECT_PATH_`
- Target type of the grade (`--target`): `_GRADE_TARGET_`
- Grade result sidecar: `_GRADE_RESULT_PATH_` (`_MISSING_` means that the grade subject has not been created, or that its `id` cannot be resolved. In this case, treat the grade result as out of date)

_GRADE_SUMMARY_

## 4. Done criteria

Check the task against the `done_criteria` of the deliverable catalog, as the done criteria of this task. This table is not for evaluating the deliverable again for each viewpoint.

<!-- markdownlint-disable MD055 MD056 -->

<!-- prettier-ignore-start -->
| ID | Role | `viewpoint_id` | Done criterion |
| --- | --- | --- | --- |
_DONE_CRITERIA_ROWS_
<!-- prettier-ignore-end -->

<!-- markdownlint-enable MD055 MD056 -->

## 5. Approach

This task asks for the rulebook linked to the target deliverable to be revised. The grade has already evaluated the quality of the revised rulebook. It covers conformance to [[specdojo:rulebook-authoring-standard]], and consistency with the recipe / sample / template and with the `Rulebooks to apply together`. The review does not compare these again, and treats them as findings of the grade result.

1. Identify the findings that prompted the revision (the findings expanded in the preceding edit plan) from the execution records, and check whether they are resolved in the latest grade result.
2. If a finding is not resolved, check whether the execution records contain the reason and the next action. Treat a finding left unresolved without a reason as an unmet item.
3. Check whether the revision stays within the rulebook and does not rewrite the target deliverable itself.
4. Judge whether the findings that remain in the latest grade result prevent the completion of this task.

See “How to maintain kata” in [[specdojo:ryu-guide]] for the definition of the whole approach. This section contains the whole policy for checking rulebook maintenance that this task needs.

## 6. Completion steps

1. Follow `Decision steps for the review` in the common conventions: check the freshness of the grade result, and then decide whether the task can be completed.
2. Fill in each section of the result. In `Grade result check`, write the command and output of the freshness check, and the `verdict`, `score`, and number of findings of the grade. In `Rationale`, write what you compared. In `Unmet items and improvement instructions`, write the unmet items and the improvement instructions. In `Checks for the approach`, write whether the findings that prompted the revision are resolved. In `decision`, write the `verdict`. Filling in the review result is required to complete the task, so do not finish with it empty (see the common conventions for details).
3. Refer to documents in the form `[[id]]` (Obsidian wikilink). Do not use line anchors (such as `#L12-L18`) or absolute paths. If the position needs to be explained, state it in the text.
4. Even when the verdict is not `complete`, exit normally if you recorded the review result (exit code 0).

## 7. When to exit with an error

- Exit with an error (exit code 1) when the review itself cannot be completed, for example because the target file is unknown, a dependency is not resolved, or the result cannot be updated. Do not treat a grade result that is out of date or a subject that cannot be graded as a reason to exit with an error. Record it as the verdict.
- Write the reason to standard error (for example, `review-blocked: <reason>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
