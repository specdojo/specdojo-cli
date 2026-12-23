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

fully-guided is only for polishing an existing deliverable. Drafting from a template, and researching and choosing new values, are done with draft. If the target deliverable is not created yet or holds only context, record in the result that a draft is needed, and hand it off to draft.

If `_CONTEXT_:` is left in the deliverable, neither reflect the instruction in the text nor delete it. Leave the original instruction, the places not reflected, and the draft that is needed as open questions in the `Approach and use of kata` section of the result, and hand them off to draft. In an executor / reporter pipeline, write them in the `handoff` of the report, and the reporter and the runner copy them to the result.

Actually read the specified files of the rulebook / recipe / sample declared as needed for the target deliverable, and refer to them according to the following roles. Do not substitute memory or guesses for reading them.

Reference files (resolved from the rulebook ID in the deliverable catalog and the rulebook frontmatter. `_MISSING_` means `undecided`, `not-needed`, not prepared, or not applicable because of `kind: generated`. In fully-guided, normally only `not-needed` items fall under it):

- rulebook: `_RULEBOOK_REF_`
- Rulebooks to apply together (such as notation): _RULEBOOK_INCLUDES_
- recipe: `_RECIPE_REF_`
- sample: `_SAMPLE_REF_`

1. rulebook: Unless it is `_MISSING_`, read the specified rulebook, and check, as the basis for the structure, that the deliverable meets all the required elements and does not conflict with the prohibited content.
2. Rulebooks to apply together: Unless they are `_MISSING_`, read each file, and follow the rules that the main rulebook delegates to them, such as those for notation. If they contradict the main rulebook, treat the main rulebook as authoritative.
3. recipe: Unless it is `_MISSING_`, read the specified recipe, and build the content along the questions, viewpoints, and steps for going deeper that it shows.
4. sample: Unless it is `_MISSING_`, read the specified sample, and check the form of a completed example that meets the requirements of the rulebook (sections, tables, and the level of detail of the text). Use the sample only as a reference for the form, and do not copy its business content, proper nouns, or values to the target deliverable.

Do not read the template when polishing. Align the level of detail, writing style, expressions, and section structure with the existing target deliverable as the basis. Use the sample only as a reference for places where the existing target deliverable has no corresponding text, or where you cannot judge how to turn a requirement of the rulebook into a form. If the existing target deliverable and the sample differ in form, give priority to the existing target deliverable as long as it is within what the rulebook allows. If several documents contradict each other on how to write, treat the rulebook as authoritative.

### Findings expanded from the grade result

_GRADE_FINDINGS_

`cause` shows where the cause lies. A finding with `kata:<kind>` also needs a correction on the deliverable side, so handle every finding listed in this plan. The upkeep of the kata is done in the corresponding maintenance phase.

Resolve each finding expanded in the plan against the basis for the judgment under the same viewpoint ID as its message. If a finding is unresolved, lacks a basis, or cannot be judged, record the reason and the next action in the `Approach and use of kata` section of the result. Do not edit the grade result sidecar directly in this task, because it is updated by the next grade.

The documents that you may refer to are limited to the declared ones. Specifically, they are the target deliverable, the rulebook / the rulebooks to apply together / recipe / sample in this section, the `depends_on` deliverables in the `Target deliverable` section, `based_on` in the frontmatter of the target deliverable, the project context (`project_context`), `Inputs` of the ticket, and `brief` of the catalog. In addition, refer, as read-only, to the implementation evidence listed under “Implementation evidence and missing dependencies” below. `Inputs` and `brief` are omitted when they have no value. Do not search for or refer to other project documents, implementation, or external information not declared there on your own. Base the polishing only on the declared material and the text of this plan itself (the phase description and the completion goals), and even if something is missing, do not read undeclared documents to fill it in. Do not fill in what you still cannot judge by guessing. Leave the open question as a _TODO_ / _ASSUMPTION_.

This section contains the whole reference policy of fully-guided that is needed to carry out this task. Only if you want to check, refer to [[specdojo:approach-reference]] for the definition of the approaches as a whole (the comparison with other approaches), and to [[specdojo:ryu-guide]] for their use in review.

### Implementation evidence and missing dependencies

The following references are the read-only implementation evidence expanded from `evidence_refs` in the deliverable catalog. Do not include them in `targets`, the scope allowed for changes, or the targets of commits.

_IMPLEMENTATION_EVIDENCE_

