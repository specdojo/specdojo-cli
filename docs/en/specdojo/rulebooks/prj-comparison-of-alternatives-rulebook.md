---
specdojo:
  id: specdojo:prj-comparison-of-alternatives-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:prj-comparison-of-alternatives-recipe
  sample: specdojo:prj-comparison-of-alternatives-sample
  template: specdojo:prj-comparison-of-alternatives-template
  based_on:
    - specdojo:rulebook-authoring-standard
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 31d1680430ae005f207301ab877ee290d84f0dabeac9453bb7819af6e4ee5e6e
    date: "2026-12-25"
---

# Comparison of Alternatives Rulebook

This rulebook defines the criteria for comparing several alternatives under the same conditions, and for keeping the basis for the adoption decision and the revision triggers.

## 1. General policy

- The target is the comparison of technical and policy alternatives that solve issues of the business and users.
- For each comparison layer (a unit of decision compared at the same level of abstraction), compare at least two complete alternatives, each of which can achieve the same purpose on its own.
- Inherit the issues, constraints, necessary capabilities, and evaluation conditions from the preceding documents, widen the candidates by external research, and keep a verifiable basis.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance criteria of the business.

## 2. Position in the documentation

```mermaid
flowchart LR
  PSC["Project scope"]
  PIA["Project issues and approach"]
  ACD["Assumptions, constraints, and dependencies"]
  COA["Comparison of alternatives"]
  DEC["Decision items in the project register"]

  PSC --> COA
  PIA --> COA --> DEC
  ACD --> COA

  classDef target stroke-width:4px
  class COA target
```

## 3. File naming and IDs

- Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common location and naming.
- The recommended location is `docs/ja/projects/<project-id>/020-project-definition/`, and the recommended filename is `prj-comparison-of-alternatives.md`. When a Japanese name is used, make it `代替案比較.md`, and be consistent within the project.
- The recommended ID is `<project-id>:prj-comparison-of-alternatives`.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                               | Required | Description                                                                            |
| ---------- | --------------------------------------------------- | -------- | -------------------------------------------------------------------------------------- |
| `type`     | `project`                                           | Yes      | Match the `deliverable_type` of this document                                          |
| `rulebook` | `specdojo:prj-comparison-of-alternatives-rulebook`  | Yes      | Declare the ID of this rulebook                                                        |
| `based_on` | Documents used directly for the comparison decision | Optional | Specify the scope, the issues and approach, the assumptions and constraints, and so on |

## 5. Content requirements

The template in the frontmatter is the authoritative source for the heading order, tables, and entry fields. The conditions for sufficient content are defined below.

- **Comparison purpose and premises; Alternatives compared (required)**: Show what to decide and what is out of scope, the basis for selecting the candidate categories, and the path of each alternative to solving the issue. When there is more than one layer, decision IDs and the decision order are also required.
- **Evaluation axes and evaluation criteria; Comparison results and rationale for adoption (required)**: Show the assessment conditions linked to the issues and constraints, the evaluation under the same conditions and the basis for the adoption decision, and the technical feasibility, external dependencies, and impact on what follows.
- **Risks and trade-offs (required)**: Distinguish the uncertainty of each alternative from the disadvantages accepted, and show the mitigation and the scope and done criteria of the follow-up work.
- **Decision and revision (an independent section is optional)**: The final decision maker, the re-evaluation triggers, and where to record are required. If there is no independent section, merge them into “Comparison results and rationale for adoption”.

## 6. Writing guidance

### 6.1. Common

- Gather the reasons and evidence for the adoption decision in the evaluation results, and refer to them from the summary of the decision. Make estimates, risk analysis, and verification results traceable from the place of the decision.
- Refer to the authoritative sources for the detailed design, product specifications, implementation, and schema, and keep in the comparison only the differences, constraints, and impact that affect the adoption decision.

### 6.2. Comparison purpose and premises

- From the scope and issues, define what to decide and what is out of scope, and narrow it down to a layer such as business operation, solution method, buy / build, or product. Include development strategy or work management only when it is an explicit target of the decision.
- When there is more than one decision, give them decision IDs such as `D-01` and a decision order. Read the preceding documents as the basis for the issues, constraints, and evaluation conditions.
- **Good example**: “In D-01, choose a solution method that can keep up sales records. Products are selected if an existing-service alternative remains, and e-commerce is out of scope.”
- **Bad example**: “Decide the product to use first, and make the reasons for introducing it into a comparison table.” The issue and the range of comparison cannot be judged.

### 6.3. Alternatives compared

- For each alternative, show the path to achieving the purpose, the scope, and the main structure including business operation. Put parts that complement each other together into one complete alternative.
- Define the candidate categories and selection criteria first by similar responsibility and range of integration, and look for strong alternatives among improvement of the current operation, general-purpose tools, existing products, custom builds, and outsourcing. As needed, also include alternatives that use no dedicated tool and direct external competitors.
- Distinguish standards and methodologies from products, and check the responsibilities, data storage, supported environments, and possibility of migration in official materials. When you call something representative of the market, show an objective basis.
- **Good example**: “Compare unified paper forms, a shared spreadsheet, an existing service, and a custom build on the same issue of sales records.”
- **Bad example**: “Make screens, a database, and development tools separate alternatives, and adopt all of them.” They are not alternatives for one decision.

### 6.4. Evaluation axes and evaluation criteria

