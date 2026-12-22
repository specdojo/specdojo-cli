---
specdojo:
  id: specdojo:cpd-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cpd-rulebook
  sample: specdojo:cpd-sample
  translated_from:
    locale: ja
    source_hash: d43090b2b4397e9442e2f98fdc9c52d35d908401f2b2c69f68aaf3d6e5568586
    date: "2026-12-23"
---

# C4 Component Diagram Recipe

This recipe shows how to divide the responsibilities of a higher-level container into internal parts, and turn a diagram that merely lines up function names into a structure that can be used for decisions on implementation and integration design.

## 1. How to use this recipe

- The CPD inherits the reasons for the division (Why) from the higher-level diagram and the higher-level needs, defines the responsibilities of the components and the information handed over at the boundaries (What), and shows the dependency directions and the observation points for failures (How). Make them traceable by component name and relationship ID (Trace).

## 2. Information to collect

| Item                       | Information to collect                                                                                                                                             | Where to get it / whom to ask                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Higher-level boundary      | The container to expand, and the users, stores, and other systems that remain external                                                                             | Higher-level container diagram                |
| Necessary outcomes         | The results that users check before they go on to the next step, and where the expected value and success criteria are described                                   | Higher-level needs and purpose, BA            |
| Representative request     | The flow from the input to checking the result, and the side that creates the result and the side that records it                                                  | Business flow, BA and DEV                     |
| Candidate responsibilities | Among interpreting input, making decisions, recording, and making external requests, those you want to change and check separately                                 | Confirmation with the implementer (DEV)       |
| Certainty                  | The distinction between design decisions and structures confirmed in the implementation, and the placement not yet confirmed                                       | Confirmation with the implementer (DEV)       |
| Integration questions      | Results that become unknown when the other side is absent, rejects the request, or does not respond, and the range guaranteed by the common mechanisms depended on | External interface specifications, ARC and QE |

## 3. Overall procedure

1. Choose one representative request, and trace it from the input to checking the result in your notes. Find the candidates for the division from the side that creates the result and the side that records it in this flow.
2. Write “Definitions of elements and boundaries” first. Unless the responsibilities and the inputs and outputs are decided, the meaning of the arrows in the diagram is not decided.
3. In “C4 component diagram (Mermaid)”, draw the main requests and dependencies with relationship IDs.
4. In “Technical premises, constraints, and verification viewpoints”, write the observation points for success and failure of each relationship.
5. Move the placement and guarantees that you could not confirm to “Notes / future issues”.
6. Write “Overview” last. Writing it after the division and the unconfirmed range are decided lets you state clearly what is out of scope and how certain the content is.

## 4. Writing each section

### 4.1. Overview

Questions:

- What does this division make it possible for subsequent design and implementation to decide? Which range is not covered this time?
- From which higher-level description do you inherit the expected value and the success criteria?

Tips:

- Do not copy the higher-level purpose and success criteria; replace them with references. If you cannot find them in the higher-level documents, ask BA, and leave them as an open question until there is an answer.
- A proposed structure and a confirmed structure are easily mixed up. Ask DEV “How much of this did you confirm in the code?”, and mark the rest as _ASSUMPTION_:.

### 4.2. C4 component diagram (Mermaid)

Questions:

- Do the arrows point from the side that uses to the side that is used? Have you added responses as dependencies in the opposite direction?
- If you omit a main path, which decision changes?

Tips:

- Tracing two requests, one that succeeds normally and one whose external response is missing, lets you choose the paths to draw and the paths to omit.
- A common mistake is to move elements shown outside the boundary in the higher-level diagram inside the boundary because they run on the same device.

### 4.3. Definitions of elements and boundaries

Questions:

- If you remove the responsibility, who can no longer create the result?
- Do two elements hold the decision to update the same record?

Tips:

- Writing the inputs and outputs by meaning, such as “checked sales line items” and “save result”, makes visible the demarcation between the side that decides and the side that records.
- For candidates for sharing, ask “If they stay separate, which decision is duplicated?” The mere existence of functions with the same name is not a reason for sharing.
- Do not copy values, syntax, and structures; replace them with references to the documents that manage them. If a document has not been created, leave a provisional reference and where to confirm it.

### 4.4. Technical premises, constraints, and verification viewpoints

Questions on technical premises:

- Which common mechanisms and external dependencies do you rely on? Have you confirmed the guarantees of mutual exclusion, atomicity, and retry?

Questions on verification viewpoints:

- At each boundary, which conditions do you give, and what do you observe, to distinguish success from failure?

Tips:

- A missing response is easily and hastily judged as either success or not executed. Observe it separately as an unknown result.
- Hand off expected values that you cannot confirm to the detailed contract.

### 4.5. Notes / future issues

Questions:

- What basis is needed to determine the unconfirmed matters?
- If you proceed without determining them, which elements, relationships, and follow-up work stop?

Tips:

- Dividing unconfirmed claims into assumptions, pending decisions, and confirmation work lets you write the interim handling and the resolution conditions.
- Always add the name of the target element or the relationship ID. Without it, what is affected cannot be traced.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which usage situation and which higher-level success criteria each output responds to, and remove divisions that exist only for outputs that are not used.
2. Compare stopping immediately before and immediately after an external request, and look for relationships in which the remaining records cannot be distinguished from an unknown result.
3. Check whether the same decision would be scattered over multiple responsibilities if a common mechanism were removed. Remove sharing for which it would not be scattered.
4. Assume one change (to a boundary, a responsibility, or an external contract), and trace from the relationship IDs its impact on the higher-level diagram, detailed contracts, observation points, and work order. Add to the definition of any relationship that cannot be traced.

## 6. Good and bad examples

| Viewpoint                 | Good example                                                                                                                                                 | Bad example                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Use of the division       | “Respond to handing off unprinted receipts at a shift change, and pass the responsibility boundary between saving and printing to integration design”        | “Manage sales”                                                               |
| Reason for the division   | Make print integration independent, so that a print failure and the finalization of the sale can be checked separately                                       | Create as many parts as there are commands                                   |
| Meaning of the dependency | Checkout processing requests printing of the saved shop copy, and receives the issue result                                                                  | Checkout and printing process each other                                     |
| Sharing                   | Share the contact point for product lookup and saving sales records, and keep the decision on whether a sale is possible on the checkout side                | The common processing makes all decisions                                    |
| Certainty                 | Treat it as a proposed logical placement in the same process, and have DEV confirm the correspondence with the implementation                                | Write a source path that has not been investigated as if it were implemented |
| Observation point         | When the response of `REL-08` is missing, observe the saved sale and the unknown print result separately                                                     | “Check the abnormal cases”                                                   |
| Unconfirmed matter        | Do not allow automatic resending until the recovery conditions for a missing print response are determined, and put the acceptance of the print path on hold | “Consider saving”                                                            |

## 7. Viewpoints

| Viewpoint                  | What to check                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose and division       | Whether the necessity of each responsibility can be linked to the results that the higher-level container returns                                 |
| Responsibility for updates | Whether two elements separately finalize the same result                                                                                          |
| Observation at boundaries  | Whether the results checked by the starting point can be distinguished when the external side is absent, rejects the request, or does not respond |
| Delegation boundary        | Whether values, syntax, and structures are not copied, so that a change is completed only in the detailed documents                               |

## 8. Final checks

- For each path omitted from the diagram, the reason why omitting it does not change any decision is written.
- Placement and external guarantees not confirmed in the implementation are not written as determined facts.
- For each unconfirmed matter, the affected elements and relationship IDs and the interim handling are clear.