Use each source for its own purpose: the implementation evidence as the basis for the facts of the current behavior, the rulebook for how to write, and `depends_on` and `Inputs` of the ticket for the intended specification. When they differ, do not adjust to the implementation unconditionally. Reflect only the current behavior that has a basis for its approval, and for an unapproved gap, keep the intended specification and record the gap in the result. Do not guess the purpose, business decisions, or future policy from the implementation.

“not created yet” in `depends_on` means that there is no text to refer to yet. Do not exit with an error only because a dependency is not created yet, and proceed with the material that exists. Do not fill in its content by guessing. Where it is needed, leave a _TODO_ / _ASSUMPTION_ with the missing basis and the next action.

### 4.1. When a required kata is missing or thin

- If a rulebook / recipe that is not `not-needed` does not exist, or is so thin that it does not work as a basis, record that fact and your decision in the `Approach and use of kata` section of the result.
- Make up for what is missing with the other kata that exist, the `depends_on` deliverables (all of them documents listed in the plan), and the existing target deliverable. Do not leave a review viewpoint unmet because a kata is missing.
- Use the existing target deliverable as the skeleton of the section structure, and when you are unsure, treat the structure of the rulebook as authoritative.
- Even if you judge that the kata itself needs to be prepared, do not do preparation beyond the scope of this task. Leave it in the handoff.

### 4.2. How to treat existing text

- If the target deliverable has existing text, first check its content, and respect it. As a rule, do not discard existing text or rewrite it entirely. Add and strengthen what is missing on the basis of the existing text.
- Correct a place that falls under any of the following, even if it is existing text. Keep every correction to the minimum, confined to the place concerned.
  - A place that clearly contradicts the latest decisions in `depends_on`.
  - A place where a required element of the rulebook checked in step 1 is missing, a place that conflicts with the prohibited content of the rulebook, and a place that does not conform to the section structure that the rulebook defines.
  - A place where the same content is repeated in more than one place within the same deliverable.
  - Text that contributes neither to the required elements of the rulebook nor to the `done_criteria` shown under “Completion goals”.
- If none of the above applies (for example, improving completeness, consistency, or readability), do not correct the text for that reason alone. If the existing text is within what the rulebook allows (for example, one choice where several structures are accepted), do not rewrite it into a more detailed structure or longer text in order to look consistent with other sections.
- Correct a nonconformity with the rulebook by moving the existing text into the section structure of the rulebook while keeping its content, adding the missing required elements, and changing the forms of writing that fall under the prohibited content. Do not rewrite the content entirely. If it is not clear where existing text should move, do not remove it unless it falls under what to remove below. Leave it in the section whose content is closest, and record that decision in the result.
- For duplicate text, choose the one most suitable place as the source of truth and merge the text there, and replace the other places with a summary or a reference to the section that is the source of truth. If merging would lose information, bring what is missing into the source of truth before you tidy up the other.
- Remove text that contributes neither to the required elements of the rulebook nor to `done_criteria`. Removal is an exception to respecting existing text, and recording the rationale in the result is what justifies it.
- If you cannot judge whether existing text is outdated, whether something is a nonconformity with the rulebook or an intended deviation, or whether text contributes to the required elements or `done_criteria`, do not discard it. Leave the open question as a _TODO_ / _ASSUMPTION_.
- Leave the rationale for adding, correcting, merging, and removing text in the `Approach and use of kata` section of the result. For removed and merged text, record the places and the basis at a level of detail that can be traced later.

### 4.3. Do not make details concrete without a basis

- Add new concrete text that describes the actual state of the implementation or configuration, such as file paths, commands, and setting values, only when it can be supported within the declared reference scope of this section (the rulebook / the rulebooks to apply together / recipe, the `depends_on` deliverables, `based_on`, the project context, `Inputs` of the ticket, and `brief` of the catalog). The sample is a completed example in a different context, so do not use it to support concrete text in the target deliverable.
- Even if existing text is ambiguous or incomplete (for example, only a file name without a path, or a value not decided), do not make it concrete by guessing when there is no support. Do not add plausible values as facts only to raise completeness.
- Where there is no support and you cannot judge, keep the existing ambiguous text and leave the open question as a _TODO_ / _ASSUMPTION_.

### 4.4. Record the rationale

Leave the documents you referred to, the documents you did not refer to, and the rationale in the result. Record them in the following place.

- How you used each of the rulebook / recipe / sample, the places where you treated the rulebook as authoritative in a contradiction, how you handled missing or thin kata, the basis for adding, correcting, merging, and removing existing text, and the places where you held back from making details concrete, with the reasons: the `Approach and use of kata` section of the result.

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
