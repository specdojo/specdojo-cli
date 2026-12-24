_FRONTMATTER_

# Edit Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

## 2. Target deliverable

- `name`: _DELIVERABLE_NAME_
- `depends_on`: _DELIVERABLE_DEPENDS_ON_
- `based_on` (frontmatter of the target deliverable): _DELIVERABLE_BASED_ON_
- `Inputs` of the ticket: _REGISTER_INPUT_
- `brief` of the catalog: _DELIVERABLE_BRIEF_
- `overview`: _DELIVERABLE_OVERVIEW_
- `path`: `_DELIVERABLE_PATH_`
- `result`: `_RESULT_REF_`

_PROJECT_CONTEXT_

## 3. Points to write from the owner role

Write the deliverable from the perspective of the role given in `owner` in the frontmatter. The responsibilities of the owner role, and the review viewpoints that the role emphasizes, are as follows.

- owner role: **_OWNER_ROLE_LABEL_**
- Responsibilities: _OWNER_ROLE_NOTE_

Review viewpoints that this role emphasizes:

_OWNER_ROLE_VIEWPOINTS_

## 4. Approach

draft is the approach of investigating the scope delegated in the context and drafting the deliverable. Read the context that a person wrote in the template, and distinguish the scope delegated for research and selection from the premises already decided. If the deliverable is not created yet, use the template as the skeleton. If there is an existing draft, respect it and add to it. Do not include the preparation of new kata that are needed in the scope of this task. Hand it off.

Even when no person has written any context, draft from the template if the deliverable is not created yet. Fill in the content whose basis can be confirmed from the rulebook / recipe / sample and the declared preceding deliverables and premises, and do not read the absence of context as a delegation of research and selection. For values without a basis and decisions that are not delegated, leave a _TODO_ / _ASSUMPTION_ and the next action.

### 4.1. Reference scope

The documents and information that you may refer to are as follows. Actually read the material that exists. Do not fill in an undeclared item by guessing.

- rulebook (structure, required elements, and prohibited content): `_RULEBOOK_REF_`
- Rulebooks to apply together (such as notation): _RULEBOOK_INCLUDES_
- recipe (questions and how to build the content): `_RECIPE_REF_`
- sample (level of detail, writing style, and expressions of a completed example): `_SAMPLE_REF_`
- template (the template to start from): `_TEMPLATE_REF_`
- The `depends_on` deliverables of the target deliverable and `based_on` in its frontmatter (shown under “Target deliverable”).
- The implementation evidence listed under “Implementation evidence and missing dependencies” (read-only).
- The project context (`project_context`).
- `Inputs` of the ticket and `brief` of the catalog (shown under “Target deliverable”, and omitted when they have no value).
- The context in the target deliverable (instructions written by a person, such as `_CONTEXT_:`).
- External information needed for the research and selection delegated in the context (with sources).

Use the rulebook as the basis for the structure, and treat the rulebook as authoritative when documents contradict each other on how to write. Use the sample as a reference for the form, and do not copy its business content, proper nouns, or values as facts of the target deliverable. `_MISSING_` means not declared, not prepared, or not applicable. Record in the result that a required kata is missing or thin, and proceed with the kata that exist, the target deliverable, and the context above.

### 4.2. Implementation evidence and missing dependencies

The following references are the read-only implementation evidence expanded from `evidence_refs` in the deliverable catalog. Do not include them in `targets`, the scope allowed for changes, or the targets of commits.

_IMPLEMENTATION_EVIDENCE_

Use each source for its own purpose: the implementation evidence as the basis for the facts of the current behavior, the rulebook for how to write, and `depends_on` and `Inputs` of the ticket for the intended specification. When they differ, do not adjust to the implementation unconditionally. Reflect only the current behavior that has a basis for its approval, and for an unapproved gap, keep the intended specification and record the gap in the result. Do not guess the purpose, business decisions, or future policy from the implementation.

