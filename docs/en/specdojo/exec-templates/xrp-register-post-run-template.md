_FRONTMATTER_

# Register Post-run Review Plan: _ITEM_ID_ _ITEM_TITLE_

## 1. What to do in this phase

Check the changes that `exec run --register` integrated, in read-only mode, and judge whether the register item can be closed automatically.

This review judges whether the register item is complete. It does not grade the deliverable. Do not use the presence or freshness of the grade sidecar as a condition. The verdict is one of `complete`, `complete-with-findings`, and `incomplete`.

## 2. What to check

- Register item: `_ITEM_PATH_`
- edit plan: `_EDIT_PLAN_REF_`
- edit result: `_EDIT_RESULT_REF_`
- executor evidence: `_EDIT_EVIDENCE_REF_`
- Commit before integration: `_BASE_COMMIT_`
- Commit after integration: `_OUTPUT_COMMIT_`
- review result: `_RESULT_REF_`

## 3. Done criteria

1. The Done criteria of the register item are compared with the edit result, the integrated diff, and the validation results.
2. The diff of `_BASE_COMMIT_.._OUTPUT_COMMIT_` contains no change outside the scope.
3. The edit result and the executor evidence contain no failure, no required validation left undone, and no unresolved handoff that prevents completion.
4. The verdict is `complete` when the done criteria are met, `complete-with-findings` when the item can be completed with minor findings left, and `incomplete` when something is unmet, lacks a basis, or failed validation.
5. The review executor runs only read-only commands for checking, and does not change the deliverables, the register item, or the edit plan/result.

## 4. Decision steps

1. Read the overview and done criteria of the register item, the edit plan, and the edit result.
2. Run `specdojo git -- diff --stat _BASE_COMMIT_.._OUTPUT_COMMIT_` and `specdojo git -- diff --name-status _BASE_COMMIT_.._OUTPUT_COMMIT_`, and read the diff itself for the same range as needed.
3. If there is executor evidence, check the list of changes, the validation results, the reason for a block, and the handoff. If `_EDIT_EVIDENCE_REF_` is `-`, state in the rationale the scope you can confirm from the edit result and the diff.
4. For each done criterion of the ticket, record specifically the basis on which it is met, or what is unmet.
5. In the "Grade result check" section of the result, write that this review does not use the grade and that you checked the validation results of the edit.

## 5. Completion steps

1. Fill in every section of the review result.
2. Record one of `complete`, `complete-with-findings`, and `incomplete` in `decision`.
3. Exit with code 0 when the review itself was completed, whatever the verdict.

## 6. When to exit with an error

- Exit with code 1 when the register item, the edit plan/result, or the integrated diff cannot be read and the review itself cannot be completed.
- The review executor does not edit any file, including the review result. The reporter fills in the result.
