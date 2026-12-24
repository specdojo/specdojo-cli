_FRONTMATTER_

# Edit Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

## 2. Source deliverables and edit targets

Source deliverable:

- `name`: _DELIVERABLE_NAME_
- `depends_on`: _DELIVERABLE_DEPENDS_ON_
- `overview`: _DELIVERABLE_OVERVIEW_
- `path`: `_DELIVERABLE_PATH_`
- `result`: `_RESULT_REF_`

Edit target (resolved from the sample declaration in the rulebook frontmatter):

- `kind`: sample
- `path`: `_SAMPLE_REF_`
- `state`: `_SAMPLE_STATE_`

For `existing`, edit the existing document, and for `missing`, create a new one at the declared path. `unresolved` means that the path cannot be resolved from the declaration. Do not guess it from the naming rules and create it. Exit with an error.

_PROJECT_CONTEXT_

## 3. Points to write from the owner role

Write the deliverable from the perspective of the role given in `owner` in the frontmatter. The responsibilities of the owner role, and the review viewpoints that the role emphasizes, are as follows.

- owner role: **_OWNER_ROLE_LABEL_**
- Responsibilities: _OWNER_ROLE_NOTE_

Review viewpoints that this role emphasizes:

_OWNER_ROLE_VIEWPOINTS_

## 4. Approach

Switch the direction of reference to “deliverable → sample”, and edit the sample tied to the target deliverable as “what is being revised”. Judge after actually reading not only the source deliverable, the review results, and the conventions of the target domain, but also the norms that the findings point to. Do not substitute memory or guesses for reading them.

### Findings expanded from the grade result

_GRADE_FINDINGS_

### Findings from deliverables whose cause is the kata

_KATA_CAUSE_FINDINGS_

Check `source=grade` / `source=condense` of each record. For grade, read the deliverable, line, viewpoint, and content. For condense, read the result, the place before the correction, the category, the way it was corrected, and the reason. Compare them with `cause.location`, and check the place concerned in the kata being revised. Use the condense records in this section as a basis for revising the kata as well, and refer to `vp-arc-conciseness` for the judgment. Apply the following steps to the findings in this section and to the findings of the grade of the kata itself.

1. Read the sample being revised, and understand its current level of detail, writing style, and way of writing tables.
2. Whatever their severity, read the basis for the judgment under the same viewpoint ID as the message of each finding expanded in the plan as the requirement for the correction. From the message and the basis for the judgment, identify the norm that the finding is based on, read the documents needed among the rulebook and recipe that can be traced from the frontmatter of the target sample and the relevant authoring standard, and correct the places concerned so that the problem pointed out is resolved. For a finding that points out a structural inconsistency with the rulebook, compare the sample with the rulebook as authoritative, whether or not there is a deliverable.
3. After the correction, confirm against the basis for the judgment that the problem of each finding is resolved. For a finding that is unresolved, lacks a basis, or cannot be judged, record the reason and the next action in the `Approach and use of kata` section of the result. Do not edit the grade result sidecar directly in this task, because it is updated by the next grade.
4. On the basis of several deliverables, review results, and the conventions of the target domain, revisit whether the level of detail, writing style, and way of writing tables are appropriate as a completed example.
5. Restructure the sample into the smallest example that meets the required items of the rulebook and does not conflict with its prohibited content, and avoid copying a real deliverable as it is.
6. Revise existing text that is not consistent with the basis or is outdated, and keep the text that is consistent.

A later grade checks that correcting the findings caused no loss of structure or consistency. Do not start a grade in this task.

Follow [[specdojo:sample-authoring-standard]] for the revised sample (the source of truth for its structure, writing rules, and prohibited content). Update it so that its text does not contradict the rulebook / recipe (treat the rulebook as authoritative for the structure, required items, and prohibited content).

See “How to maintain kata” in [[specdojo:ryu-guide]] for the definition of the approaches as a whole. This section contains everything about how to proceed with sample maintenance that is needed to carry out this task.

### 4.1. When there is not enough basis for a revision

- Defer a finding for lack of a basis only when you cannot decide on the revision even after checking the message and the basis for the judgment of the finding, the rulebook / recipe that can be traced from the target sample, the relevant authoring standard, and the available deliverables, review results, and conventions of the target domain. Do not defer it only because there is no deliverable or review result.
- When you defer it, record the material you checked, the reason you could not judge, the missing basis, and the next action in the `Approach and use of kata` section of the result.
- Do not revise the sample by guessing while the basis is insufficient. Limit the revision to the scope you are certain of, and leave the rest in the handoff.
- If the sample being revised does not exist, create it from the set of deliverables used as the basis.

### 4.2. Record the rationale

Leave the norms, deliverables, and review results used as the basis for the revision, and the rationale, in the result. Record them in the following place.

- The norms, deliverables, and review results used as the basis, the text revised and kept with the basis, and the places where you treated the rulebook as authoritative in a contradiction: the `Approach and use of kata` section of the result.

## 5. Completion steps

1. Update the sample as described under “What to do in this phase”.
2. Run the formatting and static checks that the common conventions require.
3. Fill in the `Work done`, `Changed files`, and `Approach and use of kata` sections of the result. This is required to complete the task, so do not finish with a _TODO_ left (see the common conventions for details).

## 6. When to exit with an error

- Exit with an error (exit code 1) if a dependency is unresolved, the target files are unknown, or a lint/test failure is not resolved.
- Write the reason to standard error (for example, `blocked: <reason>; need=<next action>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
