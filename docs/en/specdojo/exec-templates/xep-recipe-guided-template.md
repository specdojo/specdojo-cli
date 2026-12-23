_FRONTMATTER_

# Edit Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

## 2. Target deliverable

- `name`: _DELIVERABLE_NAME_
- `depends_on`: _DELIVERABLE_DEPENDS_ON_
- `Inputs` of the ticket: _REGISTER_INPUT_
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

Actually read the specified file of the recipe tied to the target deliverable, and refer to it as the main basis. Do not substitute memory or guesses for reading it.

The recipe used as the main basis (resolved from the rulebook frontmatter): `_RECIPE_REF_` (if it is `_MISSING_`, follow “When the recipe is missing or thin”).

1. recipe: Read the specified recipe, and build the deliverable along the structure, questions, viewpoints, and steps for going deeper that it shows.
2. Where the recipe gives no answer, fill it in so that it is consistent with the `depends_on` deliverables and the project context. The documents that you may refer to are limited to the recipe listed in this plan, the `depends_on` deliverables in the `Target deliverable` section, the project context, the read-only implementation evidence listed under “Implementation evidence and missing dependencies” below, and `Inputs` of the ticket. Do not search for or refer to other project documents or implementation not listed in the plan on your own, and do not fill in what you cannot judge by guessing. Leave the open question as a _TODO_ / _ASSUMPTION_.

The rulebook / sample / template are judged to be immature, so even if they exist, do not treat them as a required basis for the structure, writing style, or level of detail. If the instructions of the recipe contradict other documents on how to write, give priority to the recipe.

This section contains the whole reference policy of recipe-guided that is needed to carry out this task. Only if you want to check, refer to [[specdojo:approach-reference]] for the definition of the approaches as a whole (the comparison with other approaches), and to [[specdojo:ryu-guide]] for their use in review.

### Implementation evidence and missing dependencies

The following references are the read-only implementation evidence expanded from `evidence_refs` in the deliverable catalog. Do not include them in `targets`, the scope allowed for changes, or the targets of commits.

_IMPLEMENTATION_EVIDENCE_

Use each source for its own purpose: the implementation evidence as the basis for the facts of the current behavior, the recipe for how to write (in this approach the rulebook is not the basis for the structure or writing style), and `depends_on` and `Inputs` of the ticket for the intended specification. When they differ, do not adjust to the implementation unconditionally. Reflect only the current behavior that has a basis for its approval, and for an unapproved gap, keep the intended specification and record the gap in the result. Do not guess the purpose, business decisions, or future policy from the implementation.

“not created yet” in `depends_on` means that there is no text to refer to yet. Do not exit with an error only because a dependency is not created yet, and proceed with the material that exists. Do not fill in its content by guessing. Where it is needed, leave a _TODO_ / _ASSUMPTION_ with the missing basis and the next action.

### 4.1. When the recipe is missing or thin

- The recipe is the only main basis of recipe-guided, so if it does not exist, or is so thin that it does not work as a basis, record that fact and your decision in the `Approach and use of kata` section of the result.
- In that case, build the deliverable mainly from the `depends_on` deliverables and the text of this plan (the phase description and the review viewpoints), and state what you used as the basis in place of the recipe.
- Even if you judge that the recipe itself needs to be prepared, do not do preparation beyond the scope of this task. Leave it in the handoff.

### 4.2. How to treat existing text

- If the target deliverable has existing text, first check its content, and respect it. As a rule, do not discard existing text or rewrite it entirely. Add and strengthen what is missing on the basis of the existing text.
- Correct only the places that clearly contradict the latest decisions in `depends_on`, and keep the correction to the minimum that resolves the contradiction. If you cannot judge whether existing text is outdated, do not discard it. Leave the open question as a _TODO_ / _ASSUMPTION_.
- Leave the rationale for adding and correcting text in the `Approach and use of kata` section of the result.

### 4.3. Record the rationale

Leave the documents you referred to and the rationale in the result. Record them in the following place.

- The places where you referred to the recipe, the places where the recipe did not decide and you judged from supporting material, the reason you did not use the rulebook / sample / template as the basis and what you used as the basis instead, and the basis for adding to and correcting existing text: the `Approach and use of kata` section of the result.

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
