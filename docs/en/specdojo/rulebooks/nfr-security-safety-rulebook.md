---
specdojo:
  id: specdojo:nfr-security-safety-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  recipe: specdojo:nfr-recipe
  sample: specdojo:nfr-security-safety-sample
  template: specdojo:nfr-security-safety-template
  translated_from:
    locale: ja
    source_hash: 0d9fca0114468b451877755e60e5879b86ba45caf286c9ae3082df9638ce3076
    date: "2026-12-29"
---

# Non-Functional Requirements / Security and Safety Rulebook

This rulebook defines the rules for creating `nfr-security-safety`, which defines security and safety (authentication, authorization, information protection, and auditing) among the non-functional requirements.

## 1. General policy

- For each viewpoint of access control, information protection, and auditability, define security and safety with assessment values showing that operations that are not permitted are not executed.
- Take the threats and the applicable regulations as premises, and write the requirements as constraints for which pass / fail can be assessed by tests and audits.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not rephrase them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in “Measurement and verification methods”.

## 2. Position in the documentation and term definitions

For the verification of NFRs, follow “Links to related documents” in the [[specdojo:nfr-index-rulebook|Non-Functional Requirements Index Rulebook]], and connect it to the “Quality of service” rows of `cbt-contracts` and the tests of those rows.

### 2.1. Position in the documentation

- `nfr-security-safety` is the authoritative source for the security and safety needs, and `nfr-index` is its entry point.
- Refer to `sac-*` for the acceptance criteria, `cbt-contracts` for the index to contracts and tests, and `opd-*` / `opr-*` for monitoring and incident response.

### 2.2. Term definitions

| Term                    | Definition                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Authorization deviation | An operation outside the range of permissions being allowed                                                         |
| Access subject          | A category of the user, operator, or external system that operates the system                                       |
| Exception management    | Approving a state that temporarily does not meet a requirement, with a compensating control and a deadline attached |

## 3. File naming and IDs

