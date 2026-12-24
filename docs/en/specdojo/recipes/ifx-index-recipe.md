---
specdojo:
  id: specdojo:ifx-index-recipe
  type: recipe
  status: draft
  rulebook: specdojo:ifx-index-rulebook
  sample: specdojo:ifx-index-sample
  translated_from:
    locale: ja
    source_hash: b6a604e64a37df13f4b729ae83efd77a88ecfcf35b80672db962ba428ce1f529
    date: "2026-12-23"
---

# External System Interface List Recipe

This recipe shows how to avoid both gaps in external integrations and excessive detail, and compile a list from which the people in charge of design, implementation, and integration testing can identify the same integration.

## 1. How to use this recipe

- The list takes over from the higher-level needs the reasons why integration is necessary (Why), defines the purpose, both ends, conditions for occurrence, and decisions in abnormal situations for each integration (What), and shows the direction and method on the boundary (How). The detailed contracts and the targets of integration testing can be reached from the integration name and `spec_ref` (Trace).
- Prepare “Information to collect” as notes first, then write in the order of “Overall procedure”.
- When you have finished writing, reread the list with “Viewpoints”, and check it with “Final checks”.

## 2. Information to collect

| Item                         | Information to collect                                                                                                  | Where to get it and whom to ask                               |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Purpose and range            | The target usage situations, the results that stay incomplete without the integration, and what is out of scope         | Higher-level needs and the scope of the project               |
| Boundary and both ends       | Your own system, external services, the CLIs that are started, and the files that are passed                            | Structure diagrams, asking the implementer                    |
| Conditions for occurrence    | Human operations, business events, cycles, and the premises for starting                                                | The flow of business, asking the users                        |
| Detailed contracts           | Whether there is a detailed specification that corresponds to the target operation                                      | The set of external interface specification documents         |
| Impact of failure            | The results that become incomplete or unknown, and who compares the side effects                                        | Asking the people in charge of the business and of operations |
| Verifiers and open questions | The verifiers and matters to agree on for each integration, the contact on the external side, and the undecided methods | Notes from the process of checking                            |

Do not collect secret values or authentication files of personal environments. For authentication, note only the managing party and where the method can be checked.

## 3. Overall procedure

1. Write the scope and what is out of scope in the opening comment. Until the scope is decided, you cannot decide whether to include or exclude a candidate integration.
2. Choose one usage situation, and cut out the units of integration by following the requests, data, and results that cross the boundary. If you start by listing service names or adopted tools, rows without a purpose get mixed in.
3. For each integration, decide `source` and `target` first, and then choose `direction`, `kind`, and `format`. Until both ends are decided, the direction cannot be read.
4. Write the conditions for occurrence in `timing`.
5. Write the decisions in abnormal situations in `error_handling`.
6. Compare the detailed contracts with the target operation to decide `spec_ref`, and leave open questions about what is not yet in place or undecided in comments.
7. Write the verifiers and the matters to agree on for each integration in comments.
8. Decide `id` and `title` last. When the scope and the integrations are ready, you get names that identify the list better.

## 4. Writing each section

### 4.1. Metadata and scope

Questions:

- Of which system and usage situation is this the list?
- How do you distinguish future proposals from the current targets?

Tips:

- Replace a range such as “all external systems” with the specific names of usage situations.
- When you feel like copying the higher-level background or purpose, replace it with a reference to the higher-level deliverable.

### 4.2. Unit of integration and both ends

Questions:

- Even with the same partner, do the completion conditions and the impact of failure not change between lookup and update?
- What is passed in that integration, and what result is obtained after success?

Tips:

- Separate by the result obtained, not by the product name. Also choose names that convey the result.
- When two owners of recovery or two completion conditions appear in one row, take it as a signal to split the row.

### 4.3. Direction, method, and format

Questions:

- Does your own system call an API directly, start a CLI, or place a file?
- Does the format represent the whole of the stream that is passed?

