---
specdojo:
  id: specdojo:sysd-critical-flows-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  recipe: specdojo:sysd-critical-flows-recipe
  sample: specdojo:sysd-critical-flows-sample
  template: specdojo:sysd-critical-flows-template
  translated_from:
    locale: ja
    source_hash: 53ee9bfdb080e29ab5142b5fe8863bc5020f5b2dd034c7b98d8f42f3b1b978f5
    date: "2026-12-23"
---

# System Design Critical Flows Rulebook

This rulebook defines the rules for describing the processing boundaries, persistence points, re-executability, and behavior on failure that lead to accidents or misunderstood specifications, and the navigation links to the authoritative sources of implementation, tests, and operation.

## 1. General policy

- Make the list and the details the same set of flow IDs, with at most five and no exceptions. When the number would exceed five, first decide on merging, replacing, or putting flows out of scope, and check the count and the reasons for selection.
- Give the consequences of getting order, mutual exclusion, duplication, partial success, external failure, and human approval wrong priority over complete coverage of normal processing.
- The implementation, schemas, and references are the authoritative sources for values, syntax, and data structures. Place only a unique reference and the conditions to check.
- Distinguish design requirements, confirmed behavior, and conformance that has not been checked, and do not treat unresolved business decisions or operating conditions as completed.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the business acceptance check.

## 2. Position in the documentation and term definitions

| Information                                        | Responsibility boundary with this document                                                                                              |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| System design index                                | Authoritative source for the location of the implementation, settings, and definition files, and for the common conditions              |
| Business flow and status transition specification  | Authoritative sources for the affected people, start conditions, and status terms                                                       |
| Tests, operations procedures, and decision records | Authoritative sources for verification, recovery operations, and whether to adopt. Show the mapping to the flows and the impact of gaps |

- **Persistence point**: A point at which data is saved that serves as evidence of the determined state even after an interruption. Distinguish it from a point at which a request has only been sent.
- **Re-executability**: The result of a repeated operation, and the conditions under which executing it is allowed. Also show the paths for which idempotency is not guaranteed.
- **Compensation**: Recovering consistency after a partial success through cancellation, reversal, or alternative processing. Distinguish it from deleting history.

## 3. File naming and IDs

- Use `sysd-critical-flows.md` as the base for the file, and place it in the set of system design documents of the target.
- Follow the namespace of the adopting project for the document ID. Make flow IDs unique in the form `scf-001`, and do not reuse retired IDs.
- Make the flow name express the result after success. Also give the unresolved matters and verification conditions IDs that are unique within the document, and link them to the flow IDs.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                          | Required | Description                                                                                                            |
| ---------- | -------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------- |
| `type`     | `architecture`                                                 | Yes      | Type of the design deliverable                                                                                         |
| `rulebook` | `specdojo:sysd-critical-flows-rulebook`                        | Yes      | Declares the ID of this rulebook                                                                                       |
| `part_of`  | ID of the system design index                                  | Optional | Shows the system design index it belongs to                                                                            |
| `based_on` | Basis used for the decisions, within the range of dependencies | Optional | Limit it to the basis within the range of dependencies, and do not uniformly copy the documents behind a reference hub |

## 5. Content requirements

All sections are required. The declared template is the authoritative source for the order of headings, the tables, and the entry fields, and the following is the authoritative source for the requirements on meaning.

| Content                                   | Purpose and conditions to satisfy                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                                  | Shows the scope and what is out of scope, the policy for managing at most five flows, the connection to the design index, and the information to publish and to exclude                                                                                                                                                                                                    |
| Critical flow list                        | Maps the ID, name, and accident concern to the affected users / operators, the impact if it is left alone, the expected effect, and the reason it has priority over normal processing                                                                                                                                                                                      |
| Flow details                              | For each flow, shows the purpose, trigger, range, and main inputs and outputs, a diagram, the persistence points, consistency, idempotency, and re-execution, the conditions for retention, compensation, and resumption on failure, and acceptance criteria that users can check                                                                                          |
| Observability and operational integration | For each flow, separately shows the correlation key and tracking range, the propagation range of the trace or the reason for not adopting it, the authoritative source of the monitoring conditions and thresholds, the implemented behavior, and the first response by humans and where it is escalated                                                                   |
| Links to related documents                | Shows unique navigation links to the implementation and settings, tests, operation, and decision records, and the impact of changes on contracts, schemas, generated files, the CLI, and the compatibility of saved records. For unresolved matters, shows the open question, dependencies, impact on acceptance and operation, interim handling, and resolution condition |

