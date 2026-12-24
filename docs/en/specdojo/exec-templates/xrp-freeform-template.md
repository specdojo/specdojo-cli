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
- `result`: `_RESULT_REF_`

_PROJECT_CONTEXT_

## 3. Grade result

The review does not grade the deliverable again. Take the following grade result as fact, and decide whether the task can be completed by following `Decision steps for the review` in the common conventions.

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

A freeform task asks for the deliverable to be created or updated in line with actual examples of similar deliverables and the project context, without being bound by kata. The grade has already evaluated the quality of the content. The review does not compare the consistency with the examples and the project context again, and treats it as findings of the grade result.

1. Check whether the creation or update that the phase description and the done criteria asked for was made to the target deliverable.
2. If the kata and the project context contradict each other and the project context was given priority somewhere, check whether the execution records contain the reason.
3. If findings remain, judge whether they prevent the completion of this task.
4. If general terms or standards need to be checked to decide whether the task can be completed, and the executing agent is able to search the web, check the related information and add the source to the rationale. If it is not able to search the web, record in the rationale what cannot be checked.

This section contains the whole freeform checking policy that this task needs. Only when you want to confirm it, see [[specdojo:approach-reference]] for the definitions of all approaches (compared with the other approaches) and [[specdojo:ryu-guide]] for how it applies to edit, as references.

## 6. Completion steps

1. Follow `Decision steps for the review` in the common conventions: check the freshness of the grade result, and then decide whether the task can be completed.
2. Fill in each section of the result. In `Grade result check`, write the command and output of the freshness check, and the `verdict`, `score`, and number of findings of the grade. In `Rationale`, write what you compared. In `Unmet items and improvement instructions`, write the unmet items and the improvement instructions. In `Checks for the approach`, write what you checked in the previous chapter. In `decision`, write the `verdict`. Filling in the review result is required to complete the task, so do not finish with it empty (see the common conventions for details).
3. Refer to documents in the form `[[id]]` (Obsidian wikilink). Do not use line anchors (such as `#L12-L18`) or absolute paths. If the position needs to be explained, state it in the text.
4. Even when the verdict is not `complete`, exit normally if you recorded the review result (exit code 0).

## 7. When to exit with an error

- Exit with an error (exit code 1) when the review itself cannot be completed, for example because the target file is unknown, a dependency is not resolved, or the result cannot be updated. Do not treat a grade result that is out of date or a subject that cannot be graded as a reason to exit with an error. Record it as the verdict.
- Write the reason to standard error (for example, `review-blocked: <reason>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