Tips:

- Asking the implementer “What does our code start?” keeps you from confusing the method of the service behind it with the method on the calling side.
- Do not describe the whole stream as JSON just because part of the result is JSON. If the formats of the input and the result differ, separate the breakdown in a comment.

### 4.4. Conditions for occurrence

Questions:

- After whose operation, or after which business event, does the integration take place?
- Which missing premises mean that it must not be started?

Tips:

- When you are about to write “at any time” or “as appropriate”, ask what has finished just before.
- When the cycle is unknown, do not fill in a fixed time by guessing.

### 4.5. Decisions in abnormal situations

Questions:

- When there is no response, is it unprocessed, or is the result unknown?
- Who compares the side effects? Which operations are stopped in the meantime? Which results are kept?

Tips:

- Asking the people in charge of the business “What trouble would it cause if this were registered or printed twice?” tells you whether resending is allowed.
- When you feel like writing arguments or numerical values for retries, replace them with a reference to the authoritative source of the recovery conditions.

### 4.6. References to details and unresolved matters

Questions:

- Does the detailed contract correspond to the judgment of success and unknown results for this operation?
- Until it is decided, acceptance of which integration or which follow-up work is put on hold?

Tips:

- A common mistake is to put a document ID into `spec_ref` just because it exists, without checking the correspondence. Open the description of the target operation and compare.
- Even when there is a detailed contract, leave the remaining open questions in comments; do not treat them as resolved by `spec_ref`.

### 4.7. Agreement and handoff to plans

Questions:

- Whom do you ask to check each of the usage situation and business impact, the contract, and the expected result?
- If a check on the external side is needed, who is the contact?

Tips:

- Do not settle for “Checked by the stakeholders”; ask what was agreed on.
- When you feel like copying the due dates or progress from a plan, replace them with a reference to the plan or management record.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. For each integration, check whether the same result can be obtained without it, and remove rows that do not correspond to the purpose or return them to the decision on the scope.
2. Check whether the direction and method of each integration represent the same exchange between the two ends.
3. For each decision in an abnormal situation, check whether the person who compares and the operations to stop are decided.
4. For each unresolved matter, trace back to the affected integrations and the follow-up work put on hold. For an open question that cannot be traced, decide again which integration it belongs to.

## 6. Good and bad examples

| Viewpoint                     | Good example                                                                                        | Bad example                                                                       |
| ----------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Unit of integration           | Separate “Product lookup” from “Sales registration”                                                 | Pack all operations into one row, “Headquarters integration”                      |
| Conditions for occurrence     | “Print after the checkout is finalized and the shop copy is saved”                                  | “Print as appropriate”                                                            |
| Abnormal situation            | “If the acceptance result is unknown, keep the record, and the person in charge compares it”        | “Resend immediately on failure”                                                   |
| Way out of unresolved matters | Comment that acceptance of sales registration is put on hold until the comparison method is decided | “The contract will be made later”                                                 |
| Tracing changes               | Map the integration name before the split to the affected contracts and test targets                | Hand over only the list after the renaming, and leave the old contract unattended |

## 7. Viewpoints

| Viewpoint                 | What to check                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Necessity and range       | Whether each integration is connected to the target purpose, and future proposals and what is out of scope can be distinguished                            |
| Consistency of boundaries | Whether both ends, the direction, the method, and the format represent the same exchange                                                                   |
| Connection downstream     | Whether the detailed contract and where to check on failure can be reached from the integration name, and the targets of integration testing can be chosen |
| Boundary of delegation    | Whether arguments, setting values, and due dates of plans are replaced with references instead of being copied                                             |

## 8. Final checks

- After comparing the collected usage situations with the list, candidate integrations that are not listed can be explained as out of scope or awaiting a decision.
- The answers to the questions in each section point to the same integration, and the owners and conditions in the examples have not been reused without checking the actual project.
- Integrations awaiting a check are not treated as resolved.
