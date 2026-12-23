_FRONTMATTER_

# Edit Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

## 2. New kata to create

- id: `_AUTHORING_KATA_ID_`
- kind: `_AUTHORING_KATA_KIND_`
- path: `_AUTHORING_KATA_PATH_`
- Authoring standard: [[_AUTHORING_STANDARD_ID_|authoring standard]] (`_AUTHORING_STANDARD_PATH_`)
- result: `_RESULT_REF_`

Files to follow as examples:

_AUTHORING_EXEMPLARS_

The example files are read-only. Do not change them, whether they are in the project repository or in a product repository. If there is no example, create the kata only on the basis of the authoring standard and the conventions of the target domain.

## 3. Approach

1. Actually read the authoring standard and the example files, and extract the rules, questions, completed examples, and templates that can be reused for several deliverables.
2. Create a new `_AUTHORING_KATA_KIND_` with `_AUTHORING_KATA_ID_` at `_AUTHORING_KATA_PATH_`. Set `status` in the frontmatter to `draft`, and do not change it to `ready`.
3. Do not copy the content of the examples as it is. Generalize the project-specific values. If the examples contradict each other, separate what they share from how they differ, and record what you cannot judge in the handoff of the result.
4. Only for the examples listed in the deliverable catalog, update the reference to the kind you created to `_AUTHORING_KATA_ID_` if it is `undecided` or not filled in. Documents outside the catalog and files in a product repository are only read-only examples, so do not switch their references. The source of truth is `rulebook` in the deliverable catalog for a rulebook, and the field of the same name in the frontmatter of the rulebook that the deliverable refers to for a recipe / sample / template.
5. If the reference of a catalog deliverable already points to another kata, do not overwrite it. Record the deliverable ID, the existing reference, and the new kata ID in the handoff of the result. Do not overwrite `not-needed` either, because it is a deliberate decision.
   When you create a recipe / sample / template and the reference cannot be recorded because the rulebook of the example is itself `undecided`, not filled in, or `not-needed`, do not create a kata of another kind at the same time. Record in the result that the reference cannot be switched.
6. Change only the new kata and the updates of the references, and do not change the example files.

## 4. Completion steps

1. Complete the new kata and the updates of the references that meet the conditions.
2. Run the formatting and static checks that the common conventions require.
3. Record the work done, the changed files, the examples, what you generalized, and the reasons for references you did not update in the result.

## 5. When to exit with an error

- Exit with an error if the new id already exists, the target kind does not match the ending of the id, an example cannot be resolved, or a check is not resolved.
- If an example file (including one in a product repository) was changed, restore it, and do not include it in the targets of commits. If that cannot be resolved, exit with an error.
- The agent itself does not change the state of the register.

_COMMON_CONVENTIONS_
