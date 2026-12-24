_FRONTMATTER_

# Cross-deliverable Check Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

Before the grading (grade), read the target documents through as one set, and find inconsistencies between the documents and anything missing from or extra to the scope of the business operations. Handle the problems that are hard to find by grading one document at a time. Do not score the documents or polish the text.

## 2. Documents to check

`targets` in the frontmatter and the list below are both the scope to read and the scope that may be changed. Documents outside them may be read as a basis, but do not change them.

_TARGET_DELIVERABLES_

- `result`: `_RESULT_REF_`

## 3. Approach

1. Read all the target documents through, from upstream (overview, scope, and business flow) to downstream (rules, procedures, events, and acceptance criteria). Do not judge after reading only a part. If there is a document that could not be read, leave it in “Scope that could not be checked” with the reason.
2. Look for the fact ledger (the document that writes out the facts of the subject and their sources; `prj-fact-ledger`). Look in the task description, the inputs and done criteria of the ticket, and `based_on` of the target documents, in that order. If there is none, record “No ledger”, and write the documents used as the basis instead.
3. Check the items in “What to confirm” below in order from the top, and record the inconsistencies one by one. Do not start correcting from the first place you notice; first bring out all the inconsistencies in the set.
4. For each inconsistency, decide which side you consider correct and on what basis, and handle it as described under “How to decide whether to fix or leave”.
5. After correcting, search again the target documents in which the corrected words, values, conditions, and IDs appear, and confirm that no new inconsistency remains. If one remains, add it to the record.

### 3.1. What to confirm

| What to confirm              | Where to look                                                                                                                                                                                                                                                                                      |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kinds                        | Whether the lists of kinds of targets, transactions, records, and so on are the same across the documents. Whether there is a kind that appears in only one document, or a kind whose handling is not written                                                                                      |
| Statuses                     | Whether the names, number, and transitions of the statuses are the same in the document that defines them and in the documents that describe the flow, procedures, and events. Whether there is a status that, once entered, cannot be left                                                        |
| Conditions                   | Whether the conditions for starting, completing, branching, and exceptions, and the deadlines, numbers, and people in charge, are the same in the rules, procedures, and acceptance criteria. Also compare the handling of 0 items, of the boundaries between periods, and of redoing              |
| Terms                        | Whether the same thing is called by different names, or the same name refers to different things. Whether different names are attached to the same ID, or an ID that does not exist in the referenced document is used                                                                             |
| Scope of business operations | Trace the business operations of the subject from start to end, and check whether necessary work, parties, or data are missing, and whether work stated to be out of scope is mixed in. Whether the reasons for being out of scope agree with the facts that the neighboring systems actually hold |
| Location                     | Whether the content is something that this document should state. Whether once-only work is put into a recurring business flow or procedure, and whether content for which another document is the authoritative source is defined again                                                           |
| Fact ledger                  | If there is a ledger, whether the kinds, statuses, conditions, and numbers in the set agree with it. Also list the facts that are in the ledger but not in the set, and those that are in the set but not in the ledger                                                                            |

Do not count differences in how the same content is written, differences in the level of detail, or replacements with references as inconsistencies. Leave the removal of duplicates to `cross-deliverable-dedup`, and the quality within one document to grade.

### 3.2. How to decide whether to fix or leave

| Situation                                                                                                                                         | Handling                                                                                               | Marker                |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------- |
| The correct side is determined by the ledger, an authoritative document, or a decision by a person, and the place to correct is a target          | Correct it. Correct only the part that is inconsistent                                                 | `Fixed`               |
| The correct side is determined, but the place to correct is a document outside the targets (such as an authoritative source, the ledger, or kata) | Do not correct it; leave where to correct and how                                                      | `Fix outside targets` |
| There is no basis, the bases are inconsistent with each other, or a business judgment is needed                                                   | Do not correct it; leave the question and the possible answers as a candidate to raise as a `question` | `question candidate`  |

Do not use only a majority (many documents say so), the order in which things were written, or plausibility as the basis. The executor does not file a `question`; it goes only as far as leaving the candidate.

## 4. What to record in the result

Leave each inconsistency found on one line, in the following format. Put `-` in an empty field, and write documents by doc id or path.

```text
<number>: <what to confirm> / <documents and places> (both sides of the inconsistency) / <the inconsistency> / <the side considered correct, and where and how to correct> / <basis> / <marker>
```

- Use a serial number that starts from `C-01`, and use the names in the table under “What to confirm” for what to confirm.
- For a `question candidate`, write “Question: ..., possible answers: ...” in the field for how to correct.
- The executor of a pipeline puts these lines one by one into `handoff` of the report. For a register item, also leave the same lines in the Results section of the ticket.
- For an item in “What to confirm” with 0 inconsistencies too, write in `final_message` that there were 0 and what was compared. Also write the number of documents read, whether there is a ledger, and the scope that could not be checked.

## 5. Completion steps

1. Check the set as described under “Approach”, and correct in the target documents only the inconsistencies that have a basis.
2. Confirm that `done_criteria`, the required information, and `based_on` / `depends_on` of the corrected documents are maintained.
3. Run the formatting and static checks that the common conventions require.
4. Fill the required sections of the result with actual content, and leave no _TODO_.

Even if a `question candidate` or `Fix outside targets` remains, treat the task as complete when the records are in place.

## 6. When to exit with an error

- Exit with an error (exit code 1) if there are no target documents, so many cannot be read that the set cannot be checked, or a static check failure is not resolved.
- Write the reason to standard error (for example, `blocked: <reason>; need=<next action>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
