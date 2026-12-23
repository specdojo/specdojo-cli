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

## 3. Implementation evidence

The following references are read-only inputs for the check, expanded from `evidence_refs` in the deliverable catalog. Use them to compare the mapping record in the execution records, and do not change the implementation.

_IMPLEMENTATION_EVIDENCE_

## 4. Grade result

The review does not grade the deliverable again. Take the following grade result as fact, and decide whether the task can be completed by following `Decision steps for the review` in the common conventions.

- Grade subject: `_GRADE_SUBJECT_PATH_`
- Target type of the grade (`--target`): `_GRADE_TARGET_`
- Grade result sidecar: `_GRADE_RESULT_PATH_` (`_MISSING_` means that the grade subject has not been created, or that its `id` cannot be resolved. In this case, treat the grade result as out of date)

_GRADE_SUMMARY_

## 5. Done criteria

Compare the `done_criteria` of the deliverable catalog as the done criteria of this task. This table is not for evaluating the deliverable again for each viewpoint.

<!-- markdownlint-disable MD055 MD056 -->

<!-- prettier-ignore-start -->
| ID | Role | `viewpoint_id` | Done criterion |
| --- | --- | --- | --- |
_DONE_CRITERIA_ROWS_
<!-- prettier-ignore-end -->

<!-- markdownlint-enable MD055 MD056 -->

## 6. Approach

A retrofit task asks for the deliverable to be brought in line with the intended specification, on the basis of the existing implementation. The grade has already evaluated the quality of the content of the deliverable. The review does not read the deliverable again to judge it, and checks whether the mapping to the implementation is recorded.

1. Check whether the creation or update that the phase description and the done criteria asked for was made to the target deliverable.
2. Check whether the execution records contain, for each path listed in “Implementation evidence”, the mapping to the text of the deliverable and the judgment (match, divergence, cannot be confirmed, or not checked). Treat a path without a record as an unmet item.
3. Check whether the candidates for what to correct (implementation, document, or decision-making) and the basis are recorded for each divergence, and whether the scope that could not be investigated is stated.
4. If a finding shows signs that a purpose, a business decision, or a future policy was guessed from the implementation and written in the deliverable, judge whether it prevents the completion of this task.

This section contains the whole retrofit checking policy that this task needs. Only when you want to confirm the definitions of all approaches, see [[specdojo:approach-reference]] as a reference.

## 7. Completion steps

1. Follow `Decision steps for the review` in the common conventions: check the freshness of the grade result, and then decide whether the task can be completed.
2. Fill in each section of the result. In `Grade result check`, write the command and output of the freshness check, and the `verdict`, `score`, and number of findings of the grade. In `Rationale`, write what you compared. In `Unmet items and improvement instructions`, write the unmet items and the improvement instructions. In `Checks for the approach`, write the result of checking the mapping record of the implementation evidence, and the scope not checked. In `decision`, write the `verdict`. Filling in the review result is required to complete the task, so do not finish with it empty (see the common conventions for details).
3. Refer to documents in the form `[[id]]` and to the implementation with paths relative to the repository root, and do not use absolute paths.
4. Even when the verdict is not `complete`, exit normally if you recorded the review result (exit code 0).

## 8. When to exit with an error

- Exit with an error (exit code 1) when the review itself cannot be completed, for example because `evidence_refs` is missing, the implementation evidence does not exist, the target file is unknown, or the result cannot be updated. Do not treat a grade result that is out of date or a subject that cannot be graded as a reason to exit with an error. Record it as the verdict.
- Write the reason to standard error (for example, `review-blocked: <reason>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
