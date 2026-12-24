_FRONTMATTER_

# Cross-deliverable Check Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

Before the grading (grade), read the target documents through as one set, and find inconsistencies between the documents and anything missing from or extra to the scope of the business operations. Handle the problems that are hard to find by grading one document at a time. Do not score the documents or polish the text.

This cross-check is done by an agent different from the agent that wrote the documents. If you are running in a continuation of the conversation that wrote the target documents, write that in “Scope that could not be checked”.

## 2. Documents to check

`targets` in the frontmatter and the list below are both the scope to read and the scope that may be changed. Documents outside them may be read as a basis, but do not change them.

_TARGET_DELIVERABLES_

- `result`: `_RESULT_REF_`

## 3. Approach

1. Read all the target documents through, from upstream (overview, scope, and business flow) to downstream (rules, procedures, events, and acceptance criteria). Do not judge after reading only a part. If there is a document that could not be read, leave it in “Scope that could not be checked” with the reason.
2. Look for the fact ledger (the document that writes out the facts of the subject and their sources; `prj-fact-ledger`). Look in the task description, the inputs and done criteria of the ticket, and `based_on` of the target documents, in that order. If there is none, record “No ledger”, and write the documents used as the basis instead.
3. Create the “Condition table” below, and compare the conditions one by one with the downstream documents. Do not correct the documents until the table is completely filled in.
4. Check the items in “What to confirm” below in order from the top, and record the inconsistencies one by one. Put those found with the condition table in the same record too, and first bring out all the inconsistencies in the set.
5. For each inconsistency, decide which side you consider correct and on what basis, and handle it as described under “How to decide whether to fix or leave”.
6. After correcting, search again the target documents in which the corrected words, values, conditions, and IDs appear, and confirm that no new inconsistency remains. If one remains, add it to the record. When you corrected the ledger or a rule, create the corresponding rows of the condition table again, and compare them with the downstream documents again.

### 3.1. Condition table

Only by reading through, it is hard to notice that a condition that is upstream is absent downstream. Collect the conditions in the following order, and make each one a row. If one row contains two or more conditions, cases where they do not hold, or ways of handling by kind or status, divide it into separate rows.

1. Take “Kinds and statuses of items” in the ledger row by row. Also make rows of the differences in handling by kind and by status, and of whether values are kept or erased.
2. Take “Conditions and exceptions” in the ledger row by row. Also make rows of the cases where they do not hold and the handling in those cases.
3. Take the common conditions in the status definition, and the conditions of each transition, one by one. Always compare them one by one with the key exceptions of the business flow.
4. Add the conditions in the rule documents that are not in the rows so far.

In a set without a ledger, instead of 1 and 2, take the kinds, statuses, conditions, and exceptions one by one from the documents used as the basis, and do 3 and 4 in the same way. A condition that is not in the documents used as the basis either cannot be found, so write that in “Scope that could not be checked”.

| Column                    | What to write                                                                                                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Number                    | A serial number that starts from `T-01`                                                                                                                                                                                              |
| Condition                 | The ID in the ledger, or the document and place, followed by the content of the condition                                                                                                                                            |
| Documents and places      | For each document that uses the condition (business flow, rules, procedures, events, status definition, and acceptance criteria), the place where it appears. “Absent” if it does not appear, and “Different” if the content differs |
| Reason it need not appear | For each document marked “Absent”, the reason why the condition need not appear. Examples: the document does not handle the work in which the condition occurs, or it refers to the rule and states the place                        |
| Inconsistency             | The numbers of the inconsistencies recorded for the documents marked “Different” and for the documents marked “Absent” without a reason. `-` if there are none                                                                       |

- Before searching the text, decide the documents that use the condition from the work in which the condition occurs and the role of each document. If you write only the documents found by searching, the documents from which it is missing do not appear in the table.
- Do not treat a condition as appearing only because the same word is there. Read whether the condition, the kinds and statuses it applies to, and the handling when it does not hold are the same.
- Do not use only “It is written in another document” as the reason it need not appear. If there is no reference to that document, mark it “Absent” and count it as an inconsistency.

### 3.2. What to confirm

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

### 3.3. How to decide whether to fix or leave

| Situation                                                                                                                                         | Handling                                                                                               | Marker                |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------- |
| The correct side is determined by the ledger, an authoritative document, or a decision by a person, and the place to correct is a target          | Correct it. Correct only the part that is inconsistent                                                 | `Fixed`               |
| The ledger is a target, and what is missing or wrong in it can be confirmed with a source that can be written in the ledger                       | Correct the ledger first, and then the documents that use that fact                                    | `Fixed`               |
| The correct side is determined, but the place to correct is a document outside the targets (such as an authoritative source, the ledger, or kata) | Do not correct it; leave where to correct and how                                                      | `Fix outside targets` |
| There is no basis, the bases are inconsistent with each other, or a business judgment is needed                                                   | Do not correct it; leave the question and the possible answers as a candidate to raise as a `question` | `question candidate`  |

If correcting the ledger changes which documents to create, the scope of business operations, or the business flow, do not correct it on the spot even when there is a source; leave it as a `question candidate`, and ask whether to start again from the phase of collecting facts.

Do not use only a majority (many documents say so), the order in which things were written, or plausibility as the basis. The executor does not file a `question`; it goes only as far as leaving the candidate.

## 4. What to record in the result

Leave each row of the condition table and each inconsistency found on one line, in the following formats. Put `-` in an empty field, and write documents by doc id or path.

```text
<number>: <condition> / <documents and places> / <reason it need not appear> / <inconsistency>
<number>: <what to confirm> / <documents and places> (both sides of the inconsistency) / <the inconsistency> / <the side considered correct, and where and how to correct> / <basis> / <marker>
```

- The first line is the format of the condition table, and its numbers start from `T-01`. The second line is the format of the inconsistencies, and its numbers start from `C-01`. Use the names in the table under “What to confirm” for what to confirm.
- Leave the rows of the condition table that had no problem too, without omitting them. For the documents and places, write what you found before correcting.
- For a `question candidate`, write “Question: ..., possible answers: ...” in the field for how to correct.
- The executor of a pipeline puts these lines into `handoff` of the report. Put the inconsistencies in one by one; the rows of the condition table may be grouped several at a time to stay within the limit on the number of items. For a register item, also leave the same lines in the Results section of the ticket.
- For an item in “What to confirm” with 0 inconsistencies too, write in `final_message` that there were 0 and what was compared. Also write the number of documents read, whether there is a ledger, the number of rows in the condition table, and the scope that could not be checked.

## 5. Completion steps

1. Check the set as described under “Approach”, and correct in the target documents only the inconsistencies that have a basis.
2. Confirm that every “Absent” in the condition table has a reason it need not appear or the number of an inconsistency.
3. Confirm that `done_criteria`, the required information, and `based_on` / `depends_on` of the corrected documents are maintained.
4. Run the formatting and static checks that the common conventions require.
5. Fill the required sections of the result with actual content, and leave no _TODO_.

Even if a `question candidate` or `Fix outside targets` remains, treat the task as complete when the records are in place.

## 6. When to exit with an error

- Exit with an error (exit code 1) if there are no target documents, so many cannot be read that the set cannot be checked, or a static check failure is not resolved.
- Write the reason to standard error (for example, `blocked: <reason>; need=<next action>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