In the diagram, show the boundaries between the inside and outside of the system, services / processes, and storage locations, the main identifiers, and the meaning of synchronous and asynchronous and of the arrows, and separate the acceptance of a request from the completion of the business activity. Distributed tracing is not required; show how processes are correlated.

Make a test reference an existing path or test ID, and map the execution method, target condition, expected result, and judgment of failure to the acceptance criteria. Distinguish the location, the coverage, and the execution result, and connect gaps to the unresolved matters. Follow the division into internal contracts and external contracts in the contract list (`cbt-contracts`).

## 6. Writing guidance

### 6.1. Overview

- Decision criterion: The entry and exit of the target and the range of publication can be identified.
- Good example: “From the sales request to the reconciliation of acceptance. The published version contains only the design conditions, and excludes purchase records by customer.”
- Bad example: “Operate the whole system safely.” The boundary is unclear.

### 6.2. Critical flow list

- The recommended columns are ID, name, accident concern, affected people, business impact, and expected effect and reason for selection. The priority alone is not a reason for selection.
- Decision criterion: Additional candidates can be compared with the existing flows by the loss that duplication or interruption causes to the affected people.
- Good example: “A resend after a missing response causes double sales, so it has priority over browsing.”
- Bad example: “Important, so High.” There is no basis for giving it priority over other candidates.

### 6.3. Flow details

- Decision criterion: At each persistence point, the state that remains after an interruption and the condition to resume are uniquely determined. Link limits that depend on settings to a key or a unique design reference.
- Good example: “For a missing response after acceptance, reconcile by transaction ID, and do not resend until it is confirmed that it was not accepted. At acceptance, confirm that entering the same ID twice results in one sale.”
- Bad example: “Retry on failure.” It does not distinguish an accepted request, a save failure, and a communication failure.
- Good example of a diagram: Separate the inside of the CLI, saving on the terminal, and external acceptance, and connect them by the same transaction ID. Distinguish sending from the reconciliation after a missing response in the legend.
- Bad example of a diagram: “Accept → save → complete.” The party that saves, the identifier, and the path when the response is missing are unclear.

### 6.4. Observability and operational integration

- Decision criterion: The detection condition, the implemented behavior, the response by humans, the contact for inquiries, and where to record are separated. Do not treat an undecided threshold as meaning that no notification is needed.
- Good example: “Stop automatic processing on one duplicate finalization. The first responder checks the retained records and passes them to the contact for technical inquiries.”
- Bad example: “The runner is in charge.” It makes a machine the responsible party.
- Good example of correlation: “External acceptance, to which the internal trace cannot be passed, is matched with the CLI and the saved store copy by the transaction ID and the acceptance ID.” Write the common policy only once, and link it to the key and range of each flow. If it has not been checked whether tracing is adopted, show the alternative and the condition to check.
- Bad example of correlation: “Record the `trace_id`.” It is unclear whether it can be traced from the boundary to the storage location.

### 6.5. Links to related documents

- Decision criterion: The authoritative sources, verification, and unresolved matters can be reached, and procedures that have not been created can be told apart from references that have been checked.
- Good example: “V-01 makes a double update a fail in the specified test. If the reconciliation procedure of U-01 is not yet in place, put automatic resending on hold when acceptance is unknown.”
- Bad example: “See the tests and OPR.” The location, the condition that must hold, and the impact of what is not yet in place are unclear.

## 7. Prohibited content

| Prohibited content                                                                                                                                                         | Reason                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Listing six or more flows in total, or covering all APIs and normal processing                                                                                             | The list and the details have at most five flows without exception, and mistakes that lead to accidents have priority over complete coverage of normal processing |
| Treating processing as complete before it is saved, or instructing retries, compensation, or automatic resumption without a basis                                          | -                                                                                                                                                                 |
| Settling for a general name or a glob alone as the reference to the implementation, settings, tests, or recovery procedures                                                | -                                                                                                                                                                 |
| Treating the existence of a test file as evidence of scenario coverage or successful execution                                                                             | -                                                                                                                                                                 |
| Omitting the impact, interim handling, or resolution condition of an unresolved matter, or confusing the machine that performs an action with the first response by humans | -                                                                                                                                                                 |
