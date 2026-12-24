_FRONTMATTER_

# Edit Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

## 2. Target deliverable

- `name`: _DELIVERABLE_NAME_
- `depends_on`: _DELIVERABLE_DEPENDS_ON_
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

- Check `approach` in the frontmatter of the exec plan.
- If `approach` is `rulebook-maintenance` / `recipe-maintenance` / `sample-maintenance` / `template-maintenance`, switch the direction of reference to “deliverable → target kata” and proceed.
- Otherwise, check whether the rulebook / recipe / sample / template tied to the target deliverable exist, and decide the reference scope according to `approach`.
  - `fully-guided`: Use the rulebook / recipe / sample / template according to their roles (base the structure, required elements, and prohibited content on the rulebook, the building of the content on the recipe, the level of detail, writing style, and way of writing tables on the sample, and the skeleton on the template, and fill in every placeholder).
  - `recipe-guided`: Build the content only with the structure, questions, and viewpoints that the recipe shows (even if the rulebook / sample exist, do not use them as the basis for the structure or writing style).
  - `freeform`: Build the content by giving priority to actual examples of similar deliverables and the project context over the kata.
  - If it is not specified, use all the kata that exist (rulebook / recipe / sample / template) according to their roles.
- If several documents contradict each other, treat the rulebook as authoritative in an `approach` whose reference scope includes the rulebook (such as `fully-guided`).
- In every `approach` except `freeform` and the kata maintenance approaches (`*-maintenance`), limit the documents you may refer to to those listed in this plan (the rulebook / recipe / sample / template tied to the target deliverable, the `depends_on` deliverables in the `Target deliverable` section, and the project context). Do not search for or refer to other project documents not listed in the plan on your own.
- In every `approach` except `freeform` and the kata maintenance approaches, respect the existing text of the target deliverable. As a rule, do not discard existing text or rewrite it entirely. Correct, to the minimum, only the places that clearly contradict the latest decisions in `depends_on` and, in an `approach` whose reference scope includes the rulebook, missing required elements of the rulebook, conflicts with its prohibited content, and a section structure that does not conform to it. Add and strengthen what is missing on the basis of the existing text. Correct a nonconformity with the rulebook by moving the sections while keeping the existing text and by adding the required elements. In addition, for text repeated within the same deliverable, choose one place as the source of truth and merge the text there, and remove text that contributes neither to the required elements of the kata in the reference scope nor to `done_criteria`. Record the rationale for merging and removing in the result. If none of the above applies (for example, improving completeness, consistency, or readability), do not correct the text for that reason alone. If the rulebook allows several structures, do not rewrite the text into a more detailed structure in order to look consistent with other sections.
- In every `approach` except `freeform`, add new concrete text that describes the actual state of the implementation or configuration, such as file paths, commands, and setting values, only when it can be supported by the documents in the reference scope. Even if existing text is ambiguous or incomplete, do not make it concrete as a fact only to raise completeness when there is no support.
- In `freeform` or the kata maintenance approaches, if a document does not exist or is outside the reference scope, judge from the other documents that exist, similar deliverables, and the conventions of the target domain. In any other `approach`, do not fill in what you cannot judge (including the places left as they are for lack of support) by guessing. Leave it as a _TODO_ / _ASSUMPTION_. In every case, leave the basis for the judgment in the deliverable or the result.

See [[specdojo:ryu-guide]] for details.

## 5. Completion goals

The goals this deliverable must meet (`done_criteria` in the deliverable catalog) are shown in two groups: the goals of the owner role, and fitness as input for the downstream roles. While writing along the kata as described under “Approach”, aim to meet the goals of the owner as the goals of creation. For the items of the downstream roles, go only as far as making the document work, at the minimum, as input from which each role can create the deliverables it is responsible for, and do not build the content that belongs to each of those roles into the deliverable (one document, one responsibility). Do not verify the fitness for the downstream roles, and do not run self-reviews or correction loops by viewpoint. Leave the verification from multiple viewpoints to the independent review task that follows.

_DONE_CRITERIA_GOALS_

## 6. Completion steps

1. Update the deliverable as described under “What to do in this phase” and “Approach”.
2. Check whether the “Completion goals” are met, and add to or strengthen the text where something is missing (do not run self-reviews or re-check loops by viewpoint).
3. Run the formatting and static checks that the common conventions require.
4. Fill in the `Work done`, `Changed files`, and `Approach and use of kata` sections of the result. This is required to complete the task, so do not finish with a _TODO_ left (see the common conventions for details).

## 7. When to exit with an error

- Exit with an error (exit code 1) if a dependency is unresolved, the target files are unknown, or a lint/test failure is not resolved.
- Write the reason to standard error (for example, `blocked: <reason>; need=<next action>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