- Make the ID of the document to generate `nfr-security-safety`.
- Make requirement IDs `nfr-sec-<sequence>` (3 digits), and exception IDs `nfr-sec-ex-<sequence>` (3 digits). Leave the numbers of retired or merged requirement IDs as gaps, and do not reuse them.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                   | Required | Description                                                                                                                                                                                                                                                                                                   |
| ---------- | --------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `requirement`                           | Yes      | Shows that it is a requirements deliverable                                                                                                                                                                                                                                                                   |
| `rulebook` | `specdojo:nfr-security-safety-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                                                              |
| `part_of`  | `[nfr-index]` (array)                   | Optional | Shows in an array the entry point to which it belongs as a separate document                                                                                                                                                                                                                                  |
| `based_on` | Documents that are the basis            | Optional | If there are regulations or audit standards to comply with (such as the Act on the Protection of Personal Information or an internal security policy), list the documents that are the basis. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Use the following headings in a **fixed order**.

| No. | Heading                                  | Required | Acceptance criteria                                                                                                                                                           |
| --- | ---------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Overview (target and purpose)            | Yes      | What to protect (information and operations) and the events to prevent are clear                                                                                              |
| 2   | Scope of application and threat premises | Yes      | The assumed threats, the target boundary, the applicable regulations, and what is out of scope are all present, together with the range of permissions of each access subject |
| 3   | List of security and safety requirements | Yes      | Every requirement uses the 5 standard columns, and pass / fail can be assessed from the indicator and the criterion                                                           |
| 4   | Measurement and verification methods     | Yes      | Every requirement ID has a measurement method, an assessment timing, and a verification destination                                                                           |
| 5   | Exception management                     | Yes      | Exceptions are gathered in the table of this section, and each exception has a compensating control, a deadline, and an approver. Write “None” if there are no exceptions     |
| 6   | Links to related documents               | Yes      | There are navigation links to `nfr-index`, `sac-*`, `cbt-contracts`, and `opd-*` / `opr-*`                                                                                    |

- Make the 5 standard columns of “List of security and safety requirements” `Requirement ID` / `Description` / `Indicator` / `Criterion` / `Notes`, in this order.
- Make the columns of “Measurement and verification methods” `Requirement ID` / `Measurement method` / `Assessment timing` / `Verification destination`.
- Make the columns of “Exception management” `Exception ID` / `Target requirement` / `Reason` / `Compensating control` / `Deadline` / `Approver`. The `Approver` is the person with the business authority to approve security exceptions, and is separate from the approval of this document.

## 6. Writing guidance

For the whole picture of the completed example, see the sample declared in `sample` in the frontmatter.

### 6.1. Overview (target and purpose)

- **Decision criterion**: It is clear in 2 to 3 sentences which information and operations are protected, and from which events (leakage, tampering, and unauthorized operations).
- **Good example**: “Protect the contact details of customers and the sales data from viewing without permission and from tampering.”
- **Bad example**: “Operate the system safely.” (Neither what to protect nor the events to prevent are clear.)

### 6.2. Scope of application and threat premises

- **Decision criterion**: Write the assumed threats, the target boundary, the applicable regulations, and what is out of scope in a table by item, and also write the range of permissions of each access subject in a table (`Subject` / `Permitted operations` / `Operations not permitted`). What “without permission” means in the authorization requirements can be identified from this table.
- **Good example**: “Shop clerk / Sales registration and viewing inventory / Exporting customer information and changing the price master”
- **Bad example**: “General users and administrators” (There is no range of permissions, so an authorization deviation cannot be assessed.)

### 6.3. List of security and safety requirements

- **Decision criterion**: Separate authentication, authorization, information protection, and auditing into different rows, and write the `Criterion` as a count, a percentage, or a deadline. For a percentage indicator, define the population of the assessment (target and deadline) in `Description` or `Notes`. Examples of indicators are the number of authorization deviations, the rate of compliance with the deadline for fixing vulnerabilities, and the rate of missing audit logs.
- **Good example**: “`nfr-sec-002` / Fix vulnerabilities with a CVSS score of 7.0 or higher within 14 days of disclosure / Rate of compliance with the fix deadline / 95% or more / The population is the applicable vulnerabilities in the production environment whose fix deadline falls in the month assessed”
- **Bad example**: “Fix critical vulnerabilities by the deadline / Fix SLA achievement rate / 95% or more” (There is no deadline, so the population is not determined.)

### 6.4. Measurement and verification methods

- **Decision criterion**: For each requirement ID, the means of measurement (security tests, audit log verification, or vulnerability scans), the assessment timing, and the verification destination that records the assessment result (the test results of the applicable row in `cbt-contracts`, the assessment records of `sac-*`, or the inspection records of `opr-*`) are clear. Assign the roles that carry out the verification work in the plan of the verification destination, and do not write them in this document.
- **Good example**: “`nfr-sec-001` / Penetration test that attempts operations without permission / Before release and quarterly / Test results shown by the `nfr-security-safety` / `nfr-sec-001` row of `cbt-contracts`”
- **Bad example**: “Check security regularly.” (It is not clear which requirement is assessed when.)

### 6.5. Exception management

- **Decision criterion**: Follow “Content requirements” for the rule on gathering exceptions. Expired exceptions can be identified from the `Deadline` in the table.
- **Good example**: “`nfr-sec-ex-001` / `nfr-sec-002` / Waiting for the OS update of the old register terminal / Isolate the terminal on the network / 2027-03-31 / Shop manager”
- **Bad example**: “Defer the response for the time being.” (There is neither a compensating control nor a deadline, so it cannot be controlled.)

### 6.6. Links to related documents

- **Decision criterion**: Link the documents in “Position in the documentation”, the `decision` items in the project register that record design decisions (optional), and the security policy documents in a table of type, document ID, and purpose.

## 7. Prohibited content

| Prohibited content                                                           | Reason                                                                                      |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Writing only “make it safe” without a criterion                              | It cannot be verified                                                                       |
| Combining authorization and audit requirements in one row                    | It makes the cause of an accident difficult to trace                                        |
| Writing authorization requirements without defining the range of permissions | What “without permission” means cannot be identified, so the requirement cannot be assessed |