“not created yet” in `depends_on` means that there is no text to refer to yet. Do not exit with an error only because a dependency is not created yet, and proceed with the material that exists. Do not fill in its content by guessing. Where it is needed, leave a _TODO_ / _ASSUMPTION_ with the missing basis and the next action.

### 4.3. Permission to research, draft, and make details concrete

1. From the context, identify the responsibility of the target deliverable, the fixed premises, and the scope delegated for research and selection. If an instruction is ambiguous, do not extend the selection to a scope that is not delegated.
2. Only within the scope delegated in the context, the rule “Do not make details concrete without a basis” is lifted, and you may research external information and decide values. When you choose a technology, a setting value, or the like, check the source, and explain the premises of the target and the reason for the selection.
3. Show the values you chose in the deliverable in a form that is clearly a “proposal”. Do not state them as existing decisions or as facts already implemented. Leave the sources and the reasons for the selection in the `Approach and use of kata` section of the result.
4. For the scope that is not delegated, leave a _TODO_ / _ASSUMPTION_ as before, and record the missing basis and the next action. Do not use information from external research as a reason to decide business matters or future policy that are not delegated.
5. For `_CONTEXT_:` in the deliverable, once you have reflected the instruction in the text, delete the marker and the original instruction, and copy the original instruction to the result. Record each original instruction paired with the place where it was reflected. In an executor / reporter pipeline, write the original instructions and the places where they were reflected in the `handoff` of the report, and the reporter and the runner copy them to the result. Do not delete an instruction that cannot be reflected. Record the reason it is not reflected and the next action.

### Findings expanded from the grade result

_GRADE_FINDINGS_

Resolve each finding expanded in the plan against the basis for the judgment under the same viewpoint ID as its message. If a finding is unresolved, lacks a basis, or cannot be judged, record the reason and the next action in the result. Do not edit the grade result sidecar directly in this task.

### 4.4. Record the rationale

In the `Approach and use of kata` section of the result, record the delegated scope, the kata and context you referred to, the source and the reason for the selection for each proposed value you chose, the original instructions reflected in the text, and the unresolved matters. For external information, attach information that lets the source be reached later, such as the URL or the document name. After the draft, the deliverable is polished with fully-guided, and a person finalizes it with finalize.

## 5. Completion goals

The goals this deliverable must meet (`done_criteria` in the deliverable catalog) are shown in two groups: the goals of the owner role, and fitness as input for the downstream roles. While writing along the kata as described under “Approach”, aim to meet the goals of the owner as the goals of creation. For the items of the downstream roles, go only as far as making the document work, at the minimum, as input from which each role can create the deliverables it is responsible for, and do not build the content that belongs to each of those roles into the deliverable (one document, one responsibility). Do not verify the fitness for the downstream roles, and do not run self-reviews or correction loops by viewpoint. Leave the verification from multiple viewpoints to the independent review task that follows.

_DONE_CRITERIA_GOALS_

## 6. Completion steps

1. Update the deliverable as described under “What to do in this phase” and “Approach”.
2. Check whether the “Completion goals” are met, and add to or strengthen the text where something is missing (do not run self-reviews or re-check loops by viewpoint).
3. Run the formatting and static checks that the common conventions require.
4. Fill in the work done, the changed files, and the approach and use of kata in the result. This is required to complete the task, so do not finish with a _TODO_ left (see the common conventions for details).

## 7. When to exit with an error

- Exit with an error (exit code 1) if the dependencies of the tools or packages needed for the work cannot be resolved, the path of the target file cannot be identified, or a lint/test failure is not resolved.
- Do not exit with an error only because a `depends_on` deliverable is not created yet or `evidence_refs` is missing. Do not guess the content of a dependency that is not created yet. Leave a _TODO_ / _ASSUMPTION_ and the next action.
- Write the reason to standard error (for example, `blocked: <reason>; need=<next action>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
