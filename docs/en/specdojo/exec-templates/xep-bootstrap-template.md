_FRONTMATTER_

# Edit Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

## 2. Target deliverable and kata

This phase creates and prepares the deliverable and its kata as one consistent set. Edit the deliverable itself and the rulebook / recipe / sample / template tied to it in the same task.

Deliverable (main target):

- `name`: _DELIVERABLE_NAME_
- `depends_on`: _DELIVERABLE_DEPENDS_ON_
- `overview`: _DELIVERABLE_OVERVIEW_
- `path`: `_DELIVERABLE_PATH_`

Kata (resolved from the declarations in the rulebook frontmatter):

- rulebook: `_RULEBOOK_REF_` (state: `_RULEBOOK_STATE_`)
- Rulebooks to apply together (such as notation): _RULEBOOK_INCLUDES_
- recipe: `_RECIPE_REF_` (state: `_RECIPE_STATE_`)
- sample: `_SAMPLE_REF_` (state: `_SAMPLE_STATE_`)
- template: `_TEMPLATE_REF_` (state: `_TEMPLATE_STATE_`)

`existing` means an existing document to edit, `missing` means a new document to create because there is no file at the declared path, and `unresolved` means that the path cannot be resolved from the declaration and that the need and the declaration must be checked. Do not guess the path of an `unresolved` kata from the naming rules and create it.

result: `_RESULT_REF_`

_PROJECT_CONTEXT_

## 3. Points to write from the owner role

Write the deliverable itself from the perspective of the role given in `owner` in the frontmatter. The responsibilities of the owner role, and the review viewpoints that the role emphasizes, are as follows.

- owner role: **_OWNER_ROLE_LABEL_**
- Responsibilities: _OWNER_ROLE_NOTE_

Review viewpoints that this role emphasizes:

_OWNER_ROLE_VIEWPOINTS_

## 4. Approach

First judge whether each of the rulebook / recipe / sample / template is needed against the conditions for creating kata. Create and prepare only the kata that are needed, as one set that does not contradict the deliverable or each other, and declare each recipe / sample / template that is not needed as `not-needed` in the rulebook frontmatter. If the rulebook itself is not needed, declare `rulebook: not-needed` in the deliverable catalog. Treat the deliverable as the main target, and reflect the rules, procedures, examples, and templates generalized from it in the kata that are needed. Actually read each target. If it exists, evaluate it and decide whether to keep, correct, or rebuild it. If it is needed but does not exist, create it.

The source of truth for the conditions for creating kata is `Conditions for creating and revising kata` in [[specdojo:kata-guide]]. Do not create a kata whose reference is `_MISSING_` if it is already declared as `not-needed` in the rulebook frontmatter. If it is `undecided`, judge whether it is needed, and either prepare the kata and declare its ID, or update the declaration to `not-needed`. An omitted field means that the kata is needed but not prepared, so include it in what you create.

### Findings expanded from the grade result

_GRADE_FINDINGS_

1. Findings on existing documents: Whatever their severity, read the basis for the judgment under the same viewpoint ID as the message of each finding expanded in the plan as the requirement for the correction, and correct the places concerned so that the problem pointed out is resolved. After the correction, confirm against the basis for the judgment that the problem is resolved. For a finding that is unresolved, lacks a basis, or cannot be judged, record the reason and the next action in the `Approach and use of kata` section of the result. Do not edit the grade result sidecar directly in this task, because it is updated by the next grade. A corrected document becomes a target of `grade plan --changed-only`, and a later grade checks that there is no loss of structure or consistency. Do not start a grade in this task.
2. Deliverable (main target): Keep it consistent with the decisions, terms, and constraints of `depends_on`, and write it with a focus on the responsibilities of the owner role. If there is existing text, evaluate it, keep the parts that can be used, correct the parts that are outdated or contradictory, and rebuild it if it does not fit the premises. If there are general viewpoints, terms, or standards that cannot be judged from internal information alone and the executing agent can search the web, get the related information and cite the source.
3. rulebook: Only when you judged that it is needed, generalize the structure of the deliverable, and organize the section structure, required items, prohibited content, and assessment criteria as rules that can be applied to deliverables of the same kind. Follow [[specdojo:rulebook-authoring-standard]] for the rulebook (the source of truth for its sections, frontmatter conventions, writing rules, and prohibited content).
4. recipe: Only when you judged that it is needed, organize the questions, viewpoints, steps for going deeper, and review viewpoints for making a good deliverable as a reusable procedure.
5. sample: Only when you judged that it is needed, make it the smallest completed example that conveys the level of detail, the writing style, and how to write tables. Generalize project-specific values or turn them into placeholders. Follow [[specdojo:sample-authoring-standard]] for the sample (the source of truth for its structure, writing rules, shared sample context, and prohibited content), and create it so that it does not contradict the rulebook / recipe.
6. template: Only when you judged that it is needed, make it a template that holds the skeleton of the sections and the placeholders. Do not bring in content specific to the deliverable. Follow [[specdojo:template-authoring-standard]] for the template (the source of truth for its structure, placeholder conventions, and prohibited content), and create it so that the filled-in result does not contradict the content structure of the rulebook.

Do not make the kata a straight copy of the deliverable. Generalize them into a form that can be reused for deliverables of the same kind. Treat the rulebook as authoritative for the structure, required items, and prohibited content, and align the recipe / sample / template so that they do not contradict it.

