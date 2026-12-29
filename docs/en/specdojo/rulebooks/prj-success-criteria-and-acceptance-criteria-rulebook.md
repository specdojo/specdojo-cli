---
specdojo:
  id: specdojo:prj-success-criteria-and-acceptance-criteria-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:prj-success-criteria-and-acceptance-criteria-recipe
  sample:
    - specdojo:prj-success-criteria-and-acceptance-criteria-sample
    - specdojo:kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample
  template: specdojo:prj-success-criteria-and-acceptance-criteria-template
  translated_from:
    locale: ja
    source_hash: 690fd3c1f7d18d1a3ccacb76b9fcdfcb172cc511c70d6b0ebaf06cca558c1b05
    date: "2026-12-28"
---

# Success Criteria and Acceptance Criteria Rulebook

This rulebook defines the rules for creating a document that is used to decide, by assessment criteria and evidence, on success in terms of the business value of a project and on the acceptance of its initial publication or initial release.

## 1. General policy

- **Scope**: Cover the success criteria of the project as a whole, and the acceptance criteria that assess the start of value provision. Leave the detailed acceptance criteria for each business scenario and each system to downstream documents.
- **Categories of assessment**: Divide the success criteria into the initial publication or initial release, the short term after operation starts, and medium- and long-term business and social outcomes. The acceptance criteria assess the state in which value provision can start; do not make the number of uses after publication or medium- and long-term outcomes required conditions of initial acceptance. Follow “Acceptance criteria” for the handling of acceptance criteria that can be assessed only after initial acceptance.
- **Level of description**: Handle assessment conditions at the level of needs, and leave implementation details, individual test procedures, and design decisions to subsequent deliverables.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents and the checks of headings and wikilinks in the validation of the repository, and do not include them in the verification or acceptance criteria of the business.
- **What to follow up on at a revision**: When you change a business value, a threshold or assessment timing of the success criteria, or a required condition of initial acceptance, compare again the business acceptance criteria, system acceptance criteria, and related tests that inherit the changed condition ID, and the evidence already obtained under that condition. The role code that owns this document takes on identifying what is affected, and the role code that owns each affected item takes on comparing it again.

## 2. Position in the documentation

On the basis of the project scope, this document defines the assessment of success and of initial acceptance for each business value. Downstream, the business acceptance criteria ([[specdojo:bac-rulebook|Business Acceptance Criteria Rulebook]]) inherit the business values and acceptance criterion IDs of this document and detail the pass or fail for each business scenario, and the system acceptance criteria inherit the conditions of technical acceptance and detail the pass or fail for each system.

```mermaid
flowchart LR
  POV["Project overview"]
  PSC["Project scope"]
  SAC["Success criteria and acceptance criteria"]
  BAC["Business acceptance criteria"]
  SYS["System acceptance criteria"]

  POV --> PSC --> SAC --> BAC
  SAC --> SYS

  classDef target stroke-width:4px
  class SAC target
```

## 3. File naming and IDs

- **Recommended location**: `docs/ja/projects/<project-id>/020-project-definition/prj-success-criteria-and-acceptance-criteria.md`.
- **Recommended ID**: `<project-id>:prj-success-criteria-and-acceptance-criteria` (example: `prj-0001:prj-success-criteria-and-acceptance-criteria`).
- **Filename**: `prj-success-criteria-and-acceptance-criteria.md`. For a Japanese name, use `成功基準と受入条件.md`.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                                         | Required | Description                                                                            |
| ---------- | --------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------- |
| `type`     | `project`                                                                                     | Yes      | Represents a management document of the project                                        |
| `rulebook` | `specdojo:prj-success-criteria-and-acceptance-criteria-rulebook`                              | Yes      | Declares the ID of this rulebook                                                       |
| `based_on` | `prj-scope` used as the basis, and `prj-overview` used as the basis for the expected benefits | Optional | If the deliverable catalog has `depends_on`, limit it to within its transitive closure |

## 5. Content requirements

The template declared in the frontmatter is the authoritative source for the heading order, tables, and the skeleton of entry fields. The content requirements of each section are defined here.

- **Assessment target and scope of application (required)**: What is in scope, what is out of scope, the assessment stages, and the conditions required for and not included in initial acceptance must be distinguishable.
- **Success criteria; Acceptance criteria (each required)**: The condition, the assessment, the measurement or evidence, the verifier, and the approver must be traceable from the business value. Follow “Writing guidance” for the specific items to describe.
- **Assessment procedure and evidence (required)**: Show the order of checking for each condition, the assessment timing, where the evidence is stored, the verifier, and the approver, and make it possible to trace from the comparison with the pass criteria to the acceptance decision. For a rejection, define the corrective action, the condition IDs to recheck, and the reassessment timing. Follow “Writing guidance” for the range in which evidence is published.
- **Exception conditions and unresolved matters (optional)**: For each open question, show the impact on the assessment and the interim handling, and state explicitly whether initial acceptance can proceed.

## 6. Writing guidance

### 6.1. Common

- Put the success criteria and acceptance criteria in separate tables, and map at least one business value to each condition.
- Make a business value an effect or state expected for users or the business, and express it so that the target users, the usage situation, or the expected benefit can be read.
- Express each condition so that it is measurable and reproducible.

