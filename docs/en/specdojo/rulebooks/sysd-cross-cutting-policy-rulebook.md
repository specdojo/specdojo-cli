---
specdojo:
  id: specdojo:sysd-cross-cutting-policy-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  recipe: specdojo:sysd-cross-cutting-policy-recipe
  sample: specdojo:sysd-cross-cutting-policy-sample
  template: specdojo:sysd-cross-cutting-policy-template
  translated_from:
    locale: ja
    source_hash: 9394b4bda643fe76379042e72e0dd5de75b846cbcb3e49cdf19170caa52e7dcd
    date: "2026-12-23"
---

# System Design Cross-Cutting Policy Rulebook

This rulebook sets the rules for putting the constraints, exceptions, and verification conditions that several implementation areas must keep into one authoritative source. The details of values, syntax, and structures are left to the implementation, schemas, and references.

## 1. General policy

- Cover the required and prohibited conditions common to several modules, and do not bring in the procedures of individual functions or plans for temporary work.
- Make it possible to assess each rule by its input conditions and an observable expected result, and distinguish the existence of a rule from evidence that it is implemented. Do not guess undecided values.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, the revision and retirement of documents, and carrying over unresolved matters to the register; do not rephrase them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the conformance check of the rules.

## 2. Position in the documentation and term definitions

| Information                                                    | Responsibility                                                                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| System design index                                            | The location of the implementation, settings, schemas, and generated files, and where to start a change                   |
| Cross-cutting policy                                           | Authoritative source for the invariants common to several areas, their scope of application, exceptions, and verification |
| Individual designs, non-functional requirements, and operation | Details of the individual structures, target values, and procedures for notification, retention, and recovery             |
| Decision records and register                                  | Authoritative sources for the approval of exceptions, and for issues, risks, and changes                                  |

An “exception” is a condition that departs from the normal rule with approval, a “nonconformity” is an unapproved deviation, and “not checked” is the state in which evidence of conformance has not been obtained. Do not reinterpret not checked as an exception or as implemented.

## 3. File naming and IDs

- Use `sysd-cross-cutting-policy.md` as the basic file name.
- Use `scp-<category>-<sequence number>` for rule IDs, and make them unique within the same scope of application.
- Use categories such as `ERR` (errors), `IDM` (idempotency), `TIM` (time control), `RET` (retry), `LOG` (logs), `TRC` (tracing), `SEC` (protection), `CFG` (settings), and `MOD` (boundaries). Do not hide a required area by adding a category.
- Do not reuse a Rule ID that has been replaced or retired; leave the successor Rule ID or the reason for the retirement in the rule list. The Owner of that Rule checks that the references listed in the impact of changes in “Related navigation links” (the system design index, implementation, tests, and operation documents) and the mapping to verification have been updated.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                              | Required | Description                                                                    |
| ---------- | ------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------ |
| `type`     | `architecture`                                                     | Yes      | Type of the design deliverable                                                 |
| `rulebook` | `specdojo:sysd-cross-cutting-policy-rulebook`                      | Yes      | Declares the ID of this rulebook                                               |
| `part_of`  | ID of the design index                                             | Optional | Connects to the design index                                                   |
| `based_on` | Documents used for the decisions, within the range of dependencies | Optional | Include only documents used for the decisions within the range of dependencies |

## 5. Content requirements

The template is authoritative for the order of headings and the skeleton of the tables, and this section sets the requirements on meaning.

| Content                                       | Required | Information needed for the meaning and the assessment                                                                                                                                                        |
| --------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview                                      | Yes      | The scope and what is out of scope, which takes priority on a conflict, the contribution to the higher-level value, and who uses it for which decision                                                       |
| Rule list                                     | Yes      | ID, category, summary, requirement level, and Owner. Corresponds to all the details, and connects to the implementation status, or to the fact that it is waiting to be checked, and the timing of the check |
| Details of each rule                          | Yes      | The six elements Rule, Rationale, Scope, Enforcement, Exception, and References. Conditions, expected results, authoritative sources, and verification                                                       |
| Exceptions                                    | Yes      | The target Rule ID, reason, impact, deadline, decision maker, condition for returning, and reference to the decision of each approved exception. The distinction from nonconformities                        |
| Related navigation links                      | Yes      | Entry points to the design, non-functional requirements, operation, tests, and decision records. The impact of a change to a Rule on schemas, compatibility, migration, and regression                       |
| Unresolved matters and publication conditions | Yes      | The target Rule IDs that are undecided, and the open questions and their impact (interim handling). The conformance check to finish before the document is used as a basis for implementation                |

