---
specdojo:
  id: specdojo:bps-recipe
  type: recipe
  status: draft
  rulebook: specdojo:bps-rulebook
  sample: specdojo:bps-sample
  translated_from:
    locale: ja
    source_hash: 8dcf3fa828c922fb98fbecddd7b9dea7484a2ce7fc9d14d266fc97a49c07cd04
    date: "2026-12-28"
---

# Business Process Specification Recipe

This recipe shows how to work a flow that leads from a common starting point to one business outcome into content that the people in charge of the business can agree on, and that designers and test staff can use in follow-up work.

## 1. How to use this recipe

- A BPS inherits the business purpose (Why) carried by a process area of the CDFD, defines the starting point and the business outcome to be finalized (What), and determines the owners, processing, and handling of exceptions (How). Make the correspondence traceable through the trigger IDs, step IDs, and exception IDs, and the CDFD process IDs and the IDs of the referenced specifications (Trace).

## 2. Information to collect

| Item                          | Information to collect                                                                                           | Where to get it                                                  |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Area and flow                 | Process area, individual process IDs, main inputs and outputs, data store names                                  | CDFD                                                             |
| Boundaries before and after   | The processes before and after, and the order and handovers across areas                                         | CDFD by use case                                                 |
| Starting point and decisions  | The occurrence that starts the flow, what to check before starting, who decides, and cases that cause hesitation | Interviews with the people in charge of the business             |
| Definitions to refer to       | The rules used for decisions, the events issued and received, the statuses, and the meaning of the data          | BR, BES, STSD, data specifications                               |
| Outcomes and recipients       | The records and notifications to be finalized, and the people and subsequent processing that use them            | People in charge of the business, owners of subsequent processes |
| Situations that stop the flow | Situations in which the outcome cannot be finalized or cannot be passed on, and how they are handled afterwards  | Interviews with the people in charge of the business             |

## 3. Overall procedure

1. List the pairs of starting point and business outcome from the CDFD, and create a BPS for the pairs for which whether to start, the handoffs between the people in charge, or the handling of exceptions cannot be decided from the description in the CDFD alone. Do not create one for a pair for which the CDFD is enough, or for work that is done only once, such as a migration. If there is more than one pair that changes independently, divide the document. As soon as you decide to divide it, give each document a name that represents its business outcome. Dividing it later means reassigning IDs and references.
2. Write the outputs (business outcomes) first. Unless the end is decided, the range of the processing and where to draw the line for exceptions cannot be decided.
3. Write the triggers and premises, and decide where the flow goes when they do not hold.
4. Line up the processing in the normal order, and give each step an input, output, and completion condition. Create the input table from what the processing uses.
5. Write the exceptions and alternative paths. Until the processing is lined up, the steps that detect them and the points at which to resume cannot be decided.
6. Create the verification and acceptance viewpoints from the outputs and from each exception path.
7. Write the opening sentence and overview last. Writing them after the outcome and boundaries are decided keeps them from being a rephrasing of the body.
8. For a reference that has not been created, put the planned ID in inline code as a placeholder. When the reference becomes available, compare the BPS with it and correct the BPS, treating the reference as the authoritative source; then replace the placeholder ID with a link, and remove the corresponding unresolved matter. If the business flow turns out to be the correct side, correct the reference first.

## 4. Writing each section

### 4.1. Opening sentence and overview

Questions:

- What happens to start the flow, and what is finalized to end it?
- At which preceding and following processes does the coverage of the flow stop?

Tips:

- If you can write it as something like “perform inventory management”, several starting points and outcomes are mixed together.
- The CDFD is the authoritative source for the business purpose; replace it with a reference instead of copying it.

### 4.2. Triggers and premises

Questions:

- From which record, or from whose confirmation, can the point at which the flow started be identified?
- What is checked before starting, and when it does not hold, is the flow not started, sent back, or handled as an exception?

Tips:

- Asking the people in charge of the business about “situations in which you thought you had started but actually had not” separates normal non-start from exceptions.
- A common mistake is to put events that are discovered only partway through the processing in the premises. Move them to the applicable step and exception.

### 4.3. Inputs and processing

Questions:

- Who judges the completion of each step, and by looking at what?
- After a branch, where do the paths merge, and where do they end?
- If a result issued in the past is cancelled or offset, from which record is the original content obtained? Does the original content stay as it was even if the master data changes later?

Tips:

