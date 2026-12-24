_FRONTMATTER_

# Job Plan: _JOB_NAME_

## 1. What to do in this run

_JOB_DESCRIPTION_

## 2. Job run

- `job_id`: _JOB_ID_
- `run_id`: _RUN_ID_
- `scheduled_at`: _SCHEDULED_AT_
- `result`: `_RESULT_REF_`

Inputs:

```json
_JOB_INPUTS_
```

## 3. Target deliverable

_JOB_TARGETS_

Target paths:

_JOB_PATHS_

_JOB_EXECUTION_

## 4. Completion steps

1. Update the target deliverables according to the instructions and the inputs.
2. Run the formatting and static checks that are needed.
3. Fill in the required sections of the result, and do not finish with a `_TODO_` left.

## 5. When to exit with an error

- Exit with an error if inputs are missing, the target is unknown, or a check is not resolved.
- The agent itself does not change the state or the checkpoint of the job run. The runner reflects the exit result.

_COMMON_CONVENTIONS_
