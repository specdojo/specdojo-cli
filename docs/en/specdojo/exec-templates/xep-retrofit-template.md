_FRONTMATTER_

# Edit Plan: _TASK_ID_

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

The following references are read-only input for the investigation, expanded from `evidence_refs` in the deliverable catalog. Do not include them in `targets`, the scope allowed for changes, or the targets of commits.

_IMPLEMENTATION_EVIDENCE_

## 4. Role of the evidence

Use each basis for the following responsibility. Do not regard the implementation alone as the source of truth for the intended specification.

| Basis                                                        | Role                                          | Main points to check                                                                 |
| ------------------------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------ |
| Implementation evidence                                      | Basis for the current behavior (AS-IS)        | Inputs and outputs, processing, status transitions, exceptions, constraints          |
| Existing deliverables, `depends_on`, and the project context | Basis for the intended specification          | Purpose, business decisions, approved changes, future policy                         |
| `done_criteria` in the deliverable catalog                   | Purpose that the deliverable must meet        | Scope of the content, judgment of completion, information that downstream users need |
| rulebook                                                     | Basis for the document structure and notation | Required elements, prohibited content, rules of expression                           |

Rulebooks to apply together (such as notation): _RULEBOOK_INCLUDES_

## 5. Points to write from the owner role

Write the deliverable from the perspective of the role given in `owner` in the frontmatter.

- owner role: **_OWNER_ROLE_LABEL_**
- Responsibilities: _OWNER_ROLE_NOTE_

Review viewpoints that this role emphasizes:

_OWNER_ROLE_VIEWPOINTS_

## 6. Approach

1. Check whether the target deliverable exists, and if it does, read the existing text first. Also read `depends_on` and the project context, and extract the intended specification.
2. Actually read all the paths listed under “Implementation evidence”, and organize the current behavior you confirmed, mapped to the paths you referred to. If code outside the list needs to be added as a basis, do not change anything, and record it in the result as scope not checked.
3. Compare the current behavior, the intended specification, and `done_criteria`, and classify each point as matching, a gap, not confirmable from the implementation, or not checked. Do not guess the purpose, business decisions, or future policy from the implementation.
4. Choose to keep, partly reflect, rebuild, or add by the following decision criteria.

| Decision       | Condition                                                                                                                                                                              | Action                                                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Keep           | The existing document meets the current behavior and the intended specification, and also conforms to the required elements, prohibited content, and section structure of the rulebook | If there is no error or omission, change nothing and record only the result of the comparison                                      |
| Partly reflect | The existing structure is valid, but approved current behavior is missing or outdated, or the document does not conform to the required elements or section structure of the rulebook  | Update only the places concerned. Correct a nonconformity with the rulebook by moving the sections while keeping the existing text |
| Rebuild        | The existing structure cannot meet `done_criteria` or the section structure of the rulebook, and restructuring is clearer than local corrections                                       | Restructure the document while keeping the valid decisions and terms                                                               |
| Add            | The target deliverable does not exist, and `path` and `done_criteria` are defined in the catalog                                                                                       | Create it according to the rulebook and the catalog                                                                                |

After the decision, work in the following order.

1. Reflect in the deliverable the places where the implementation and the intended specification match, and the places where the change of the implementation is approved and only the document is outdated. For a gap whose basis for approval cannot be confirmed, do not adjust to the implementation unconditionally. Keep the intended specification in the deliverable, and leave the gap in the result as a candidate for a PJR or a later review finding.
2. Do not edit the implementation evidence. If the implementation needs a correction, do not mix it into this task. Hand it off as a separate task.

### 6.1. Record the rationale

Record at least the following in the result.

- The paths of the implementation evidence you actually referred to, and the current behavior you extracted from them
- The decision you chose (keep, partly reflect, rebuild, or add) and the basis
- What you reflected in the deliverable
- The gaps not reflected, and a proposal of whether the implementation or the document should be changed
- The scope not checked, such as paths, branches, and external dependencies that you could not investigate

This section contains everything about how to proceed with retrofit that is needed to carry out this task. Refer to [[specdojo:approach-reference]] only if you want to check the definition of the approaches as a whole.

## 7. Completion goals

_DONE_CRITERIA_GOALS_

## 8. Completion steps

1. Update or add the deliverable as described under “Approach”.
2. Confirm that the “Completion goals” are met, and that matches with the implementation, gaps, and the scope not checked can be told apart.
3. Run the formatting and static checks that the common conventions require.
4. Fill in the work done, the changed files, and the rationale in the result. Do not finish with a placeholder left.

## 9. When to exit with an error

- Exit with an error (exit code 1) if `evidence_refs` is missing, the implementation evidence does not exist, the target path is unknown, or a lint/test failure is not resolved.
- Write the reason to standard error (for example, `blocked: <reason>; need=<next action>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
