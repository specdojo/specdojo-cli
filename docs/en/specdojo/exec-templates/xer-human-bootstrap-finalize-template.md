_FRONTMATTER_

# Finalize Result

## 1. Basis of the work

- Procedure: [[specdojo:exec-human-finalize-recipe|Human Finalize Execution Recipe]]
- Common conventions: [[specdojo:exec-human-finalize-standard|Human Finalize Execution Standard]]

This result is the source of truth for the work instructions and the record of the checks. Check, correct, and finalize only the deliverable and the kata listed in `targets` in the frontmatter.

## 2. Confirmation checklist

Check each item of the done_criteria, and tick it if it is met. If an item cannot be met, set the “Finalization decision” to send back, and record the reason in “Remarks”.

_DONE_CRITERIA_CHECKLIST_

- [ ] No `_CONTEXT_:` that has not been reflected remains in the text of the deliverable and kata to finalize (if any remains, do not approve, and send it back to draft)

## 3. Kata check

Check the kata by kind, and tick each item if it is met. Skip a kind that is not in “Targets to finalize”, and delete its line.

- [ ] rulebook: The section structure, required items, prohibited content, and assessment criteria are consistent with the completed version of the deliverable
- [ ] recipe: The questions, viewpoints, and steps for going deeper are valid in light of how the completed version was created
- [ ] sample: The level of detail, the writing style, and the way tables are written are suitable as a completed example
- [ ] template: The skeleton of the section structure and the placeholders can be reused as a template
- [ ] Common: Project-specific content is generalized, and the kata can be reused in other projects

## 4. Targets to finalize

Tick each target for which the final check and the promotion of `status` in the frontmatter to `ready` are done. For a kata that is already `ready`, tick it after confirming that it has not deteriorated.

_FINALIZE_TARGETS_CHECKLIST_

## 5. Finalization decision

- judgement: _TODO_ (approve / send back)

## 6. Remarks

_TODO_: Fill this in only when needed, for example with the reason for sending back, corrections made outside the targets to finalize, or what to hand over to the tasks that follow (delete this if there is nothing).
