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

The review does not grade the deliverable again. Take the following grade result as fact, and decide whether the task can be completed by following `Decision steps for the review` in the common conventions.

- Grade subject: `_GRADE_SUBJECT_PATH_`
- Target type of the grade (`--target`): `_GRADE_TARGET_`
- Grade result sidecar: `_GRADE_RESULT_PATH_` (`_MISSING_` means that the grade subject has not been created, or that its `id` cannot be resolved. In this case, treat the grade result as out of date)

_GRADE_SUMMARY_

## 4. Done criteria

Compare the `done_criteria` of the deliverable catalog as the done criteria of this task. This table is not for evaluating the deliverable again for each viewpoint.

<!-- markdownlint-disable MD055 MD056 -->

<!-- prettier-ignore-start -->
| ID | Role | `viewpoint_id` | Done criterion |
| --- | --- | --- | --- |
_DONE_CRITERIA_ROWS_
<!-- prettier-ignore-end -->

<!-- markdownlint-enable MD055 MD056 -->

## 5. Approach

- Check the `approach` in the frontmatter of the exec plan, and understand what this task asked for. The grade has already evaluated the consistency with the kata (rulebook / recipe / sample / template), so do not compare it again in the review.
- When `approach` is `rulebook-maintenance` / `recipe-maintenance` / `sample-maintenance` / `template-maintenance`, the grade subject is the kata itself. Check whether the findings that prompted the revision are resolved in the latest grade result.
- When `approach` is `retrofit`, check whether the execution records contain the record that maps the deliverable to the implementation (match, divergence, cannot be confirmed, or not checked), and the candidates for what to correct for each divergence.
- In other cases, check whether the creation or update that the phase description and the done criteria asked for was made.
- Use only the documents listed in this plan for the check. Specifically, these are the grade result, the target deliverable, the `depends_on` deliverables, the project context, and the execution records. Do not search for or refer to other project documents that the plan does not list.

See [[specdojo:ryu-guide]] for details.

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
