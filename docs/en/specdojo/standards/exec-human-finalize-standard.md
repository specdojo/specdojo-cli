---
specdojo:
  id: specdojo:exec-human-finalize-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: b6417a13656b938163bd76d2a6a346909d8d98be08383f0af6a12a37ba0c6223
    date: "2026-12-28"
---

# Human Finalize Execution Standard

This standard defines the requirements for records, scope, and status updates when executing and finalizing a finalize task with `execution: human` using only the result.

## 1. Purpose and scope of application

- Applies to tasks that have `execution: human` and `approach: finalize` or `bootstrap-finalize`.
- Unifies the scope of the documents that a human finalizes, and the assessment criteria for validation, promotion to `ready`, and sending back.
- The [[specdojo:exec-human-finalize-recipe|Human Finalize Execution Recipe]] covers the procedure; this standard defines the conditions that the record and the assessment in the result must satisfy.

## 2. Basic policy

- Do not generate a plan for a human task. The single result generated at claim is the authoritative source for the work instructions and the confirmation record. This prevents duplicate maintenance with a plan.
- Derive what is committed from the frontmatter of the checkpointed result. “Allowlist of what is committed” in the [[specdojo:exec-config-guide|exec Configuration Guide]] is the authoritative source for the range permitted other than `targets`.
- Approve only when all the applicable assessment targets in “Scope and assessment criteria for finalization” satisfy the conditions for approval.

## 3. Norms for the result

### 3.1. Frontmatter

[exec-result-frontmatter.schema.yaml](../../../specdojo/schemas/v1/exec-result-frontmatter.schema.yaml) is the authoritative source for the required fields and the constraints on values. The following table shows only the norms specific to human finalize.

| Field                | Norm                                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `execution`          | Must be `human`                                                                                                      |
| `task_id` and `mode` | Must match the claimed schedule task                                                                                 |
| `approach`           | Must be `finalize` or `bootstrap-finalize`                                                                           |
| `targets`            | Put the main deliverable first, followed by the kata to finalize                                                     |
| `status`             | claim sets it to `in_progress`. `exec complete` and `exec block` record only the event, and do not update this value |

### 3.2. Body

- Expand all `done_criteria` of the catalog into the “Confirmation checklist” without duplication.
- Include a check in the “Confirmation checklist” that no `_CONTEXT_:` instructions remain unincorporated in the body of the targets to finalize. If any remain, follow “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]].
- List in “Targets to finalize” the existing documents resolved from `targets`, and check each one off after confirming it and promoting it to `ready`.
- Record in “Finalization decision” either approval or sending back as an actual value. Write only the word from the template in `judgement`, and put supplements in parentheses after the word or in the notes. A send back is also read when a separator (such as a period, comma, colon, or dash) and the reason follow it, as in “send back: missing evidence”. A send back followed by a negation or an approval, as in “send back is not needed” or “send back: not needed, approve”, and an approval followed by text outside parentheses are not read.
- For `bootstrap-finalize`, add the checks for each type of kata, and delete the rows of types that do not exist among the targets.

## 4. Scope and assessment criteria for finalization

| Assessment target                | Conditions for approval                                                                                                                                                     | Conditions for sending back                                                                |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `done_criteria`                  | It has been confirmed that the completed version satisfies all items                                                                                                        | One or more items are unmet or cannot be confirmed                                         |
| Targets to finalize              | All targets in `targets` have been confirmed, and the necessary promotion to `ready` is finished                                                                            | One or more targets cannot be resolved, have not been confirmed, or have not been promoted |
| Kata (`bootstrap-finalize` only) | All applicable items of “Kata check” in the result are satisfied                                                                                                            | One or more applicable items of “Kata check” are not satisfied                             |
| Validation                       | Formatting, and the validation that “Validation” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] specifies for the target format, have succeeded | Necessary validation has not been performed or still has errors                            |
| Record in the result             | The checks, the decision, and the necessary notes are filled in with the actual results                                                                                     | There are placeholders, blanks, or contradictions between the decision and the checks      |

## 5. Document status and notation

- When approving, update `status` in the frontmatter of the targets to finalize to `ready`.
- When sending back, do not promote unfinalized targets to `ready`, and record the reason and the next action in the result.
- A task whose result records the finalization decision as send back cannot be completed with `exec complete`, not even with `--force`. The reason for the refusal shows where the items to correct are (the notes of the result) and the next operation. Correct the unmet items and rewrite the finalization decision to approve before you record completion.
- For a task whose finalization decision is a word that is not read or is not filled in (still the template), or that has no finalize result, `exec complete` by default shows a warning and records completion without checking the decision. When the project setting `finalize.require_approval` is `true`, these cases, in which no approval is read, do not record completion either, as with a send back, and not even with `--force`. See “Keys of `finalize`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the setting.
- When the correction does not fit the task, register it in the project register with `specdojo register add`. No register item is created automatically.
- When you claim again after sending back, the same result is reused. The body and `targets` remain as they were the previous time, and are not expanded again from the catalog.
- Write references to existing documents that you add to the result as `[[id|title]]`, and as `[[id\|title]]` in table cells. The notation of the paths that claim generates in “Targets to finalize” is out of scope.
- Do not make a document that does not exist a wikilink; put its ID or file name in backquotes as a placeholder.

## 6. Prohibited content

- Do not infer the targets to finalize from the task ID or past plans. This is because you may finalize documents that differ from `targets` in the result.
- Do not add documents that are not included in `targets` to what is committed or promoted to `ready` without a basis.
- Do not substitute agent execution for finalization by a human. This is because promotion to `ready` is a decision gate for humans. When completion is recorded in the name of an agent as an exception approved by a decision, write the decision it is based on and the reason in `--msg` of `exec complete`. Completion cannot be recorded without a reason.

## 7. Maintenance and revision rules

- When you change a field of the result, check together the schema shown in “Frontmatter”, the templates of the result ([finalize](../../../ja/specdojo/exec-templates/xer-human-finalize-template.md) and [bootstrap-finalize](../../../ja/specdojo/exec-templates/xer-human-bootstrap-finalize-template.md)), and the permitted range of what is committed shown in “Basic policy”.
- When you change the rules for expanding `done_criteria`, verify that the catalog and the finalize result correspond one to one.
- When you change the execution boundary between humans and agents, revisit the restriction on promotion to `ready` and the premises about risk in “Agent permissions and measures against prompt injection” in the [[specdojo:exec-config-guide|exec Configuration Guide]].
