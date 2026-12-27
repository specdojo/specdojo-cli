---
specdojo:
  id: specdojo:exec-human-finalize-recipe
  type: recipe
  status: draft
  rulebook: none
  translated_from:
    locale: ja
    source_hash: f01655668ccc0db5ecd60f77e41bec1a4f4bfc2478ceb8da9b36ac083c3ccfc3
    date: "2026-12-28"
---

# Human Finalize Execution Recipe

This recipe shows the procedure for checking, correcting, and finalizing a finalize task with `execution: human` using only the result, without a plan.

## 1. How to use this recipe

- Claim a human task that has become Ready, and use the generated result as the entry point of the work.
- Identify what to check and the done criteria from `targets` and the checklists in the result.
- Perform the check, the necessary corrections, the promotion to `ready`, and the finalization decision, and leave the evidence in the same result.
- This execution covers the purpose and done criteria of the task (Why), the targets to finalize and the state to reach (What), and the validation, corrections, and finalization decision (How), and the outcome of each of the `done_criteria` is tracked in the same result (Trace).

## 2. Information to collect before execution

| Item                     | Information to collect                                                                                      |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Task                     | Task ID, `approach`, who executes it, and the current exec state                                            |
| What is checked          | The documents resolved with the doc-index from `targets` in the result frontmatter                          |
| Done criteria            | `done_criteria` expanded into “Confirmation checklist” in the result                                        |
| Targets to finalize      | The deliverables and kata expanded into “Targets to finalize” in the result                                 |
| Validation method        | The formatting, static checks, and schema validation that apply to the target documents                     |
| Evidence of the decision | The reason for approval or sending back, the corrections made during the check, and handoffs to later tasks |

## 3. Overall execution procedure

1. Run `specdojo exec refresh --project <project-id>`, and check that the target task is Ready. refresh does not generate a human plan.
2. Claim the task with `specdojo exec claim --project <project-id> --task <task-id> --by <actor> --msg "<message>"`, and open the generated result.
3. Check `targets` in the result frontmatter, and resolve the target documents with the doc-index.
4. Check the completed version according to “Confirmation checklist” in the result, and if an item cannot be satisfied, make the minimum correction.
5. For `approach: bootstrap-finalize`, also perform “Kata check”, and delete the rows of types that do not exist.
6. Perform the formatting, static checks, and schema validation that the target documents need, and update `status` of the documents that can be finalized to `ready`.
7. Fill in the checklists, the finalization decision, and the notes in the result with the actual results.
8. When you approve, record completion with `specdojo exec complete --project <project-id> --task <task-id> --by <actor> --msg "<message>"`, and update the next Ready tasks with `specdojo exec refresh --project <project-id>`. When the project setting `finalize.require_approval` is `true`, `exec complete` is refused unless the finalization decision is read as an approval. Follow the correction shown in the reason for the refusal, and rewrite the finalization decision before you record completion.
9. When you send back, record the reason and the next action in the result, and stop the task with `specdojo exec block --project <project-id> --task <task-id> --by <actor> --msg "<reason>"`. While the finalization decision remains send back, `exec complete` is refused. After the corrections, claim the task again, recheck with the same result, and rewrite the finalization decision to approve before you record completion. When the correction does not fit this task, register it with `specdojo register add`.

## 4. Performing each check

### 4.1. Identifying the targets and the done criteria

- Questions: What do you finalize, and where are the done criteria expanded?
- Treat the first entry of `targets` as the main deliverable, and the rest as the kata that correspond to the approach.
- For what to check, use the values written into the result, and do not infer it from the names in the schedule or from past plans.
- If the checklist has not been expanded, do not finalize; send the task back as a failure to resolve the catalog.

### 4.2. Final check of the deliverable

- Questions: Which statement is the basis for satisfying each of the done criteria, and does validation pass after the corrections?
- For each of the `done_criteria`, check which statement in the completed version satisfies it.
- Check that no `_CONTEXT_:` remains unincorporated in the body of the targets to finalize. If any remains, do not approve; record the original instruction and the place it applies to in the notes, and send the document back to `draft`.
- After a correction, run the validation for the target format again, and leave no errors.

### 4.3. Final check of the kata

- Questions: Can it be reused as kata, and has this change not degraded it?
- For a rulebook, check that the section structure, required items, prohibited content, and assessment criteria are consistent with the completed version.
- For a recipe, sample, or template, check according to its type that it can be reused as a creation procedure, a completed example, or a skeleton.

### 4.4. Finalization decision and record

- Questions: Is the basis for approval complete, and if you send back, what has to be corrected before it can be rechecked?
- Use `judgement: approve` only when all the checks and promotions are finished.
- Use `judgement: send back` when any item is unmet, there is a validation error, or a target cannot be resolved.
- In the notes, leave specific descriptions of whichever apply: the corrections made, the reason for sending back, and the next action needed.

## 5. Going deeper

1. Map the wording of each of the `done_criteria` one to one to the place in the deliverable that is its basis.
2. When the basis is spread over several documents, check that this does not go beyond the responsibility of the main deliverable.
3. When a correction is needed, identify the minimum difference that satisfies the unmet condition.
4. After the correction, recheck the basis and the validation results, and update the check marks in the result.

## 6. Good and bad examples

| Viewpoint               | Good example                                                                | Bad example                                                          |
| ----------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Identifying the targets | Resolve `targets` in the result with the doc-index                          | Infer the paths from the task ID or an old plan                      |
| Checking completion     | Check the basis for each of the `done_criteria`, then check it off          | Only glance over the document and check everything off at once       |
| Range of corrections    | Add only the minimum difference needed for the unmet conditions             | Mix improvements unrelated to finalization into the same work        |
| Finalization decision   | Send back with a reason if any item has not been checked                    | Approve while leaving blanks or unchecked items                      |
| Evidence                | Record the corrections, validation results, and decision in the same result | Rely only on verbal confirmation or the memory of the person working |

## 7. Viewpoints

| Viewpoint | Assessment                                                                                                                  |
| --------- | --------------------------------------------------------------------------------------------------------------------------- |
| Trace     | The targets, the done criteria, the targets to finalize, and the outcome of the decision can be traced with only the result |
| Range     | Documents not included in `targets` are not mixed into the finalization work                                                |
| Checks    | No unchecked item remains in the `done_criteria` or in the check of the kata                                                |
| Decision  | The promotion to `ready` matches the finalization decision, and the reason for sending back can be assessed                 |

## 8. Final checks

- The result frontmatter has `execution: human`, `approach`, and `targets`.
- No `_TODO_`, blank decision, or unprocessed check item remains in the result.
- The validation of the targets to finalize has succeeded, and `status` of the approved targets is `ready`.
- For each of the `done_criteria`, the target that was checked, the validation or correction that was performed, and the basis of the finalization decision correspond.