- Always consider common errors, idempotency, time limits and cutting off, retry, diagnostic logs and audit, tracing, secrets and permissions, overriding settings, and module boundaries. For those that do not apply, show the reason and the alternative (or the reason why no alternative is needed).
- If there is no HTTP API, cover the error contract of the CLI or the like; if there is no database, cover saving files and consistency in intermediate states. Do not make the absence of a particular technology the reason for putting a whole area out of scope.
- For retry, connect the premise of idempotency, the classification of signals, how attempts are counted, the limits of attempts and backoff, and the action on reaching the limit to the values or setting keys in the authoritative sources. If they are not defined, put acceptance on hold.
- For timeouts, link the settings and units for each path, what is terminated, the partial output and saved state, and the condition to resume. For logs and monitoring, show the correlation, the masking, the retention, and the range of detection, notification, and first response.
- In a completed example, state explicitly that the fictional authoritative sources and verification commands are not bundled, and do not treat a verification plan as evidence of execution.

## 6. Writing guidance

The following are local examples of decisions. See the sample for the completed example.

### 6.1. Overview

The decision criterion is that the reader can explain the target, the boundary beyond which the rules do not apply, and the decision on a conflict.

- Good example: “Covers the CLI and daily processing, prevents infinite retries, and reduces the recovery burden on participants. On a conflict with the contract of an external integration, the contract takes priority.”
- Bad example: “Apply appropriate rules to the whole.” The target and the boundary cannot be judged.

### 6.2. Rule list

The decision criterion is that the Rule IDs in the list, the details, and the conformance check correspond, and that the summary combined with the requirement level gives the same meaning of requirement or prohibition. The recommended columns are `Rule ID / Category / Summary / Level / Owner`, and you may put the conformance status and the timing of the check in a separate table. Do not maintain the progress of work a second time in the body.

- Good example: “`scp-CFG-001`, do not start with invalid settings, MUST, DEV, not compared with the implementation, check with V2 before starting.”
- Bad example: “Separate the responsibilities for settings, MUST NOT.” Combined with the requirement level, it is the opposite of the intent.

### 6.3. Details of each rule

The decision criterion is that, under the same conditions, the expected behavior and pass or fail are unique, and that the authoritative source to verify against can be reached. Limit the Rule to the invariant, put the entry point for verification in Enforcement, and put low-level procedures in the authoritative sources of implementation and operation.

- Good example: “Allow a resend only after comparing the saved acceptance result. On a missing response, keep the unknown result, and do not resend automatically. Connect the regression targets and the command to execute to the verification table.”
- Bad example: “Retry according to criticality.” There is no authoritative source for the categories, the correspondence with signals, or the limits, so no decision can be made.

### 6.4. Exceptions

The decision criterion is that it is possible to return to the normal rule, and to distinguish unapproved nonconformities from approved deviations.

- Good example: “The provisional permission for the dependency covers only the target adapter, until the migration is completed, with the decision and the condition for returning recorded. Report a violation as an issue.”
- Bad example: “In an emergency, lifted indefinitely at the discretion of the person in charge.” The impact, the deadline, and the return cannot be tracked.

### 6.5. Related navigation links

The decision criterion is that readers can go on to the current authoritative sources, and can choose what has to follow at a change. Refer to each document by the document name of the reference.

- Good example: “A change to the storage format keeps the schema and the migration in sync, and checks the regression of the old format and of re-execution. The operation index has not been created, so it is connected after it is in place.”
- Bad example: “See the designs by provider, all of operation, and the old flow.” There is no existing ID or relative path, so they cannot be identified.

### 6.6. Unresolved matters and publication conditions

The decision criterion is that it is clear which Rule ID's acceptance each open question blocks, and what the interim handling is. Do not regard a work ID that has not been issued as issued.

- Good example: “`_UNDECIDED_`: Notification destination. Until it is decided, treat the detection and notification of `scp-LOG-001` as not checked, and keep the check by failure injection as a premise of acceptance.”
- Bad example: “NFR / OPD will be connected later.” It is unclear what is undecided and which rule it affects.

## 7. Prohibited content

| Prohibited content                                                                                    | Reason                                                                 |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Reproducing in full the values, syntax, and structures of the implementation, schemas, and references | It means duplicate maintenance                                         |
| Making up limits, setting keys, or implementation statuses that have not been checked                 | It gives implementation and verification wrong premises                |
| Confusing what does not apply with what is not yet in place, and removing a required area             | The responsibilities for failure, recovery, and observation go missing |
| Giving only the name of a check, without the input, the expected result, and the execution path       | Pass or fail cannot be reproduced                                      |
| Scattering exceptions, and omitting the deadline, the decision, and the return                        | It is impossible to return to the normal rule                          |
| Reusing a Rule ID that has been replaced or retired, or not showing the successor                     | References from the implementation and tests cannot be traced          |
