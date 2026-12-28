_FRONTMATTER_

# job run Review Plan: _JOB_NAME_

## 1. What to do in this phase

Review the output that the job run created without changing it, and judge whether it can be integrated.

## 2. Job run

- `job_id`: `_JOB_ID_`
- `run_id`: `_RUN_ID_`
- State of the Run: `_RUN_STATE_`
- exec branch: `_BRANCH_`
- Commit before the run: `_BASE_COMMIT_`
- Output commit: `_OUTPUT_COMMIT_`
- job run result: `_RUN_RESULT_REF_`
- review result: `_RESULT_REF_`

Purpose of the Job:

_JOB_DESCRIPTION_

What to check for this Job in particular:

_ANALYSIS_DESCRIPTION_

## 3. Done criteria

1. The diff of `_BASE_COMMIT_.._OUTPUT_COMMIT_` consists only of the output of this job run.
2. The state of the job run, the command evidence, and the text of the result are consistent with one another.
3. If there are scores, verdicts, findings, or failed documents, their changes and the reasons are checked.
4. When the Run is `partial`, the verdict is `complete-with-findings` only when the completed part can be integrated and the failed part has a record that lets the next Run retry it, and the failed targets and the reasons are left in the findings.
5. When the Run is `failed`, or when it is `partial` but has no completed part, has a failed part that cannot be retried, or has a target that was not started, the verdict is `incomplete`, and the reason needed for resuming or for handling by a person is left.
6. The reviewer does not correct the output of the job run, and records the decision only in the review result.

## 4. Decision steps

1. Check the scope of the output with `specdojo git -- diff --stat _BASE_COMMIT_.._OUTPUT_COMMIT_` and `specdojo git -- diff --name-status _BASE_COMMIT_.._OUTPUT_COMMIT_`.
2. Compare the plan, result, evidence, and Run JSON of the job run with the deliverables that the Job updated.
3. When the Run is `succeeded` and the done criteria are met, use `complete`. If it can be integrated with minor findings left, use `complete-with-findings`.
4. When the Run is `partial`, the completed part can be integrated, and the failed part can be passed to the next Run, use `complete-with-findings`. Do not use `complete` for `partial`.
5. When there is a failure, unfinished work, a change outside the scope, or a missing basis, use `incomplete`, and state the improvement instructions and the reason for waiting.

## 5. Completion steps

1. Fill in every section of the review result.
2. Record the verdict in `decision`.
3. Exit with code 0 when the review itself was completed, whatever the verdict.

## 6. When to exit with an error

- Exit with code 1 when the output commit, the records of the job run, or the result cannot be read and the review itself cannot be completed.
- The review executor does not edit the deliverables or the output of the job run.

_COMMON_CONVENTIONS_