The documents that may serve as the basis for the content are limited to the targets listed in this plan (the deliverable, the rulebook / the rulebooks to apply together / recipe / sample / template), the `depends_on` deliverables in the `Target deliverable and kata` section, and the project context. Do not use anything else as the basis for the content of the deliverable. As an exception in bootstrap, you may refer to a document of the same kind with `status: ready` as an example (see the next section). Do not fill in what you cannot judge by guessing. Leave the open question as a _TODO_ / _ASSUMPTION_.

The kata prepared here are frozen in the refine-pass that follows and are not edited there. This section contains everything about how to proceed with bootstrap that is needed to carry out this task. Refer to [[specdojo:approach-reference]] only if you want to check the definition of the approaches as a whole.

### 4.1. Follow a ready document of the same kind

In bootstrap the kata are not prepared yet, so follow a document of the same kind with `status: ready` to avoid variation in structure, notation, and conventions (the churn of designing from scratch every time).

- For each of the deliverable, rulebook, recipe, sample, and template, if there is a document of the same type with `status: ready`, take its section structure, level of detail, writing style, way of writing tables, placement of placeholders, and so on as the example, and follow the established form.
- What you follow is the form (structure, notation, and conventions). Do not copy the content as it is. Write the content of this deliverable from `depends_on` and the project context.
- If there are several examples, give priority to the one whose type and level of detail are closest to the target. If there is no document of the same kind with `status: ready`, build the target from `depends_on` and the conventions of the target domain without an example.
- Record the documents you followed in the `Approach and use of kata` section of the result.

### 4.2. Evaluate existing work and decide whether to rebuild it

- If a target has existing text, first read it, and evaluate whether it is consistent with the basis (the deliverable, `depends_on`, `ready` documents of the same kind, and the conventions of the target domain).
- Keep what is consistent, and correct only the parts that are excessive, missing, outdated, or contradictory. Rebuild it only when the content is so old or thin that it does not work as a basis.
- For a target that does not exist or is outside the reference scope, create it by following the deliverable, `depends_on`, and `ready` documents of the same kind.

### 4.3. Record the rationale

For the deliverable and each kata, leave the rationale for evaluating, creating, correcting, and keeping in the result. Record it in the following place.

- The decisions to create, correct, or keep the deliverable and each kata, the `ready` documents of the same kind that you followed, how you made them consistent with each other, the places where you treated the rulebook as authoritative in a contradiction, the generalization done to avoid a straight copy, and the web sources: the `Approach and use of kata` section of the result.

## 5. Completion goals

The goals this deliverable must meet (`done_criteria` in the deliverable catalog) are shown in two groups: the goals of the owner role, and fitness as input for the downstream roles. While preparing the deliverable and the kata as described under “Approach”, aim to meet the goals of the owner as the goals of creation. For the items of the downstream roles, go only as far as making the document work, at the minimum, as input from which each role can create the deliverables it is responsible for, and do not build the content that belongs to each of those roles into the deliverable (one document, one responsibility). Do not verify the fitness for the downstream roles, and do not run self-reviews or correction loops by viewpoint. Leave the verification from multiple viewpoints to the independent review task that follows.

_DONE_CRITERIA_GOALS_

## 6. Final quality check

After the updates of the deliverable and the kata are finished, carry out the following four operations from start to end exactly once, as a finish that raises the quality of the content. This is a one-time finishing operation, not a self-review or correction loop by viewpoint. Finish in one pass without checking the same viewpoint again, and leave the verification from multiple viewpoints to the independent review task that follows.

1. Remove unnecessary text: Remove text that contributes neither to the required elements of the rulebook nor to the `done_criteria` shown under “Completion goals”.
2. Merge duplicate text: If the same content is repeated within one document, or between the deliverable and the kata, choose the one most suitable place as the source of truth and merge the text there, and replace the others with a summary or a reference to the source of truth. If merging would lose information, bring what is missing into the source of truth before you tidy up the other.
3. Split for readability: Where one section, paragraph, or table mixes several points and is hard to read, split it into sections, lists, or tables. Split within the section structure that the rulebook defines, and do not break the section structure itself.
4. Check logical consistency: Check that the terms, definitions, premises, and order of the steps do not contradict each other within the document or between the deliverable and the kata, and fix any contradiction (treat the rulebook as authoritative for the structure, required items, and prohibited content).

Carry out these four operations as a way to organize existing text, and do not add content beyond the scope of the basis defined under “Approach”. Where you cannot judge whether something may be removed, merged, or split, do not force it. Leave the open question as a _TODO_ / _ASSUMPTION_. Record what you removed, merged, and split, and the rationale, in the `Approach and use of kata` section of the result.

## 7. Completion steps

1. As described under “What to do in this phase” and “Approach”, update the deliverable, the rulebook / recipe / sample / template that are needed, the rulebook declaration in the deliverable catalog, and the three declarations of need in the rulebook frontmatter.
2. Check whether the “Completion goals” are met, and add to or strengthen the text where something is missing (do not run self-reviews or re-check loops by viewpoint).
3. Carry out the four operations of the “Final quality check” exactly once (including the check that the deliverable and the kata are consistent with each other).
4. Run the formatting and static checks that the common conventions require.
5. Fill in the work done, the changed files, and the approach and use of kata in the result. This is required to complete the task, so do not finish with a _TODO_ left (see the common conventions for details).

## 8. When to exit with an error

- Exit with an error (exit code 1) if a dependency is unresolved, the target files are unknown, or a lint/test failure is not resolved.
- Write the reason to standard error (for example, `blocked: <reason>; need=<next action>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
