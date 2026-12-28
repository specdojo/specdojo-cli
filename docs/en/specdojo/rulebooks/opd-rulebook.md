---
specdojo:
  id: specdojo:opd-rulebook
  type: rulebook
  deliverable_type: operations
  status: draft
  target_format: markdown
  sample:
    - specdojo:opd-access-control-sample
    - specdojo:opd-incident-management-sample
    - specdojo:opd-monitoring-sample
  template: not-needed
  translated_from:
    locale: ja
    source_hash: b204b91e52ed3646ccf28e780d54a3204ee73f81aa0ae185c66ce04708fc81ea
    date: "2026-12-28"
---

# Operations Policy and Design Rulebook

This rulebook defines the criteria for writing `opd-<term>`, a separate document for each operations domain that holds the policy for steady-state operation.

## 1. General policy

- This document covers only `opd-<term>`. The [[specdojo:opd-index-rulebook|Operations Policy and Design (Overall Structure) Rulebook]] is the authoritative source for the section structure and writing criteria of `opd-index`, which this document does not cover.
- Make `opd-<term>` a document for deciding, for one operations domain such as monitoring, incident response, or permissions, on the differences (additions, elaborations, and exceptions) from the controls of `opd-index`.
- Create `opd-<term>` only when the applicable section of `opd-index` becomes long and is easier to maintain as a separate document. For operations domains that are not separated, write them in `opd-index`.
- The content requirements and the writing guidance determine the outline and the criteria for filling it in, so a separate template is not needed.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance criteria of the operations policy.

## 2. Position in the documentation

| Document               | What it covers                                                                                                                                              | Authoritative source for the writing criteria                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `opd-index`            | Authoritative source for the policy and controls of steady-state operation (such as SLOs, demarcation of responsibilities, change management, and recovery) | [[specdojo:opd-index-rulebook\|Operations Policy and Design (Overall Structure) Rulebook]]                                     |
| `opd-<term>`           | Differences from `opd-index` for one operations domain                                                                                                      | This document                                                                                                                  |
| `opr-index` and others | Execution procedures and evidence                                                                                                                           | [[specdojo:opr-index-rulebook\|Operations Procedure Index Rulebook]], [[specdojo:opr-rulebook\|Operations Procedure Rulebook]] |

- If the same control differs between `opd-index` and `opd-<term>`, treat `opd-index` as authoritative.
- When you revise a control in `opd-index`, revisit each `opd-<term>` that has that section as a difference, and check that the premises of the difference still hold.

## 3. File naming and IDs

- Make the ID `opd-<term>` (kebab-case; for example, `opd-monitoring`). Use a lowercase kebab-case noun phrase describing the target for `<term>`. If the glossary contains the same concept, follow its terminology.
- The recommended filename is the ID with `.md`.
- As with `opd-index`, the recommended location is `docs/ja/product/090-operations/` in the [[specdojo:docs-structure-guide|Documentation Structure Guide]].

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                      | Required | Description                                                                                                                                                                                                                                                                                                                                                             |
| ---------- | ------------------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `operations`                               | Yes      | Shows that it is an operations deliverable                                                                                                                                                                                                                                                                                                                              |
| `rulebook` | `specdojo:opd-rulebook`                    | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                                                                                                                        |
| `based_on` | Deliverables used for the design decisions | Optional | List only the deliverables used directly for the design decisions on steady-state operation (for example, `nfr-*` / `sac-*` / `br-*`, and `pjr-*` tickets in the register). Handle OPRs in the navigation links of the body, and do not list them here. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the headings in the following order, and number the sections without gaps.

| Order  | Heading                                       | Required | Content                                                                                                                                                                |
| ------ | --------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First  | Overview (`<term>`)                           | Yes      | The operations domain covered, and that this is a set of differences from `opd-index`                                                                                  |
| Middle | Sections with differences                     | Yes      | Of the sections of `opd-index` (from “Scope and premises of operations” to “Inquiry handling policy”), place one or more that have differences, with the same headings |
| Last   | Links to related documents (`opr` and others) | Yes      | Navigation links to `opr-index` and to the procedures of this domain                                                                                                   |

Do not place sections of `opd-index` that have no differences. This avoids duplicating the same content in the separate document.

## 6. Writing guidance

### 6.1. Overview (`<term>`)

- In 1 to 3 lines, show the operations domain covered and which sections of `opd-index` this document adds to, elaborates, or makes exceptions to.
- Good example: “Defines the granting and revocation of permissions, account audits, audit logs, and emergency access as differences from `opd-index`.” Bad example: “Explains permissions.”

### 6.2. Sections with differences

- For what to fill in for each section (such as the scope, indicators, decision makers, and notification destinations), follow the writing guidance of the [[specdojo:opd-index-rulebook|Operations Policy and Design (Overall Structure) Rulebook]].
- Write each statement so that it is clear whether it is an addition, an elaboration, or an exception, and attach a reason to each exception.
- Write decision makers, approvers, and notification destinations as Role names or contact point names, and write conditions with numbers, cycles, and deadlines so that they can be assessed.
- Good example: “Shorten the account audit from quarterly in `opd-index` to monthly (exception: because a shared account is used).” Bad example: Restating the SLO table of `opd-index` as is.

### 6.3. Links to related documents (`opr` and others)

- Always place a navigation link to `opr-index`. If there is an `opr-<term>` that covers this domain, list it as well.
- If there is no `opr-<term>` for this domain, write `No opr-<term> (covered in opr-index)` in the notes of that row, and do not omit the navigation link to `opr-index`.
- List migration documents (`mip-*` / `mtp-*` / `cop-*` / `otp-*`) for reference only when they are used for decisions.

| Type | Document ID | Purpose | Notes |
| ---- | ----------- | ------- | ----- |

## 7. Prohibited content

| Prohibited content                                                                                                                | Reason                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Restating the same control as `opd-index` without showing it as a difference                                                      | The authoritative source is duplicated, and the copies diverge on revision                                    |
| Writing an exception without showing the section of `opd-index` on which the difference is based                                  | It cannot be determined which control is overridden                                                           |
| Writing conditions and targets only in vague words without numbers, cycles, or deadlines                                          | Whether they are met cannot be assessed                                                                       |
| Writing procedures step by step (as command sequences or checklists). Place procedures in `opr-*`, and place only references here | The authoritative source for the policy and the procedures is duplicated, and updates become inconsistent     |
| Omitting the navigation link to `opr-index`                                                                                       | The entry point to the procedures becomes unclear during operation                                            |
| Writing the names or contact details of individuals                                                                               | Personal information leaks on publication or distribution, and a revision is needed at every personnel change |