- If two owners appear, divide the step at the approval or handover.
- If someone talks about screen or system operations, ask “What does that decide?” and bring it back to the business decision.
- If you start writing the formula of a rule or the meaning of data, go back to only the ID of the referenced specification and the result used in this flow.

### 4.4. Outputs

Questions:

- What is finalized at normal completion, and what at conditional completion?
- Who receives it, and which processing starts next?

Tips:

- If you feel like writing “processing completed”, ask what record remains.
- For an outcome with no subsequent processing, write “None”. If left blank, it is read as an implicit chain.

### 4.5. Exceptions and alternative paths

Questions:

- Which events change the business outcome or subsequent processing?
- What is stopped without being finalized, and what has to be in place to resume, and from where?
- If an event that was to be corrected in the next cycle is found in the last cycle of the fiscal year or contract, who corrects it and how?

Tips:

- Ask the people in charge of the business about “situations in which you were stuck because you could not finalize”. Do not create exceptions from a list of internal errors or logs.
- Even if no exceptions are found, do not invent them. Keep the section, and write the range you checked (the normal case, conditional processing, missing input, and failure to finalize the output) and the conclusion that there are no exceptions that change the business outcome.

### 4.6. Verification and acceptance viewpoints

Questions:

- For each path of the normal case, conditional processing, and key exceptions, which input leads to what being finalized?
- In which record can that result be checked?

Tips:

- Creating one row from each outcome in the outputs and each row in the exceptions makes gaps in the checks less likely.

### 4.7. Unresolved matters

Questions:

- Which step cannot start, or which outcome cannot be finalized, unless it is decided?
- How is it handled until it is decided?

Tips:

- Picking up the open questions from the places in the body where you put a marker for undecided content makes omissions less likely.

## 5. Going deeper

When the content is shallow, look for claims that nothing corresponds to, in the following order.

1. Working backward from the business outcome, trace the steps, decisions, and inputs that finalize it, and remove steps that contribute to no outcome.
2. Starting from the trigger, trace whether the output of each step becomes the input of the next, and look for places where the chain breaks.
3. Invert the branch conditions one by one, and look for paths that reach neither a merge, an end, an exception, nor a non-start.
4. Compare with the process IDs, inputs and outputs, and data store names of the CDFD, and look for elements that were added, removed, or renamed only in the BPS.

## 6. Good and bad examples

| Viewpoint            | Good example                                                                                                                      | Bad example                                               |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Document boundary    | Covers from detecting that inventory fell below the criteria to finalizing the replenishment request                              | Covers all of inventory management, purchasing, and sales |
| Trigger              | The inventory check judged that the sellable quantity fell below the replenishment criteria (reorder point)                       | Replenishment became necessary                            |
| Premise              | If the product is not currently being sold, record that replenishment is not needed, and do not start the processing              | Check the product and start if there is no problem        |
| Processing           | The shop representative checks the basis for the decision, and approves a replenishment request that has a product and a quantity | Press the register button and call the API                |
| Key exception        | If the replenishment criteria cannot be obtained, do not finalize the request; after they are filled in, resume from the decision | On an error, retry appropriately                          |
| Acceptance viewpoint | If there is an open request, no new request is created, and the duplicate check record can be confirmed                           | Duplicates are processed correctly                        |

## 7. Viewpoints

| Viewpoint                     | What to check                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Business purpose              | Whether the flow from the starting point to the business outcome corresponds to one value, and the range not covered can be explained |
| Judging the start             | Whether the people in charge of the business can judge from the records whether to start                                              |
| Responsibility and completion | Whether it is clear, for each step, who judges completion and by looking at what                                                      |
| Line for exceptions           | Whether only events that require a business decision are covered                                                                      |
| Judging acceptance            | Whether test staff can create acceptance scenarios without assuming screens or implementation                                         |

## 8. Final checks

- The starting point and business outcome in the opening sentence match the content of the triggers and outputs.
- No branch breaks the path from the trigger to the business outcome or alternative outcome.
- Each outcome in the outputs and each key exception can be checked in one of the rows of the acceptance viewpoints.
- The filename is `bps-<term>.md`; in the frontmatter, `id` is `bps-<term>`, `type` is `flow`, and `rulebook` is `specdojo:bps-rulebook`; and the Markdown notation and frontmatter checks in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]] pass.
- No personal information, secrets, or non-public organizational information is included.