- The minimum is the six viewpoints **effect, cost, period, risk, business fit, and technical feasibility**. Business fit means the fit with the procedures and team structure of the users; operability and maintainability, separated as needed, means the burden of continuing operation.
- Even when the axes differ by layer, omitting a minimum viewpoint requires the name of the viewpoint and the reason it is not needed, and merging one requires where it is merged and the assessment condition. An explanation in another section alone cannot replace the reason for the omission.
- Use the same axes, assessment boundaries, and evaluation direction for all candidates in the same layer.
- Assess technical feasibility from the existing environment, migration, external dependencies, continuity of operation, and impact on subsequent deliverables. In a comparison of products, add lock-in, reversibility, and maturity; and when they affect the decision, add adaptability, traceability, human control, and the suitability for long-running work by AI Agents and its verifiability.

Show the following information in the evaluation criteria table. Columns may be merged as long as no information is lost.

| Information                    | Criterion for describing and assessing                                                                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Evaluation axis and basis      | Show the meaning of the viewpoint, and the corresponding issue ID or constraint                                                                                       |
| Assessment criterion           | Define the boundaries of evaluation and the favorable direction by measured values or observable states                                                               |
| Weights and aggregation method | When used, show the reason, whether it is an order of priority or a weighted calculation, and how it is reflected in the overall evaluation and the adoption decision |

- **Good example**: “For the period, High is starting the trial within 2 weeks, Middle is more than 2 weeks and within 4 weeks, and Low is longer than that. Risk is merged into the axis of continuing operation, and is assessed by whether records are kept during a loss of communication.”
- **Bad example**: “Delete unnecessary axes.” “Risk is not evaluated because it is written in another section.” The validity of the deletion and the application to all candidates cannot be checked.

### 6.5. Comparison results and rationale for adoption

- Give each candidate an assessment such as adopted, partly adopted, comparison trial, on hold, or not adopted, and a re-evaluation condition. Map the result table to the evaluation axes, and make the evaluation and the adoption decision traceable by measured values, qualitative reasons, and references to basis materials.
- Show the feasibility and impact in a table by decision and alternative. For an external tool, state explicitly the authoritative source of the specifications and status, the timing of introduction, the direction of synchronization, and how to migrate and take out the data when use stops.
- Distinguish a comparison trial from formal adoption or a standard, and carry it out with the same input, range, and evaluation axes. Define the measurement items, done criteria, thresholds for adoption and withdrawal, and where to record in advance. Do not give something unconfirmed a high evaluation as if it were confirmed, and separate assumptions from the work of checking them.
- **Good example**: “ALT-02 had 2 missed entries out of 10 in the operation verification, and is not adopted because it does not meet the criterion of 0 missed entries. It is tried again after the input procedure is improved.”
- **Bad example**: “It is a new product, so it is High and is adopted.” There are no evaluation conditions or evidence, and it cannot be reproduced.

### 6.6. Risks and trade-offs

- For a risk, write the event that may occur and the mitigation; for a trade-off, write the range deferred, the burden accepted, and the impact on what follows. Identify the target by decision ID or alternative ID, or as common to all candidates.
- For mitigation that becomes follow-up work, show the owner, the dependent work and deliverables, and the done criteria. Confirm that the plans and ledgers you name exist, and delegate the detailed design to subsequent deliverables.
- **Good example**: “To control missed balances in the migration of ALT-04, `QE` compares all items with the original notebook after the migration, and the acceptance criterion is 0 differences.”
- **Bad example**: “Be careful with the migration.” There is no target, person who carries it out, or done criteria, and it cannot be passed on to the plan.

### 6.7. Decision and revision

- Summarize adoption, trial, and hold for each decision ID, and show the final decision maker. Define the re-evaluation triggers by changes in the period, measured values, constraints, or dependencies, and do not make them conditions for automatically adopting a specific product.
- Make the reason for a policy change, the evaluation results, the range of impact, and the methods of migration and withdrawal traceable from where they are recorded. For an undecided comparison condition, show the open question and its impact on the adoption decision and follow-up work.
- **Good example**: “ALT-04 is adopted. If, in the two-week trial, recording is kept up on less than 90% of business days, compare again, and keep the reason for the decision in a `decision` item in the project register.”
- **Bad example**: “Change the adopted tool as needed.” The re-evaluation condition cannot be judged.

## 7. Prohibited content

| Prohibited content                                                                                                | Reason                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Comparing only a single alternative                                                                               | The validity of the decision cannot be verified                                                               |
| Comparing components of the same strategy as separate alternatives                                                | They cannot achieve the purpose on their own, and the comparison result is biased toward adopting all of them |
| Scoring business solutions and development strategies or work management tools in the same table                  | The issues they solve and the levels of abstraction differ, and the evaluation results cannot be interpreted  |
| Comparing development or management methods unrelated to the issues of the target project                         | The deliverable cannot be used for the decisions of its users                                                 |
| Comparing only products you know, without defining candidate categories and selection criteria                    | The set of candidates becomes arbitrary, and strong alternatives are overlooked                               |
| Treating standards and methodologies as having the same meaning as products and tools                             | The maturity and scope of application are evaluated wrongly                                                   |
| Asserting without a basis that a specific product is representative of the market or standard                     | The validity of what is compared cannot be explained                                                          |
| Adopting an external tool without defining the authoritative source and the methods of migration and withdrawal   | It results in duplicate maintenance and vendor lock-in                                                        |
| Only renaming and restating the candidates in the preceding documents without investigating external alternatives | It only confirms the conclusion, and strong alternative means are overlooked                                  |
| Concluding adoption without evaluation axes                                                                       | The basis for the decision becomes opaque                                                                     |
| Not describing the reasons for non-adoption                                                                       | The background cannot be traced at a future re-evaluation                                                     |