### 6.2. Success criteria

- For the initial publication or initial release, cover task completion by representative users; for the short term, use, adoption, and direct improvement; and for the medium and long term, the contribution to business and social outcomes.
- Keep success criteria that can be measured only after publication in the success criteria table as well, with the assessment timing and verifier defined.
- State the way of checking explicitly not only for quantitative indicators but also for qualitative conditions such as adoption in operation and acceptance by users. For a threshold, describe the measurement target, the unit, and the denominator or basis of comparison.
- For outcomes affected by external factors, do not assert causation by this project alone; check the change before and after use and the contribution.
- When you set low cost, a lighter cost burden, free provision, or the like as a business value, measure at least the additional cash expenditure, human work time, and continuing operational burden separately. When existing assets, donations, or free tiers are used, define how they are handled in the evaluation, and do not regard shifting the burden to unpaid human labor as success.

Recommended table (success criteria):

| ID  | Corresponding business value | Condition | Assessment criterion | Measurement method | Assessment timing | Verifier |
| --- | ---------------------------- | --------- | -------------------- | ------------------ | ----------------- | -------- |

### 6.3. Acceptance criteria

- In the `Type` column, classify the acceptance viewpoint (such as user viewpoint, documentation system, kata, technical acceptance, quality, and suitability for publication). Distinguish technical conditions from the business value they support, and state the verifier explicitly.
- Write a condition as “target, operation or check, and expected result”, and map it to the pass criteria and evidence (such as the referenced file, log, or record).
- Limit one condition to a range whose pass or fail can be assessed at one time. When content that can be assessed at different times is mixed, use a separate condition ID for each timing.
- For content that can be assessed only after initial acceptance, keep it in the acceptance criteria if it is the pass or fail of completing a deliverable or migration, and move it to the success criteria if it is an outcome of use or of the business. For what you keep in the acceptance criteria, write in “Assessment target and scope of application” that it is not included in initial acceptance, the assessment timing, and the reason why value provision may start without assessing it.
- The verifier checks that the condition is met and the evidence, and the approver decides on acceptance from the result. Assign a human role as the approver, and do not leave the final decision on acceptance to an AI Agent. An AI Agent may take on the comparison of evidence as a verifier.
- Write the verifier and approver by role name, and do not write personal names.

Recommended table (acceptance criteria):

| ID  | Corresponding business value | Type | Condition | Pass criteria | Evidence | Verifier | Approver |
| --- | ---------------------------- | ---- | --------- | ------------- | -------- | -------- | -------- |

Good example: “AC-04: The opening balances of cash and sales on credit, known at the end of the year, differ by 0 yen from the migration source (required for initial acceptance)” “AC-07: The opening balance of products, entered after the settlement of accounts is finalized, differs by 0 yen from the value in the settlement of accounts (not included in initial acceptance)”

Bad example: “AC-04: All opening balances match the migration source” (the pass or fail cannot be decided until the settlement of accounts is finalized, and initial acceptance stops)

### 6.4. Assessment procedure and evidence

- Show evidence by the type of record and a reference to where it is stored, and do not copy its content into the text.
- Place evidence that contains customer information, personal information, or transaction details (example: a screenshot of the outstanding credit balance screen) in nonpublic storage, and keep only the reference to where it is stored and the check result in public documents and public repositories.

Good example: “Evidence for AC-02: acceptance check record (nonpublic shared folder of the shop); the check result is pass”

Bad example: “Evidence for AC-02: a screenshot showing the outstanding credit balance of 1,200 yen of customer A is attached”

### 6.5. Exception conditions and unresolved matters

- Write the interim handling including the conditions put on hold and when it will be decided. Start an undecided threshold or range with _UNDECIDED_:.
- For the impact on the assessment, write the affected condition IDs and whether initial acceptance can proceed.

Recommended table (exception conditions and unresolved matters):

| Open question | Impact on the assessment | Interim handling |
| ------------- | ------------------------ | ---------------- |

## 7. Prohibited content

| Prohibited content                                                                                                              | Reason                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Success criteria or acceptance criteria that do not correspond to a business value                                              | It cannot be traced what the assessment is for                                          |
| Treating only the number of deliverables, the number of functions, or the work completion rate as business value                | The change that occurs for users and the business cannot be assessed                    |
| Moving success criteria after publication to the unresolved matters, and not defining the responsibility for measurement        | The assessment of success ends with initial acceptance alone                            |
| Replacing medium- and long-term business and social outcomes with only the short-term number of uses                            | It trivializes the ultimate purpose of the project                                      |
| Describing a threshold without a measurement method                                                                             | Reproducibility cannot be ensured                                                       |
| Assessing low cost only by a reduction in cash expenditure, and excluding the work and operational burden                       | Shifting the burden to people is mistaken for success                                   |
| Acceptance assessment without a verifier or an approver                                                                         | The responsibility for checking or the final responsibility becomes unclear             |
| Declaring a pass without evidence                                                                                               | It cannot be audited or traced                                                          |
| Assigning an AI Agent as the approver                                                                                           | Humans can no longer take on the final decision on acceptance and accountability for it |
| Writing evidence that contains customer information or personal names, or the personal name of a verifier, in a public document | Information that must not be published goes out into the public range                   |
